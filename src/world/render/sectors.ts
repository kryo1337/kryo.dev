import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import { takeChanges, trackedCells, voxelCoords, WIDE_MODEL_IDS, X0, Z0 } from '../map';
import { chunkAt, drain, FRONTIER } from '../map/chunks';
import { cutoutGeometry, sectorGeometry } from './geometry';
import { markChunks, relight, resky } from './grid';
import { forgetSand, meshChunk } from './mesher';
import { chunkMeshes, meshWorld, packSector, SECTOR_CHUNKS, SectorBuffers, sectorOf } from './meshes';
import { modelAt } from './models';

export { chunkMeshes };

export interface SectorGeometry {
  blocks: BufferGeometry | null;
  cutout: BufferGeometry | null;
  water: BufferGeometry | null;
}

const PRODUCTION = process.env.NODE_ENV === 'production';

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
  sectors[s] = {
    blocks,
    cutout: blocks && cutoutGeometry(blocks),
    water: buffers.water && releaseOnUpload(sectorGeometry(buffers.water)),
  };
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
  const cells = takeChanges().map(voxelCoords);
  if (!cells.length) return dirty;
  if (!meshedHere) {
    rebuild();
    return new Set(FRONTIER);
  }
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
  resky(min[0], max[0], min[2], max[2], dirty);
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
