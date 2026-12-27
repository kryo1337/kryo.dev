import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import { SIZE_Y, takeChanges, trackedCells, voxelCoords, WIDE_MODEL_IDS, X0, Z0 } from '../map';
import { CHUNK, chunkAt, drain, FRONTIER, SECTOR } from '../map/chunks';
import { LOW_END } from '../quality';
import { DUNE_REACH, forgetSand } from './dunes';
import { cutoutGeometry, sectorGeometry, showDetail } from './geometry';
import { markChunks, relight, resky } from './grid';
import { meshChunk } from './mesher';
import { chunkMeshes, meshWorld, packSector, SECTOR_CHUNKS, SectorBuffers, sectorOf, SECTORS } from './meshes';
import { modelAt } from './models';

export { chunkMeshes };

export interface SectorGeometry {
  blocks: BufferGeometry | null;
  cutout: BufferGeometry | null;
  water: BufferGeometry | null;
}

const PRODUCTION = process.env.NODE_ENV === 'production';

export const DETAIL_DISTANCE = LOW_END ? 24 : 110;
const DETAIL_SLACK = 6;
const SECTOR_BLOCKS = SECTOR * CHUNK;
const faraway = new Uint8Array(SECTOR_CHUNKS.length);

let sectors: SectorGeometry[] = SECTOR_CHUNKS.map(() => ({ blocks: null, cutout: null, water: null }));
let seen = -1;
let released = false;
let meshedHere = false;

function releaseOnUpload(geometry: BufferGeometry): BufferGeometry {
  if (!PRODUCTION) return geometry;
  const attributes = [...Object.values(geometry.attributes), geometry.index!] as (BufferAttribute | InterleavedBufferAttribute)[];
  const buffers = new Set<BufferAttribute | InterleavedBuffer>(attributes.map((a) => (a instanceof InterleavedBufferAttribute ? a.data : a)));
  for (const buffer of buffers) {
    buffer.onUpload(() => {
      buffer.array = buffer.array.slice(0, 0);
    });
  }
  geometry.addEventListener('dispose', () => {
    released = true;
  });
  return geometry;
}

export function setSector(s: number, buffers: SectorBuffers) {
  const blocks = buffers.blocks && releaseOnUpload(sectorGeometry(buffers.blocks));
  if (blocks) showDetail(blocks, faraway[s] ? 'far' : 'near');
  sectors[s] = {
    blocks,
    cutout: blocks && cutoutGeometry(blocks),
    water: buffers.water && releaseOnUpload(sectorGeometry(buffers.water)),
  };
}

const outside = (v: number, from: number) => Math.max(from - v, v - from - SECTOR_BLOCKS, 0);

export function updateDetail(x: number, z: number): boolean {
  let changed = false;
  sectors.forEach(({ blocks }, s) => {
    const distance = Math.hypot(outside(x, X0 + Math.floor(s / SECTORS) * SECTOR_BLOCKS), outside(z, Z0 + (s % SECTORS) * SECTOR_BLOCKS));
    const far = distance > (faraway[s] ? DETAIL_DISTANCE : DETAIL_DISTANCE + DETAIL_SLACK) ? 1 : 0;
    if (far === faraway[s]) return;
    faraway[s] = far;
    if (!blocks) return;
    showDetail(blocks, far ? 'far' : 'near');
    changed = true;
  });
  return changed;
}

export function takeReleased(): boolean {
  const was = released;
  released = false;
  return was;
}

export function* buildMeshes(order: readonly number[], onChunk: (chunk: number) => void): Generator<void, void> {
  takeChanges();
  sectors = sectors.slice();
  yield* meshWorld(order, onChunk, setSector);
  meshedHere = true;
}

const rebuild = () => drain(buildMeshes(FRONTIER, () => {}));

function markWideModels(dirty: Set<number>) {
  const touched = new Set(dirty);
  for (const id of WIDE_MODEL_IDS) {
    for (const anchor of trackedCells(id)) {
      const [x, y, z] = voxelCoords(anchor);
      if (modelAt(id, x, y, z).some(({ offset }) => touched.has(chunkAt(x + offset[0], z + offset[2])))) dirty.add(chunkAt(x, z));
    }
  }
}

export function updateMeshes(): Set<number> {
  const dirty = new Set<number>();
  const changes = takeChanges();
  if (!changes.length) return dirty;
  if (!meshedHere) {
    rebuild();
    return new Set(FRONTIER);
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { index } of changes) {
    const cell = voxelCoords(index);
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a], cell[a]);
      max[a] = Math.max(max[a], cell[a]);
    }
    markChunks(cell[0] - X0 - DUNE_REACH, cell[0] - X0 + DUNE_REACH, cell[2] - Z0 - DUNE_REACH, cell[2] - Z0 + DUNE_REACH, dirty);
  }
  relight(min[0], max[0], min[1], max[1], min[2], max[2], dirty);
  resky(new Set(changes.filter(({ opacity }) => opacity).map(({ index }) => Math.floor(index / SIZE_Y))), dirty);
  forgetSand();
  markWideModels(dirty);
  for (const chunk of dirty) chunkMeshes[chunk] = meshChunk(chunk);
  sectors = sectors.slice();
  for (const s of new Set([...dirty].map(sectorOf))) setSector(s, packSector(s));
  return dirty;
}

export function sectorGeometries(edits: number): SectorGeometry[] {
  if (takeReleased()) rebuild();
  if (edits !== seen) {
    seen = edits;
    updateMeshes();
  }
  return sectors;
}
