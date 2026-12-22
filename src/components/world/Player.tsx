'use client';

import { useEffect, useEffectEvent, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { blockAt, BlockId, Facing, genericId, isFlowing, isMachineCell, isSlab, isStair, placeBlock, PLAYER_STATE, removeBlock, SPAWN, WORLD, WORLD_EDGE } from './map';
import { INPUT, isFlying, isZooming } from './controls';
import { applyCamera, CAMERA, devPose, resetCamera, stepZoom } from './camera';
import { getSettings } from './settings';
import { createPlayerState, eyePosition, fovMultiplier, tick, tickFly, TICK_SECONDS, viewBob } from './physics/mc189';
import type { Box, TickInput } from './physics/types';
import { blockBoxes, PHYSICS_WORLD } from './physics/world';
import { publishRun, resetRun, RUN, stepRun } from './parkour';
import { SIZE_Y, Y0 } from './voxels';

const INTERACT_RANGE = 3.2;
const BASE_FOV = 75;
const UNDERWATER_FOV = 60 / 70;
const MAX_TICKS = 10;
const HOLD_DELAY_MS = 250;
const HOLD_REPEAT_MS = 100;
const HOLD_RAMP_MS = 3000;

const TICK_INPUT: TickInput = { forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0 };
const PLACE_BOXES: Box[] = [];
const FLY_EDGE = WORLD_EDGE - 0.5;
const FLY_BOUNDS: Box = { minX: -FLY_EDGE, minY: Y0, minZ: -FLY_EDGE, maxX: FLY_EDGE, maxY: Y0 + SIZE_Y + 16, maxZ: FLY_EDGE };
const OPPOSITE: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' };

const axis = (positive: boolean, negative: boolean) => (Number(positive) - Number(negative)) as -1 | 0 | 1;

type RayTarget = {
  hit: [number, number, number];
  prev: [number, number, number];
  normalY: number;
  yFrac: number;
  machine: boolean;
} | null;

function raycastVoxel(origin: Vector3, dir: Vector3, maxDist: number): RayTarget {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = Math.abs(1 / (dir.x || 1e-10));
  const tDeltaY = Math.abs(1 / (dir.y || 1e-10));
  const tDeltaZ = Math.abs(1 / (dir.z || 1e-10));
  let tMaxX = tDeltaX * (dir.x > 0 ? x + 1 - origin.x : origin.x - x);
  let tMaxY = tDeltaY * (dir.y > 0 ? y + 1 - origin.y : origin.y - y);
  let tMaxZ = tDeltaZ * (dir.z > 0 ? z + 1 - origin.z : origin.z - z);
  let px = x;
  let py = y;
  let pz = z;
  let t = 0;
  let axis = 1;
  while (t <= maxDist) {
    const machine = isMachineCell(x, y, z);
    if (((blockAt(x, y, z) !== undefined && !isFlowing(x, y, z)) || machine) && t > 0) {
      const hitY = origin.y + dir.y * t;
      return {
        hit: [x, y, z],
        prev: [px, py, pz],
        normalY: axis === 1 ? -stepY : 0,
        yFrac: hitY - Math.floor(hitY),
        machine,
      };
    }
    px = x;
    py = y;
    pz = z;
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      axis = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      axis = 1;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      axis = 2;
    }
  }
  return null;
}

export default function Player({
  active,
  respawns,
  buildMode,
  selectedBlock,
  highlightRef,
  onMapChange,
  onNearMachine,
  onPickBlock,
}: {
  active: boolean;
  respawns: number;
  buildMode: boolean;
  selectedBlock: BlockId;
  highlightRef: React.RefObject<Object3D | null>;
  onMapChange: () => void;
  onNearMachine: (index: number | null) => void;
  onPickBlock: (id: BlockId) => void;
}) {
  const player = useRef(createPlayerState(...SPAWN));
  const accumulator = useRef(0);
  const nearIndex = useRef<number | null>(null);
  const lookDir = useRef(new Vector3());
  const target = useRef<RayTarget>(null);
  const posed = useRef(false);
  const wasFlying = useRef(false);
  const hold = useRef<{ button: number; since: number; next: number } | null>(null);

  useEffect(() => {
    const pose = respawns ? null : devPose();
    resetCamera(pose);
    const [x, y, z] = pose ? pose.position : SPAWN;
    player.current = createPlayerState(x, y, z, CAMERA.yaw);
    posed.current = pose !== null;
    resetRun(RUN);
    publishRun(RUN);
  }, [respawns]);

  const editTarget = (button: number, repeat: boolean) => {
    const t = target.current;
    if (!t || t.machine) return;
    if (button === 0) {
      if (removeBlock(...t.hit)) onMapChange();
    } else {
      const hitId = blockAt(...t.hit);
      if (hitId?.startsWith('trapdoor')) {
        if (repeat) return;
        const toggled = (hitId.endsWith('O') ? hitId.slice(0, -1) : `${hitId}O`) as BlockId;
        if (removeBlock(...t.hit) && placeBlock(...t.hit, toggled)) onMapChange();
        return;
      }
      const [bx, by, bz] = t.prev;
      if (blockAt(bx, by, bz) === undefined || isFlowing(bx, by, bz)) {
        let id = selectedBlock;
        const topHalf = t.normalY === -1 ? true : t.normalY === 1 ? false : t.yFrac > 0.5;
        const d = lookDir.current;
        const facing: Facing = Math.abs(d.x) > Math.abs(d.z)
          ? d.x > 0 ? 'E' : 'W'
          : d.z > 0 ? 'S' : 'N';
        const face: Facing | null =
          bx > t.hit[0] ? 'E' : bx < t.hit[0] ? 'W' : bz > t.hit[2] ? 'S' : bz < t.hit[2] ? 'N' : null;
        if (isSlab(id) && topHalf) {
          id = `${id}Top`;
        }
        if (isStair(id)) {
          id = `${id}${facing}${topHalf ? 'I' : ''}`;
        }
        if (id === 'ladder' || id === 'ivy' || id === 'banner') {
          if (!face) return;
          id = `${id}${face}`;
        }
        if (id === 'trapdoor') {
          id = `trapdoor${face ?? OPPOSITE[facing]}${topHalf ? 'T' : ''}`;
        }
        const p = player.current.box;
        PLACE_BOXES.length = 0;
        blockBoxes(id, bx, by, bz, PLACE_BOXES);
        const overlapsPlayer = PLACE_BOXES.some(
          (b) =>
            b.minX < p.maxX && b.maxX > p.minX &&
            b.minY < p.maxY && b.maxY > p.minY &&
            b.minZ < p.maxZ && b.maxZ > p.minZ
        );
        if ((!overlapsPlayer || isFlying()) && placeBlock(bx, by, bz, id)) onMapChange();
      }
    }
  };

  const onMouseDown = useEffectEvent((e: MouseEvent) => {
    if (!document.pointerLockElement || !buildMode) return;
    if (e.button === 1) {
      const t = target.current;
      if (!t || t.machine) return;
      e.preventDefault();
      const id = blockAt(...t.hit);
      if (id) onPickBlock(genericId(id));
    } else if (e.button === 0 || e.button === 2) {
      const now = performance.now();
      hold.current = { button: e.button, since: now, next: now + HOLD_DELAY_MS };
      editTarget(e.button, false);
    }
  });

  useEffect(() => {
    const mouseDown = (e: MouseEvent) => onMouseDown(e);
    const mouseUp = (e: MouseEvent) => {
      if (hold.current?.button === e.button) hold.current = null;
    };
    const onAuxClick = (e: MouseEvent) => {
      if (document.pointerLockElement && e.button === 1) e.preventDefault();
    };
    window.addEventListener('mousedown', mouseDown);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('auxclick', onAuxClick);
    return () => {
      window.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('auxclick', onAuxClick);
    };
  }, []);

  useFrame(({ camera }, delta) => {
    if (active) posed.current = false;
    if (!posed.current) {
      accumulator.current += delta;
      const due = Math.floor(accumulator.current / TICK_SECONDS);
      accumulator.current -= due * TICK_SECONDS;
      TICK_INPUT.forward = active ? axis(INPUT.forward, INPUT.back) : 0;
      TICK_INPUT.strafe = active ? axis(INPUT.left, INPUT.right) : 0;
      TICK_INPUT.jump = active && INPUT.jump;
      TICK_INPUT.sneak = active && INPUT.sneak;
      TICK_INPUT.sprintKey = active && INPUT.sprint;
      TICK_INPUT.yaw = CAMERA.yaw;
      const flying = isFlying();
      if (flying !== wasFlying.current) {
        wasFlying.current = flying;
        if (flying) resetRun(RUN);
        else player.current.vx = player.current.vy = player.current.vz = 0;
      }
      for (let i = Math.min(due, MAX_TICKS); i > 0; i--) {
        if (flying) {
          tickFly(player.current, TICK_INPUT, FLY_BOUNDS);
          continue;
        }
        tick(player.current, TICK_INPUT, PHYSICS_WORLD);
        const back = stepRun(RUN, player.current.box, CAMERA.yaw, CAMERA.pitch);
        if (back) {
          player.current = createPlayerState(back.x, back.y, back.z, back.yaw);
          CAMERA.yaw = TICK_INPUT.yaw = back.yaw;
          CAMERA.pitch = back.pitch;
        } else if (player.current.y < -20) player.current = createPlayerState(...SPAWN, CAMERA.yaw);
      }
      publishRun(RUN);
    }

    const s = player.current;
    const alpha = accumulator.current / TICK_SECONDS;
    const eye = eyePosition(s, alpha);
    camera.position.set(eye.x, eye.y, eye.z);
    applyCamera(camera);
    camera.getWorldDirection(lookDir.current);
    PLAYER_STATE.x = s.x;
    PLAYER_STATE.y = s.y;
    PLAYER_STATE.z = s.z;
    PLAYER_STATE.yaw = Math.atan2(lookDir.current.x, lookDir.current.z);

    if (buildMode && active) {
      target.current = raycastVoxel(camera.position, lookDir.current, 7);
      const held = hold.current;
      const now = performance.now();
      if (held && now >= held.next) {
        held.next = now - held.since < HOLD_RAMP_MS ? now + HOLD_REPEAT_MS : now;
        editTarget(held.button, true);
      }
    } else {
      target.current = null;
      hold.current = null;
    }
    const highlight = highlightRef.current;
    if (highlight) {
      if (target.current && !target.current.machine) {
        const [hx, hy, hz] = target.current.hit;
        highlight.position.set(hx + 0.5, hy + 0.5, hz + 0.5);
        highlight.visible = true;
      } else {
        highlight.visible = false;
      }
    }

    let closest: number | null = null;
    let closestDist = INTERACT_RANGE;
    WORLD.machines.forEach((m, i) => {
      const dx = m.x + 0.5 - s.x;
      const dz = m.z + 0.5 - s.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < closestDist) {
        closest = i;
        closestDist = dist;
      }
    });
    if (closest !== nearIndex.current) {
      nearIndex.current = closest;
      onNearMachine(closest);
    }

    if (getSettings().viewBobbing) {
      const bob = viewBob(s, alpha);
      camera.rotateX(-MathUtils.degToRad(bob.pitch));
      camera.rotateZ(-MathUtils.degToRad(bob.roll));
      camera.translateX(-bob.x);
      camera.translateY(-bob.y);
    }

    if (camera instanceof PerspectiveCamera) {
      const underwater = PHYSICS_WORLD.material(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)).water;
      const fov = (BASE_FOV * fovMultiplier(s, alpha) * (underwater ? UNDERWATER_FOV : 1)) / stepZoom(active && isZooming(), delta);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
  });

  return null;
}
