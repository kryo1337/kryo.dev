import { BLOCK_IDS, OPAQUE, SAND_LAYER_IDS } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { valueNoise } from '../map/noise';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';
import { WORLD } from '../map/world-data';
import { DIRS } from './grid';

const SAND_HEIGHT = Float32Array.of(0, ...BLOCK_IDS.map((id) => (id === 'sand' ? 1 : ((SAND_LAYER_IDS as readonly string[]).indexOf(id) + 1) / 8)));
export const SANDY = Uint8Array.from(SAND_HEIGHT, (height) => (height ? 1 : 0));

const NO_SAND = -1000;
const SAND_TOPS = new Float32Array(SIZE_X * SIZE_Z);
const SAND_KNOWN = new Uint8Array(SIZE_X * SIZE_Z);
const SAND_SOFT = 0.85;

const UNKNOWN = 0;
const MIXED = 1;
const PURE = 2;
const COLUMNS = new Uint8Array(SIZE_X * SIZE_Z);

export const DUNE_CELL = 2;
export const DUNE_REACH = DUNE_CELL + 2;

export function forgetSand() {
  SAND_KNOWN.fill(0);
  COLUMNS.fill(UNKNOWN);
}

const BEYOND = new Map<number, number>();

function beyondTop(x: number, z: number): number {
  const spot = x * 4096 + z;
  let top = BEYOND.get(spot);
  if (top === undefined) BEYOND.set(spot, (top = Math.round(duneHeight(x + 0.5, z + 0.5) * 8) / 8));
  return top;
}

const inside = (cx: number, cz: number) => cx >= 0 && cz >= 0 && cx < SIZE_X && cz < SIZE_Z;

export function sandTop(x: number, z: number): number {
  const cx = x - X0;
  const cz = z - Z0;
  if (!inside(cx, cz)) return beyondTop(x, z);
  const column = cx * SIZE_Z + cz;
  if (SAND_KNOWN[column]) return SAND_TOPS[column];
  const codes = WORLD.voxels.codes;
  const base = column * SIZE_Y;
  let y = SIZE_Y - 1;
  while (y >= 0 && !SANDY[codes[base + y]]) y--;
  SAND_KNOWN[column] = 1;
  return (SAND_TOPS[column] = y < 0 ? NO_SAND : y + Y0 + SAND_HEIGHT[codes[base + y]]);
}

export const sandNormal = [0, 1, 0];

export function slopeSand(x: number, y: number, z: number, d: number) {
  const top = (cx: number, cz: number) => {
    const h = sandTop(cx, cz);
    return h === NO_SAND || Math.abs(h - y) > 4 ? y : h;
  };
  const gx = (top(x + 1, z) + top(x + 1, z - 1) - top(x - 2, z) - top(x - 2, z - 1)) / 6;
  const gz = (top(x, z + 1) + top(x - 1, z + 1) - top(x, z - 2) - top(x - 1, z - 2)) / 6;
  const soft = SAND_SOFT / Math.hypot(gx, 1, gz);
  const [nx, ny, nz] = DIRS[d];
  sandNormal[0] = -gx * soft + nx * (1 - SAND_SOFT);
  sandNormal[1] = soft + ny * (1 - SAND_SOFT);
  sandNormal[2] = -gz * soft + nz * (1 - SAND_SOFT);
  const length = Math.hypot(sandNormal[0], sandNormal[1], sandNormal[2]);
  for (let a = 0; a < 3; a++) sandNormal[a] /= length;
}

export const sandTone = (x: number, y: number, z: number) => 0.8 + 0.2 * valueNoise(x + y * 3, z - y * 2, 13);

const EMPTY = -1;

function coverOf(column: number): number {
  const codes = WORLD.voxels.codes;
  const base = column * SIZE_Y;
  let y = SIZE_Y - 1;
  while (y >= 0 && !codes[base + y]) y--;
  return y < 0 ? EMPTY : y;
}

function isPure(cx: number, cz: number): boolean {
  if (!inside(cx, cz)) return true;
  const column = cx * SIZE_Z + cz;
  if (COLUMNS[column] !== UNKNOWN) return COLUMNS[column] === PURE;
  COLUMNS[column] = MIXED;
  const codes = WORLD.voxels.codes;
  const base = column * SIZE_Y;
  const top = coverOf(column);
  if (top < 0 || !SANDY[codes[base + top]]) return false;
  for (let y = top - 1; y >= 0; y--) if (!OPAQUE[codes[base + y]]) return false;
  let bare = top;
  for (const [dx, , dz] of DIRS) if ((dx || dz) && inside(cx + dx, cz + dz)) bare = Math.min(bare, coverOf((cx + dx) * SIZE_Z + cz + dz));
  for (let y = top - 1; y > bare; y--) if (!SANDY[codes[base + y]]) return false;
  COLUMNS[column] = PURE;
  return true;
}

export function isDune(cx: number, cz: number): boolean {
  if (!inside(cx, cz)) return false;
  const x0 = cx - (cx % DUNE_CELL);
  const z0 = cz - (cz % DUNE_CELL);
  for (let x = x0 - 1; x <= x0 + DUNE_CELL; x++) for (let z = z0 - 1; z <= z0 + DUNE_CELL; z++) if (!isPure(x, z)) return false;
  return true;
}
