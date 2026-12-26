import { Camera, MathUtils } from 'three';
import { SPAWN_YAW } from '../map';
import { degPerCount, getSettings } from './settings';

export type CameraState = { yaw: number; pitch: number };

const globalStore = globalThis as unknown as { __kryoCamera?: CameraState };

export const CAMERA: CameraState = (globalStore.__kryoCamera ??= { yaw: 0, pitch: 0 });

export type Pose = { position: [number, number, number]; yaw: number; pitch: number };

export function devPose(): Pose | null {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') return null;
  const values = new URLSearchParams(window.location.search).get('pose')?.split(',').map(Number);
  if (!values || values.length < 4 || values.length > 5 || !values.every(Number.isFinite)) return null;
  const [x, y, z, yaw, pitch = 0] = values;
  return { position: [x, y, z], yaw, pitch: Math.min(90, Math.max(-90, pitch)) };
}

export function resetCamera(pose?: Pose | null) {
  CAMERA.yaw = pose ? pose.yaw : -MathUtils.radToDeg(SPAWN_YAW);
  CAMERA.pitch = pose ? pose.pitch : 0;
}

const ZOOM = 4;
const ZOOM_SECONDS = 0.15;

let zoomProgress = 0;
let zoom = 1;

export function stepZoom(on: boolean, delta: number) {
  zoomProgress = MathUtils.clamp(zoomProgress + (on ? delta : -delta) / ZOOM_SECONDS, 0, 1);
  zoom = ZOOM ** MathUtils.smoothstep(zoomProgress, 0, 1);
  return zoom;
}

export function applyCamera(camera: Camera) {
  camera.rotation.order = 'YXZ';
  camera.rotation.set(-MathUtils.degToRad(CAMERA.pitch), Math.PI - MathUtils.degToRad(CAMERA.yaw), 0);
}

export function turnCamera(x: number, y: number) {
  const k = degPerCount(getSettings().sensitivity) / zoom;
  CAMERA.yaw += x * k;
  CAMERA.pitch = MathUtils.clamp(CAMERA.pitch + y * k, -90, 90);
}

function chromium() {
  const data = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData;
  return !!data?.brands.some(({ brand }) => brand.includes('Chromium'));
}

export function installMouseLook() {
  let lockChangeAt = 0;
  let dropNext = false;
  const onLockChange = () => {
    lockChangeAt = performance.now();
    dropNext = !!document.pointerLockElement;
  };
  const onMove = (event: Event) => {
    if (!document.pointerLockElement) return;
    const { movementX, movementY } = event as MouseEvent;
    if (dropNext) {
      dropNext = false;
      lockChangeAt = performance.now();
      return;
    }
    const recent = performance.now() - lockChangeAt < 300;
    if (recent && (Math.abs(movementX) > 250 || Math.abs(movementY) > 250)) return;
    turnCamera(movementX, movementY);
  };
  const name = chromium() && 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'mousemove';
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener(name, onMove);
  return () => {
    document.removeEventListener('pointerlockchange', onLockChange);
    document.removeEventListener(name, onMove);
  };
}
