import { BufferAttribute, BufferGeometry } from 'three';
import { takeChanges, voxelCoords, X0, Z0 } from '../map';
import { lightWorld, markChunks, relight } from './grid';
import { ChunkMesh, meshChunk, sectorGeometry, WATER_GROUP } from './mesher';
import { CHUNKS } from '../ui/chunks';

export const SECTOR = 5;
const SECTORS = CHUNKS / SECTOR;

export interface SectorGeometry {
  blocks: BufferGeometry | null;
  water: BufferGeometry | null;
}

const SECTOR_CHUNKS = Array.from({ length: SECTORS * SECTORS }, (_, s) => {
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

const PRODUCTION = process.env.NODE_ENV === 'production';

let sectors: SectorGeometry[] = SECTOR_CHUNKS.map(() => ({ blocks: null, water: null }));
let seen = -1;
let released = false;

function releaseOnUpload(geometry: BufferGeometry | null): BufferGeometry | null {
  if (!geometry || !PRODUCTION) return geometry;
  for (const attribute of [...Object.values(geometry.attributes), geometry.index] as BufferAttribute[]) {
    attribute.onUpload(() => {
      attribute.array = attribute.array.slice(0, 0);
    });
  }
  geometry.addEventListener('dispose', () => {
    released = true;
  });
  return geometry;
}

function buildSector(s: number): SectorGeometry {
  const chunks = SECTOR_CHUNKS[s];
  return {
    blocks: releaseOnUpload(sectorGeometry(chunkMeshes, chunks, 0, WATER_GROUP, true)),
    water: releaseOnUpload(sectorGeometry(chunkMeshes, chunks, WATER_GROUP, WATER_GROUP + 1, false)),
  };
}

function* rebuildSteps(): Generator<void, void> {
  const built: SectorGeometry[] = [];
  for (const [s, chunks] of SECTOR_CHUNKS.entries()) {
    for (const chunk of chunks) {
      chunkMeshes[chunk] = meshChunk(chunk);
      yield;
    }
    built.push(buildSector(s));
    for (const chunk of chunks) chunkMeshes[chunk] = null;
    yield;
  }
  sectors = built;
}

export function rebuildSectors(): Generator<void, void> | null {
  if (!released) return null;
  released = false;
  return rebuildSteps();
}

export function* buildMeshes(order: readonly number[], onChunk: (chunk: number) => void): Generator<void, void> {
  takeChanges();
  lightWorld();
  yield;
  for (const chunk of order) {
    chunkMeshes[chunk] = meshChunk(chunk);
    onChunk(chunk);
    yield;
  }
  const built: SectorGeometry[] = [];
  for (let s = 0; s < SECTOR_CHUNKS.length; s++) {
    built.push(buildSector(s));
    yield;
  }
  sectors = built;
  if (PRODUCTION) chunkMeshes.fill(null);
}

export function updateMeshes(): Set<number> {
  const dirty = new Set<number>();
  const cells = takeChanges().map(voxelCoords);
  if (!cells.length) return dirty;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const cell of cells) {
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], cell[a]);
      max[a] = Math.max(max[a], cell[a]);
    }
    markChunks(cell[0] - X0 - 2, cell[0] - X0 + 2, cell[2] - Z0 - 2, cell[2] - Z0 + 2, dirty);
  }
  relight(min[0], max[0], min[1], max[1], min[2], max[2], dirty);
  for (const chunk of dirty) chunkMeshes[chunk] = meshChunk(chunk);
  sectors = sectors.slice();
  for (const s of new Set([...dirty].map(sectorOf))) sectors[s] = buildSector(s);
  return dirty;
}

export function sectorGeometries(edits: number): SectorGeometry[] {
  const rebuild = rebuildSectors();
  while (rebuild && !rebuild.next().done);
  if (edits !== seen) {
    seen = edits;
    updateMeshes();
  }
  return sectors;
}
