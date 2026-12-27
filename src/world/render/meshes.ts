import { CHUNKS, SECTOR } from '../map/chunks';
import { forgetSand } from './dunes';
import { lightWorld } from './grid';
import { ChunkMesh, MeshBuffers, meshChunk, packChunks } from './mesher';

export const SECTORS = CHUNKS / SECTOR;
const PRODUCTION = process.env.NODE_ENV === 'production';

export interface SectorBuffers {
  blocks: MeshBuffers | null;
  water: MeshBuffers | null;
}

export const SECTOR_CHUNKS = Array.from({ length: SECTORS * SECTORS }, (_, s) => {
  const chunks: number[] = [];
  const sx = Math.floor(s / SECTORS) * SECTOR;
  const sz = (s % SECTORS) * SECTOR;
  for (let cx = sx; cx < sx + SECTOR; cx++) {
    for (let cz = sz; cz < sz + SECTOR; cz++) chunks.push(cx * CHUNKS + cz);
  }
  return chunks;
});

export const sectorOf = (chunk: number) =>
  Math.floor(chunk / CHUNKS / SECTOR) * SECTORS + Math.floor((chunk % CHUNKS) / SECTOR);

export const chunkMeshes: (ChunkMesh | null)[] = new Array(CHUNKS * CHUNKS).fill(null);

export const packSector = (s: number): SectorBuffers => ({
  blocks: packChunks(chunkMeshes, SECTOR_CHUNKS[s], false),
  water: packChunks(chunkMeshes, SECTOR_CHUNKS[s], true),
});

export function* meshWorld(
  order: readonly number[],
  onChunk: (chunk: number) => void,
  onSector: (sector: number, buffers: SectorBuffers) => void
): Generator<void, void> {
  lightWorld();
  forgetSand();
  yield;
  const left = new Int32Array(SECTOR_CHUNKS.length);
  for (const chunk of order) left[sectorOf(chunk)]++;
  for (const chunk of order) {
    chunkMeshes[chunk] = meshChunk(chunk);
    onChunk(chunk);
    yield;
    const s = sectorOf(chunk);
    if (--left[s]) continue;
    onSector(s, packSector(s));
    if (PRODUCTION) for (const c of SECTOR_CHUNKS[s]) chunkMeshes[c] = null;
    yield;
  }
}
