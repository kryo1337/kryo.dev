import { BLOCK_IDS, BlockId, CODES } from './blocks';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from './size';

export * from './size';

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
