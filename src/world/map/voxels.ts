import { BLOCK_IDS, BlockId, CODES } from './blocks';

export const X0 = -200;
export const Y0 = -8;
export const Z0 = -200;
export const SIZE_X = 400;
export const SIZE_Y = 96;
export const SIZE_Z = 400;

export interface Voxels {
  codes: Uint8Array;
}

export const createVoxels = (): Voxels => ({ codes: new Uint8Array(SIZE_X * SIZE_Y * SIZE_Z) });

export function columnIndex(x: number, z: number): number {
  const cx = x - X0;
  const cz = z - Z0;
  if (cx < 0 || cz < 0 || cx >= SIZE_X || cz >= SIZE_Z) return -1;
  return cx * SIZE_Z + cz;
}

export function voxelIndex(x: number, y: number, z: number): number {
  const c = columnIndex(x, z);
  const cy = y - Y0;
  if (c < 0 || cy < 0 || cy >= SIZE_Y) return -1;
  return c * SIZE_Y + cy;
}

export function voxelCode(v: Voxels, x: number, y: number, z: number): number {
  const i = voxelIndex(x, y, z);
  return i < 0 ? 0 : v.codes[i];
}

export function voxelAt(v: Voxels, x: number, y: number, z: number): BlockId | undefined {
  const c = voxelCode(v, x, y, z);
  return c ? BLOCK_IDS[c - 1] : undefined;
}

export function setVoxel(v: Voxels, x: number, y: number, z: number, id: BlockId | undefined) {
  const i = voxelIndex(x, y, z);
  if (i >= 0) v.codes[i] = id === undefined ? 0 : CODES[id];
}

export function forEachVoxel(v: Voxels, fn: (x: number, y: number, z: number, id: BlockId) => void) {
  for (let i = 0; i < v.codes.length; i++) {
    const c = v.codes[i];
    if (!c) continue;
    const y = i % SIZE_Y;
    const column = (i - y) / SIZE_Y;
    const z = column % SIZE_Z;
    fn((column - z) / SIZE_Z + X0, y + Y0, z + Z0, BLOCK_IDS[c - 1]);
  }
}
