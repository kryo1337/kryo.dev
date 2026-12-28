import { PLAIN_LIGHT, TALL, UNIT } from '../../src/home/sky/format';
import { BLOCK_IDS, OPAQUE, WORLD } from '../../src/world/map';
import { DIRS, LIGHT } from '../../src/world/render/grid';
import { SUN_DIR } from '../../src/world/scene/sky';
import { cornerOf, indexOf, inside, PLANE, type Placed } from './quads';

type Blockers = Map<number, Placed[]>;

const opaque = (cell: number) => OPAQUE[WORLD.voxels.codes[cell]] === 1;
const GLOW = /^(lamp|lantern|glowstone|brazier)/;
const RAY = 420;
const SPOTS = [0.25, 0.75].flatMap((u) => [0.25, 0.75].map((v) => [u, v]));
const sun = [SUN_DIR.x, SUN_DIR.y, SUN_DIR.z];

function findBlockers(all: Placed[]): Blockers {
  const blockers: Blockers = new Map();
  for (const placed of all) {
    const [cell, quad] = placed;
    if (opaque(cell)) continue;
    const [across, along] = PLANE[quad[3] >> 1];
    const lo = quad.slice(0, 3);
    const hi = quad.slice(0, 3);
    hi[across] += quad[5];
    hi[along] += quad[6];
    const base = cornerOf(cell);
    const from = lo.map((v, k) => Math.floor((v + 0.5) / UNIT) + base[k]);
    const to = hi.map((v, k) => Math.max(from[k], Math.ceil((v - 0.5) / UNIT) - 1 + base[k]));
    for (let x = from[0]; x <= to[0]; x++)
      for (let y = from[1]; y <= to[1]; y++)
        for (let z = from[2]; z <= to[2]; z++) {
          if (!inside(x, y, z)) continue;
          const at = indexOf(x, y, z);
          const list = blockers.get(at);
          if (list) list.push(placed);
          else blockers.set(at, [placed]);
        }
  }
  return blockers;
}

function crosses([cell, quad]: Placed, from: readonly number[]): boolean {
  const axis = quad[3] >> 1;
  const base = cornerOf(cell);
  const t = (base[axis] + quad[axis] / UNIT - from[axis]) / sun[axis];
  if (t < 0.03) return false;
  return PLANE[axis].every((k, side) => {
    const v = (from[k] + sun[k] * t - base[k]) * UNIT - quad[k];
    return v >= 0 && v <= quad[5 + side];
  });
}

function sunlit(from: readonly number[], blockers: Blockers): boolean {
  const cell = from.map(Math.floor);
  const step = sun.map(Math.sign);
  const next = from.map((v, k) => (step[k] > 0 ? cell[k] + 1 - v : v - cell[k]) / Math.abs(sun[k]));
  for (let n = 0; n < RAY; n++) {
    if (!inside(cell[0], cell[1], cell[2])) return true;
    const at = indexOf(cell[0], cell[1], cell[2]);
    if (opaque(at) || blockers.get(at)?.some((placed) => crosses(placed, from))) return false;
    const axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    cell[axis] += step[axis];
    next[axis] += 1 / Math.abs(sun[axis]);
  }
  return true;
}

const OPEN_REACH = 44;
const TURNS = 8;
const OPEN_RAYS = [0.08, 0.35, 0.8].flatMap((elevation) =>
  Array.from({ length: TURNS }, (_, i) => {
    const turn = ((i + elevation) / TURNS) * Math.PI * 2;
    return [Math.cos(elevation) * Math.cos(turn), Math.sin(elevation), Math.cos(elevation) * Math.sin(turn)];
  })
);
const ENCLOSED = 0.08;
const OPEN = 0.24;

function escapes(x: number, y: number, z: number, ray: number[]): boolean {
  for (let step = 1; step <= OPEN_REACH; step++) {
    const cx = Math.floor(x + ray[0] * step);
    const cy = Math.floor(y + ray[1] * step);
    const cz = Math.floor(z + ray[2] * step);
    if (!inside(cx, cy, cz)) return true;
    if (opaque(indexOf(cx, cy, cz))) return false;
  }
  return true;
}

function underRoof(x: number, y: number, z: number): boolean {
  while (++y < TALL) if (opaque(indexOf(x, y, z))) return true;
  return false;
}

function openShare(cell: number): number {
  const [x, y, z] = cornerOf(cell);
  if (!underRoof(x, y, z)) return 1;
  return OPEN_RAYS.filter((ray) => escapes(x + 0.5, y + 0.5, z + 0.5, ray)).length / OPEN_RAYS.length;
}

function lightOf([cell, quad]: Placed, shares: Float32Array, blockers: Blockers): number {
  const id = BLOCK_IDS[WORLD.voxels.codes[cell] - 1];
  const base = cornerOf(cell);
  const dir = quad[3];
  const axis = dir >> 1;
  const middle = base.map((v, k) => v + quad[k] / UNIT);
  PLANE[axis].forEach((k, side) => (middle[k] += quad[5 + side] / UNIT / 2));
  const front = middle.map((v, k) => Math.floor(v + DIRS[dir][k] * 0.5));
  let at = inside(front[0], front[1], front[2]) ? indexOf(front[0], front[1], front[2]) : cell;
  if (opaque(at)) at = cell;
  if (shares[at] < 0) shares[at] = openShare(at);
  const sky = Math.min(1, Math.max(0, (shares[at] - ENCLOSED) / (OPEN - ENCLOSED)));
  if (sky === 1) return PLAIN_LIGHT;
  if (GLOW.test(id) && LIGHT[at] > 13) return 15;
  const lamp = (LIGHT[at] / 15) ** 2.2;
  const lit = SPOTS.filter((spot) => {
    if (DIRS[dir][axis] * sun[axis] < 0) return false;
    const from = base.map((v, k) => v + quad[k] / UNIT + DIRS[dir][k] * 0.02);
    PLANE[axis].forEach((k, side) => (from[k] += (quad[5 + side] / UNIT) * spot[side]));
    return sunlit(from, blockers);
  });
  const inner = 0.24 + 0.75 * lamp + 1.1 * (lit.length / SPOTS.length);
  const mixed = inner + (1 - inner) * sky * sky * (3 - 2 * sky);
  return Math.max(1, Math.min(15, Math.round(PLAIN_LIGHT * mixed)));
}

export function bakeLight(all: Placed[]): Uint8Array {
  const shares = new Float32Array(WORLD.voxels.codes.length).fill(-1);
  const blockers = findBlockers(all);
  return Uint8Array.from(all, (placed) => lightOf(placed, shares, blockers));
}
