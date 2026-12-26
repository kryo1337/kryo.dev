import { type RefObject, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type Camera, MathUtils, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { useBlockEditing } from '../build/useBlockEditing';
import { type BlockId, PLAYER_STATE, SPAWN, WORLD } from '../map';
import { createPlayerState, eyePosition, fovMultiplier, TICK_SECONDS, viewBob } from '../physics/mc189';
import { PHYSICS_WORLD } from '../physics/world';
import { applyCamera, CAMERA, devPose, resetCamera, stepZoom } from './camera';
import { isZooming, takeRestart } from './controls';
import { publishRun, resetRun, RUN } from './parkour';
import { getSettings } from './settings';
import { advanceSimulation, createSimulation, type Simulation } from './simulation';

const INTERACT_RANGE = 3.2;
const MACHINE_Y = 1;
const BASE_FOV = 75;
const UNDERWATER_FOV = 60 / 70;

type PlayerState = Simulation['player'];

function publishPosition({ x, y, z }: PlayerState, look: Vector3) {
  PLAYER_STATE.x = x;
  PLAYER_STATE.y = y;
  PLAYER_STATE.z = z;
  PLAYER_STATE.yaw = Math.atan2(look.x, look.z);
}

function nearestMachine({ x, y, z }: PlayerState): number | null {
  if (Math.abs(y - MACHINE_Y) >= INTERACT_RANGE) return null;
  let closest: number | null = null;
  let closestDist = INTERACT_RANGE;
  WORLD.machines.forEach((m, i) => {
    const dx = m.x + 0.5 - x;
    const dz = m.z + 0.5 - z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < closestDist) {
      closest = i;
      closestDist = dist;
    }
  });
  return closest;
}

function bobCamera(camera: Camera, player: PlayerState, alpha: number) {
  const bob = viewBob(player, alpha);
  camera.rotateX(-MathUtils.degToRad(bob.pitch));
  camera.rotateZ(-MathUtils.degToRad(bob.roll));
  camera.translateX(-bob.x);
  camera.translateY(-bob.y);
}

function updateFov(camera: PerspectiveCamera, player: PlayerState, eye: { x: number; y: number; z: number }, alpha: number, zoom: number) {
  const underwater = PHYSICS_WORLD.material(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z)).water;
  const fov = (BASE_FOV * fovMultiplier(player, alpha) * (underwater ? UNDERWATER_FOV : 1)) / zoom;
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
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
  highlightRef: RefObject<Object3D | null>;
  onMapChange: () => void;
  onNearMachine: (index: number | null) => void;
  onPickBlock: (id: BlockId) => void;
}) {
  const simulation = useRef(createSimulation());
  const nearIndex = useRef<number | null>(null);
  const lookDir = useRef(new Vector3());
  const posed = useRef(false);
  const playerBox = () => simulation.current.player.box;
  const updateEditing = useBlockEditing({ buildMode, selectedBlock, lookDir, playerBox, highlightRef, onMapChange, onPickBlock });

  useEffect(() => {
    const pose = respawns ? null : devPose();
    resetCamera(pose);
    const [x, y, z] = pose ? pose.position : SPAWN;
    simulation.current.player = createPlayerState(x, y, z, CAMERA.yaw);
    posed.current = pose !== null;
    resetRun(RUN);
    publishRun(RUN);
  }, [respawns]);

  useFrame(({ camera }, delta) => {
    if (active) posed.current = false;
    const restart = takeRestart() && active;
    if (!posed.current) advanceSimulation(simulation.current, delta, active, restart);

    const { player, elapsed } = simulation.current;
    const alpha = elapsed / TICK_SECONDS;
    const eye = eyePosition(player, alpha);
    camera.position.set(eye.x, eye.y, eye.z);
    applyCamera(camera);
    camera.getWorldDirection(lookDir.current);
    publishPosition(player, lookDir.current);

    updateEditing(camera, active);

    const near = nearestMachine(player);
    if (near !== nearIndex.current) {
      nearIndex.current = near;
      onNearMachine(near);
    }

    if (getSettings().viewBobbing) bobCamera(camera, player, alpha);
    if (camera instanceof PerspectiveCamera) updateFov(camera, player, eye, alpha, stepZoom(active && isZooming(), delta));
  });

  return null;
}
