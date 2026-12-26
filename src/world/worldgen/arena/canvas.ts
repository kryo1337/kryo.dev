import type { BlockId } from '../../map/blocks';
import { columnIndex, createVoxels, setVoxel, SIZE_X, SIZE_Z, voxelAt } from '../../map/voxels';
import { MAX, MIN, terrainHeight } from './shape';

export type HandPlaced = [number, number, number, BlockId | null][];

export function createCanvas() {
  const voxels = createVoxels();
  const heights = new Int8Array(SIZE_X * SIZE_Z);
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      heights[columnIndex(x, z)] = terrainHeight(x, z);
    }
  }
  const shore = new Float32Array(SIZE_X * SIZE_Z).fill(Infinity);

  const set = (x: number, y: number, z: number, id: BlockId | null) => setVoxel(voxels, x, y, z, id ?? undefined);
  const get = (x: number, y: number, z: number) => voxelAt(voxels, x, y, z);
  const has = (x: number, y: number, z: number) => get(x, y, z) !== undefined;
  const heightAt = (x: number, z: number) => {
    const c = columnIndex(x, z);
    return c < 0 ? 0 : heights[c];
  };
  const isClearGrass = (x: number, z: number) => heightAt(x, z) === 0 && get(x, 0, z) === 'grass' && !has(x, 1, z);

  return { voxels, heights, shore, set, get, has, heightAt, isClearGrass };
}

export type Canvas = ReturnType<typeof createCanvas>;
