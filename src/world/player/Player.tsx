import { type RefObject, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { type Camera, MathUtils, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { useBlockEditing } from '../build/useBlockEditing';
import { arrivalPose } from '../machines/arrival';
import { moveToHologram } from '../machines/reading';
import { tappedTable } from '../machines/tap';
import { type BlockId, SPAWN, WORLD } from '../map';
import { createPlayerState, eyePosition, fovMultiplier, TICK_SECONDS, viewBob } from '../physics/mc189';
import { PHYSICS_WORLD } from '../physics/world';
import { applyCamera, CAMERA, devPose, resetCamera, stepZoom } from './camera';
import { isZooming, takeRestart, takeTap } from './controls';
import { copyPose } from './copyPose';
import { publishRun, resetRun, RUN } from './parkour';
import { raycastVoxel } from './raycast';
import { getSettings } from './settings';
import { advanceSimulation, createSimulation, type Simulation } from './simulation';

const INTERACT_RANGE = 3.2;
const TAP_REACH = 8;
const BASE_FOV = 75;
const UNDERWATER_FOV = 60 / 70;

export type Arrival = { project: number | null };

type PlayerState = Simulation['player'];

function nearestMachine(x: number, y: number, z: number, range: number): number | null {
  let closest: number | null = null;
  let closestDist = range;
  WORLD.machines.forEach((m, i) => {
    if (Math.abs(y - m.y) >= INTERACT_RANGE) return;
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

const machineInReach = ({ x, y, z }: PlayerState) => nearestMachine(x, y, z, INTERACT_RANGE);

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
  arrival,
  buildMode,
  selectedBlock,
  highlightRef,
  onMapChange,
  onNearMachine,
  onPickBlock,
  onInspect,
}: {
  active: boolean;
  arrival: Arrival | null;
  buildMode: boolean;
  selectedBlock: BlockId;
  highlightRef: RefObject<Object3D | null>;
  onMapChange: () => void;
  onNearMachine: (index: number | null) => void;
  onPickBlock: (id: BlockId) => void;
  onInspect: (machine: number) => void;
}) {
  const simulation = useRef(createSimulation());
  const nearIndex = useRef<number | null>(null);
  const lookDir = useRef(new Vector3());
  const tapDir = useRef(new Vector3());
  const posed = useRef(false);
  const playerBox = () => simulation.current.player.box;
  const updateEditing = useBlockEditing({ buildMode, selectedBlock, lookDir, playerBox, highlightRef, onMapChange, onPickBlock });

  useEffect(() => {
    const place = () => {
      const pose = arrival === null ? devPose() : arrival.project === null ? null : arrivalPose(arrival.project);
      resetCamera(pose);
      const [x, y, z] = pose ? pose.position : SPAWN;
      simulation.current.player = createPlayerState(x, y, z, CAMERA.yaw);
      posed.current = arrival === null && pose !== null;
      resetRun(RUN);
      publishRun(RUN);
    };
    place();
    if (process.env.NODE_ENV !== 'development') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' && !e.repeat) copyPose(simulation.current.player);
    };
    window.addEventListener('popstate', place);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', place);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [arrival]);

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

    updateEditing(camera, active);

    const near = machineInReach(player);
    if (near !== nearIndex.current) {
      nearIndex.current = near;
      onNearMachine(near);
    }

    const tap = takeTap();
    if (tap && active) {
      camera.updateMatrixWorld();
      tapDir.current.set(tap.x, tap.y, 0.5).unproject(camera).sub(camera.position).normalize();
      const target = raycastVoxel(camera.position, tapDir.current, TAP_REACH);
      const machine =
        tappedTable(camera.position, tapDir.current, TAP_REACH) ??
        (target?.machine ? nearestMachine(target.hit[0] + 0.5, target.hit[1], target.hit[2] + 0.5, INTERACT_RANGE) : null);
      if (machine !== null) onInspect(machine);
    }

    if (getSettings().viewBobbing) bobCamera(camera, player, alpha);
    if (!(camera instanceof PerspectiveCamera)) return;
    updateFov(camera, player, eye, alpha, stepZoom(active && isZooming(), delta));
    moveToHologram(camera);
  });

  return null;
}
