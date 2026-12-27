import { CODES, LIQUID_KIND, OPAQUE } from '../map/blocks';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';
import { TRACKED, trackedCells, WORLD } from '../map/world-data';
import { CHUNK, CHUNKS } from '../map/chunks';

export const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;

export const CORNERS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
] as const;

const ROW = SIZE_Y * SIZE_Z;
const RADIUS = 14;

const SOURCE = new Uint8Array(OPAQUE.length);
for (const id of TRACKED) SOURCE[CODES[id]] = 1;
const LAVA = LIQUID_KIND.map((kind) => (kind === LIQUID_KIND[CODES.lava] ? 1 : 0));
for (let code = 0; code < LAVA.length; code++) if (LAVA[code]) SOURCE[code] = 1;

export const LIGHT = new Uint8Array(SIZE_X * SIZE_Y * SIZE_Z);

function spread(grid: Uint8Array, buckets: number[][], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const codes = WORLD.voxels.codes;
  for (let level = buckets.length - 1; level > 1; level--) {
    const list = buckets[level];
    const next = buckets[level - 1];
    const lit = level - 1;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      if (grid[i] !== level) continue;
      const y = i % SIZE_Y;
      const column = (i - y) / SIZE_Y;
      const z = column % SIZE_Z;
      const x = (column - z) / SIZE_Z;
      const visit = (n: number) => {
        if (grid[n] < lit && !OPAQUE[codes[n]]) {
          grid[n] = lit;
          next.push(n);
        }
      };
      if (x < x1) visit(i + ROW);
      if (x > x0) visit(i - ROW);
      if (y < y1) visit(i + 1);
      if (y > y0) visit(i - 1);
      if (z < z1) visit(i + SIZE_Y);
      if (z > z0) visit(i - SIZE_Y);
    }
  }
}

export const SKY_REACH = 30;
export const SKY = new Uint8Array(SIZE_X * SIZE_Y * SIZE_Z);

const roofs = new Uint8Array(SIZE_X * SIZE_Z);

function openSky(x0: number, x1: number, z0: number, z1: number) {
  const codes = WORLD.voxels.codes;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const column = x * SIZE_Z + z;
      const base = column * SIZE_Y;
      let y = SIZE_Y;
      while (y > 0 && !OPAQUE[codes[base + y - 1]]) y--;
      roofs[column] = y;
      SKY.fill(0, base, base + y);
      SKY.fill(SKY_REACH, base + y, base + SIZE_Y);
    }
  }
}

export function spreadSky(x0 = 0, x1 = SIZE_X - 1, z0 = 0, z1 = SIZE_Z - 1) {
  const codes = WORLD.voxels.codes;
  openSky(x0, x1, z0, z1);
  const buckets: number[][] = Array.from({ length: SKY_REACH + 1 }, () => []);
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const column = x * SIZE_Z + z;
      const base = column * SIZE_Y;
      const reach = (inside: boolean, neighbour: number) => {
        if (!inside) return;
        for (let y = roofs[column]; y < roofs[neighbour]; y++) {
          if (OPAQUE[codes[neighbour * SIZE_Y + y]]) continue;
          buckets[SKY_REACH].push(base + y);
        }
      };
      reach(x < x1, column + SIZE_Z);
      reach(x > x0, column - SIZE_Z);
      reach(z < z1, column + 1);
      reach(z > z0, column - 1);
      const edge = (outside: boolean, neighbour: number) => {
        if (!outside) return;
        for (let y = 0; y < SIZE_Y; y++) {
          const i = neighbour * SIZE_Y + y;
          if (SKY[i] > 1) buckets[SKY[i]].push(i);
        }
      };
      edge(x === x0 && x0 > 0, column - SIZE_Z);
      edge(x === x1 && x1 < SIZE_X - 1, column + SIZE_Z);
      edge(z === z0 && z0 > 0, column - 1);
      edge(z === z1 && z1 < SIZE_Z - 1, column + 1);
    }
  }
  spread(SKY, buckets, x0, x1, 0, SIZE_Y - 1, z0, z1);
}

const emptyBuckets = (): number[][] => Array.from({ length: 16 }, () => []);

export function lightWorld() {
  LIGHT.fill(0);
  const buckets = emptyBuckets();
  for (const id of TRACKED) {
    for (const i of trackedCells(id)) {
      LIGHT[i] = 15;
      buckets[15].push(i);
    }
  }
  const codes = WORLD.voxels.codes;
  for (let i = 0; i < codes.length; i++) {
    if (!LAVA[codes[i]]) continue;
    LIGHT[i] = 15;
    buckets[15].push(i);
  }
  spread(LIGHT, buckets, 0, SIZE_X - 1, 0, SIZE_Y - 1, 0, SIZE_Z - 1);
  spreadSky();
}

export function relight(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  dirty: Set<number>
) {
  const codes = WORLD.voxels.codes;
  const x0 = Math.max(0, minX - X0 - RADIUS);
  const x1 = Math.min(SIZE_X - 1, maxX - X0 + RADIUS);
  const y0 = Math.max(0, minY - Y0 - RADIUS);
  const y1 = Math.min(SIZE_Y - 1, maxY - Y0 + RADIUS);
  const z0 = Math.max(0, minZ - Z0 - RADIUS);
  const z1 = Math.min(SIZE_Z - 1, maxZ - Z0 + RADIUS);
  const sy = y1 - y0 + 1;
  const sz = z1 - z0 + 1;
  const before = new Uint8Array((x1 - x0 + 1) * sz * sy);
  const buckets = emptyBuckets();
  let k = 0;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const base = (x * SIZE_Z + z) * SIZE_Y;
      for (let y = y0; y <= y1; y++) {
        const i = base + y;
        before[k++] = LIGHT[i];
        LIGHT[i] = 0;
        if (SOURCE[codes[i]]) {
          LIGHT[i] = 15;
          buckets[15].push(i);
        }
      }
    }
  }
  const seed = (i: number) => {
    if (LIGHT[i] > 1) buckets[LIGHT[i]].push(i);
  };
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const base = (x * SIZE_Z + z) * SIZE_Y;
      if (y0 > 0) seed(base + y0 - 1);
      if (y1 < SIZE_Y - 1) seed(base + y1 + 1);
      if (x === x0 && x0 > 0) for (let y = y0; y <= y1; y++) seed(base - ROW + y);
      if (x === x1 && x1 < SIZE_X - 1) for (let y = y0; y <= y1; y++) seed(base + ROW + y);
      if (z === z0 && z0 > 0) for (let y = y0; y <= y1; y++) seed(base - SIZE_Y + y);
      if (z === z1 && z1 < SIZE_Z - 1) for (let y = y0; y <= y1; y++) seed(base + SIZE_Y + y);
    }
  }
  spread(LIGHT, buckets, x0, x1, y0, y1, z0, z1);
  k = 0;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const base = (x * SIZE_Z + z) * SIZE_Y;
      let changed = false;
      for (let y = y0; y <= y1; y++) {
        if (before[k++] !== LIGHT[base + y]) changed = true;
      }
      if (changed) markChunks(x - 1, x + 1, z - 1, z + 1, dirty);
    }
  }
}

export function resky(minX: number, maxX: number, minZ: number, maxZ: number, dirty: Set<number>) {
  const x0 = Math.max(0, minX - X0 - SKY_REACH);
  const x1 = Math.min(SIZE_X - 1, maxX - X0 + SKY_REACH);
  const z0 = Math.max(0, minZ - Z0 - SKY_REACH);
  const z1 = Math.min(SIZE_Z - 1, maxZ - Z0 + SKY_REACH);
  const rows: Uint8Array[] = [];
  for (let x = x0; x <= x1; x++) rows.push(SKY.slice((x * SIZE_Z + z0) * SIZE_Y, (x * SIZE_Z + z1 + 1) * SIZE_Y));
  spreadSky(x0, x1, z0, z1);
  rows.forEach((row, k) => {
    const x = x0 + k;
    for (let z = z0; z <= z1; z++) {
      const from = (z - z0) * SIZE_Y;
      const base = (x * SIZE_Z + z) * SIZE_Y;
      let y = 0;
      while (y < SIZE_Y && row[from + y] === SKY[base + y]) y++;
      if (y < SIZE_Y) markChunks(x - 1, x + 1, z - 1, z + 1, dirty);
    }
  });
}

export function markChunks(x0: number, x1: number, z0: number, z1: number, dirty: Set<number>) {
  const cx0 = Math.max(0, Math.floor(x0 / CHUNK));
  const cx1 = Math.min(CHUNKS - 1, Math.floor(x1 / CHUNK));
  const cz0 = Math.max(0, Math.floor(z0 / CHUNK));
  const cz1 = Math.min(CHUNKS - 1, Math.floor(z1 / CHUNK));
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cz = cz0; cz <= cz1; cz++) dirty.add(cx * CHUNKS + cz);
  }
}
