import { MathUtils, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { MachineSpot } from '../map';
import { raycastVoxel } from '../player/raycast';
import { PANEL, PANEL_HEIGHT, TABLE_TOP } from './hologram';

const OPEN_MS = 720;
const CLOSE_MS = 420;
const DISTANCES = [2.2, 1.8, 1.4, 1, 0.7];
const ROOM = 0.3;
const UP = new Vector3(0, 1, 0);

type Rect = { x: number; y: number; width: number; height: number };
type Pose = { position: Vector3; turn: Quaternion; yaw: number; distance: number };
export type Layout = { view: Rect; panel: Rect; shot: Rect };
export type Box = { x: number; y: number; width: number; height: number };

let table: MachineSpot | null = null;
let layout: Layout | null = null;
let pose: Pose | null = null;
let opened = false;
let changedAt = 0;
let unit = 0;
let covered = false;

function progress() {
  const since = performance.now() - changedAt;
  return opened ? Math.min(1, since / OPEN_MS) : 1 - Math.min(1, since / CLOSE_MS);
}

export function openHologram(machine: MachineSpot, placed: Layout) {
  const from = table === machine ? progress() : 0;
  if (!from) pose = null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  table = machine;
  layout = placed;
  changedAt = performance.now() - (still ? 1 : from) * OPEN_MS;
  opened = true;
  covered = still;
}

export function closeHologram() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  changedAt = performance.now() - (still ? 1 : 1 - progress()) * CLOSE_MS;
  opened = false;
  covered = false;
}

export const isReading = () => opened && progress() === 1;

export function placeHologram(placed: Layout) {
  layout = placed;
}

export function coverShot() {
  covered = true;
}

function poseFrom(eye: Vector3, { x, y, z, rotationY }: MachineSpot): Pose {
  const middle = new Vector3(x + 0.5, y + TABLE_TOP + PANEL.lift + PANEL_HEIGHT / 2, z + 0.5);
  const away = eye.clone().sub(middle).setY(0);
  if (away.length() < 0.1) away.set(Math.sin(rotationY), 0, Math.cos(rotationY));
  away.normalize();
  const distance = DISTANCES.find((d) => !raycastVoxel(middle, away, d + ROOM)) ?? DISTANCES[DISTANCES.length - 1];
  const yaw = Math.atan2(away.x, away.z);
  return { position: middle.addScaledVector(away, distance), turn: new Quaternion().setFromAxisAngle(UP, yaw), yaw, distance };
}

export function moveToHologram(camera: PerspectiveCamera) {
  if (!table || !layout) return;
  const k = progress();
  if (!k && !opened) {
    table = null;
    return;
  }
  pose ??= poseFrom(camera.position, table);
  unit = (2 * pose.distance * Math.tan(MathUtils.degToRad(camera.fov) / 2)) / layout.view.height;
  const eased = MathUtils.smootherstep(k, 0, 1);
  camera.position.lerp(pose.position, eased);
  camera.quaternion.slerp(pose.turn, eased);
}

function boxIn(rect: Rect, frame: Rect): Box {
  return {
    x: (rect.x + rect.width / 2 - frame.x - frame.width / 2) * unit,
    y: (frame.y + frame.height / 2 - rect.y - rect.height / 2) * unit,
    width: rect.width * unit,
    height: rect.height * unit,
  };
}

export function unfoldingOf(machine: MachineSpot) {
  if (table !== machine || !layout || !pose || !unit) return null;
  return {
    progress: progress(),
    yaw: pose.yaw,
    unit,
    covered,
    panel: boxIn(layout.panel, layout.view),
    shot: boxIn(layout.shot, layout.panel),
  };
}
