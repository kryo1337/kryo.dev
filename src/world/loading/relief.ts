import { columnIndex, SIZE_X, SIZE_Y, WORLD, X0, Z0 } from '../map';
import { CHUNKS } from '../map/size';
import { CHUNK_CELLS, MAP_CELLS } from './pointMap';

const CELL = SIZE_X / MAP_CELLS;
const FLAT = 0.13;
const HIGH = 0.3;
const PER_STEP = 0.15;
const MOST_EDGE = 0.7;
const RIM = 14;

function topAt(cellX: number, cellZ: number) {
  const column = columnIndex(Math.floor(X0 + (cellX + 0.5) * CELL), Math.floor(Z0 + (cellZ + 0.5) * CELL));
  if (column < 0) return undefined;
  const { codes } = WORLD.voxels;
  let y = SIZE_Y - 1;
  while (y > 0 && !codes[column * SIZE_Y + y]) y--;
  return y;
}

export function reliefOf(chunk: number): Uint8Array {
  const [x0, z0] = [Math.floor(chunk / CHUNKS) * CHUNK_CELLS, (chunk % CHUNKS) * CHUNK_CELLS];
  return Uint8Array.from({ length: CHUNK_CELLS ** 2 }, (_, i) => {
    const [x, z] = [x0 + (i % CHUNK_CELLS), z0 + Math.floor(i / CHUNK_CELLS)];
    const top = topAt(x, z) ?? 0;
    const step = Math.abs(top - (topAt(x - 1, z) ?? top)) + Math.abs(top - (topAt(x, z - 1) ?? top));
    const rim = Math.min(1, Math.min(x, z, MAP_CELLS - 1 - x, MAP_CELLS - 1 - z) / RIM);
    return 255 * rim * Math.min(1, FLAT + (HIGH * top) / SIZE_Y + Math.min(MOST_EDGE, step * PER_STEP));
  });
}
