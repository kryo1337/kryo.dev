import { valueNoise } from '../../map/noise';

export const MIN = -37;
export const MAX = 37;
export const PLAZA = 12;
const MOUNTAIN_EDGE = 16;
const RING_FOOT = 4;

const POND = { x: 16.5, z: 17, rx: 3.8, rz: 3 };

export const STREAM_GATE = { x: 17, z: -37, level: 6, width: 2.4, flow: 3 };

export const LAKE = { x: 1, z: -20, rx: 11, rz: 6 };
const LAKE_ARM = { x: 8, z: -15, rx: 5, rz: 1.8 };
export const KNOLL = { x: 5.5, z: -18.5, r: 3 };

export function lakeShape(x: number, z: number): number {
  const arm = Math.hypot((x - LAKE_ARM.x) / LAKE_ARM.rx, (z - LAKE_ARM.z) / LAKE_ARM.rz);
  return Math.min(arm, Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)) + 0.4 * (valueNoise(x + 70, z - 30, 4) - 0.5);
}

export function inLake(x: number, z: number): boolean {
  return lakeShape(x, z) < 1 && Math.hypot(x - KNOLL.x, z - KNOLL.z) > KNOLL.r + 0.6;
}

export function inPond(x: number, z: number): boolean {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  return dx * dx + dz * dz <= 1;
}

export function hillHeight(x: number, z: number): number {
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d <= PLAZA + 2) return 0;
  if (Math.abs(x) <= 2 && z >= 13 && z <= 18) return 0;
  if (inPond(x, z) || inPond(x + 1, z) || inPond(x - 1, z) || inPond(x, z + 1) || inPond(x, z - 1)) return 0;
  const n = valueNoise(x + 40, z + 40, 8);
  return Math.min(2, Math.max(0, Math.round((n - 0.5) * 5)));
}

export function terrainHeight(x: number, z: number): number {
  const e = MAX - Math.max(Math.abs(x), Math.abs(z));
  if (e >= MOUNTAIN_EDGE) return hillHeight(x, z);
  const rise = MOUNTAIN_EDGE - e;
  const base = rise <= RING_FOOT ? rise : RING_FOOT + (rise - RING_FOOT) * 0.5;
  const n = valueNoise(x, z, 7);
  return Math.max(hillHeight(x, z), Math.min(16, Math.round(base * (0.6 + 0.8 * n))));
}
