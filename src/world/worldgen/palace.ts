import type { BlockId, Facing } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { PALACE_ORIGIN } from '../map/layout';
import { hash2, valueNoise } from '../map/noise';
import { heap } from './garden';
import type { Builder, Part } from './parts';
import { palm, stairs } from './shapes';

export const PODIUM = 8;
export const TERRACE = 22;
export const UPPER = 32;
export const NECK = { x0: -16, x1: 60, half: 15, top: 50 };
export const DISH = { x0: -52, x1: 108, half: 72, from: 48, to: 68, floor: 64, rim: 74, wall: 13 };
export const EDGE = { x0: -38, x1: 88, half: 74 };
export const SIDES = [-1, 1] as const;

const FLIGHTS = [-28, 80];
const COURT_HALF = 36;

type Row = (y: number) => BlockId;
type Put = (u: number, y: number, out: number, id: BlockId | null) => void;

interface Slab {
  from: number;
  to: number;
  x0: number;
  x1: number;
  half: number;
  west: number;
  east: number;
  side: number;
  block: Row;
}

export function onFace(at: Builder, dir: Facing, plane: number): Put {
  if (dir === 'W') return (u, y, out, id) => at.set(plane - out, y, u, id);
  if (dir === 'E') return (u, y, out, id) => at.set(plane + out, y, u, id);
  if (dir === 'N') return (u, y, out, id) => at.set(u, y, plane - out, id);
  return (u, y, out, id) => at.set(u, y, plane + out, id);
}

const INWARD: Record<Facing, Facing> = { N: 'S', S: 'N', E: 'W', W: 'E' };

export function buttress(at: Builder, dir: Facing, plane: number, [u, y]: [number, number], width: number, depth: number, block: BlockId) {
  const put = onFace(at, dir, plane);
  for (let i = 0; i < depth; i++) {
    for (let w = u; w < u + width; w++) {
      for (let out = -4; out < depth - i; out++) {
        put(w, y + 2 * i, out, block);
        put(w, y + 2 * i + 1, out, block);
      }
      put(w, y + 2 * i, depth - i, `steep${INWARD[dir]}`);
    }
  }
}

export function niche(at: Builder, dir: Facing, plane: number, [u, y]: [number, number], half: number, height: number, back: BlockId) {
  const put = onFace(at, dir, plane);
  const taper = (k: number) => Math.floor(k / 5);
  for (let k = 0; k <= height + 2; k++) {
    for (let w = -half - 2; w <= half + 2; w++) {
      const reach = Math.abs(w) + taper(k);
      if (reach > half + 2) continue;
      const step = Math.min(3, half + 1 - reach, height - k);
      for (let out = -4; out <= 1; out++) {
        const open = step > 0 && out > 1 - step;
        put(u + w, y + k, out, open ? null : step > 2 && out === -2 ? back : step === 2 ? 'ribbedStone' : 'plasterSand');
      }
    }
  }
  for (const k of [height - 4, height - 3]) put(u, y + k, -2, 'lampGlow');
}

function slab(at: Builder, { from, to, x0, x1, half, west, east, side, block }: Slab) {
  for (let y = from; y <= to; y++) {
    const inset = (lean: number) => Math.floor((y - from) * lean);
    at.fill([x0 + inset(west), y, inset(side) - half], [x1 - inset(east), y, half - inset(side)], block(y));
  }
}

function slit(at: Builder, dir: Facing, plane: number, [u0, u1]: [number, number], y: number) {
  const put = onFace(at, dir, plane);
  for (let u = u0; u <= u1; u++) {
    put(u, y, 0, null);
    put(u, y, -1, null);
    put(u, y, -2, 'floorDark');
  }
}

function rail(at: Builder, [x0, z0]: [number, number], [x1, z1]: [number, number], y: number) {
  at.fill([x0, y, z0], [x1, y, z1], 'sandstone');
}

function skylight(at: Builder, x: number, z: number) {
  for (let k = 0; k < 3; k++) at.fill([x + k, UPPER + k, z + k], [x + 11 - k, UPPER + k, z + 13 - k], k === 1 ? 'glyphStone' : 'sandstone');
  at.fill([x + 5, UPPER + 1, z], [x + 6, UPPER + 2, z + 13], null);
  at.fill([x + 5, UPPER, z + 1], [x + 6, UPPER, z + 12], 'floorDark');
}

export function planter(at: Builder, [x0, za]: [number, number], [x1, zb]: [number, number], y: number) {
  const [z0, z1] = [Math.min(za, zb), Math.max(za, zb)];
  at.fill([x0, y, z0], [x1, y, z1], 'sandstone');
  for (let x = x0 + 1; x < x1; x++) {
    for (let z = z0 + 1; z < z1; z++) {
      const thick = valueNoise(x + 60, z + 220, 4);
      const pick = hash2(x * 5 + 1, z * 3 + y);
      at.set(x, y, z, thick > 0.35 ? 'grassFull' : 'coarseDirt');
      if (thick > 0.6 && pick < 0.45) at.set(x, y + 1, z, pick < 0.3 ? 'leaves' : 'shrub');
      else if (pick > 0.97) at.set(x, y + 1, z, 'agave');
      else if (pick > 0.45) at.plant(pick > 0.88 ? 'flowers' : 'tufts', x, y + 1, z);
    }
  }
}

function pier(at: Builder, dir: Facing, plane: number, u: number, width: number) {
  const put = onFace(at, dir, plane);
  for (let w = u; w < u + width; w++) {
    for (let y = -2; y < PODIUM - 2; y++) {
      for (let out = -2; out <= (y < 2 ? 2 : 1); out++) put(w, y, out, 'sandstone');
    }
    put(w, PODIUM - 2, 1, `stairSand${INWARD[dir]}`);
    put(w, 2, 2, `stairSand${INWARD[dir]}`);
  }
}

function podium(at: Builder) {
  const { x0, x1, half } = EDGE;
  const block: Row = (y) => (y === PODIUM - 1 ? 'sandstone' : y === PODIUM - 3 ? 'glyphStone' : y < 2 ? 'splitStone' : 'masonry');
  slab(at, { from: -3, to: PODIUM - 1, x0: x0 - 2, x1: x1 + 2, half: half + 2, west: 0.2, east: 0.2, side: 0.2, block });
  at.fill([x0 + 1, PODIUM - 1, 1 - half], [x1 - 1, PODIUM - 1, half - 1], 'floorSlab');
  for (const side of SIDES) {
    rail(at, [x0, side * half], [x1, side * half], PODIUM);
    rail(at, [x0, side * 26], [x0, side * half], PODIUM);
    rail(at, [x1, side * COURT_HALF], [x1, side * half], PODIUM);
    for (let x = -16; x <= 68; x += 12) pier(at, side < 0 ? 'N' : 'S', side * (half + 1), x, 4);
    for (const z of [32, 44, 56, 68]) pier(at, 'W', x0 - 1, side * z - (side < 0 ? 3 : 0), 4);
    for (const z of [40, 52, 64]) pier(at, 'E', x1 + 1, side * z - (side < 0 ? 3 : 0), 4);
    for (const x of FLIGHTS) {
      at.fill([x - 1, 0, side * (half + 1)], [x + 7, PODIUM + 1, side * (half + 9)], null);
      at.fill([x, PODIUM, side * half], [x + 6, PODIUM + 1, side * half], null);
      for (const edge of [x - 1, x + 7]) at.set(edge, PODIUM, side * half, 'sandstone');
      stairs(at, [x, 0, side * (half + PODIUM)], side < 0 ? 'S' : 'N', 7, PODIUM, 'sandstone');
      for (const edge of [x - 1, x + 7]) {
        for (let k = 0; k <= PODIUM; k++) at.fill([edge, -2, side * (half + 1 + k)], [edge, PODIUM - k, side * (half + 1 + k)], 'sandstone');
        at.set(edge, PODIUM + 1, side * half, 'glyphStone');
        at.set(edge, PODIUM + 2, side * half, 'brazier');
      }
    }
  }
}

function podiumGarden(at: Builder) {
  for (const side of SIDES) {
    planter(at, [-37, side * 46], [-33, side * 66], PODIUM);
    planter(at, [-37, side * 28], [-33, side * 40], PODIUM);
    planter(at, [77, side * 54], [81, side * 58], PODIUM);
    for (const [x, z, height] of [[-35, 50, 8], [-35, 34, 7], [79, 56, 7]]) palm(at, x, PODIUM + 1, side * z, height);
  }
}

function tiers(at: Builder) {
  const low: Row = (y) => (y === TERRACE - 1 ? 'sandstone' : y === TERRACE - 3 ? 'glyphStone' : 'masonry');
  const high: Row = (y) => (y === UPPER - 1 ? 'sandstone' : y === UPPER - 3 ? 'glyphStone' : 'strata');
  slab(at, { from: PODIUM, to: TERRACE - 1, x0: -16, x1: 76, half: 64, west: 0.16, east: 0.3, side: 0.22, block: low });
  slab(at, { from: TERRACE, to: UPPER - 1, x0: 10, x1: 74, half: 60, west: 0.12, east: 0.3, side: 0.2, block: high });
  for (const side of SIDES) {
    const dir = side < 0 ? 'N' : 'S';
    for (let x = -10; x <= 70; x += 16) buttress(at, dir, side * 64, [x, PODIUM], 4, 5, 'plasterSand');
    for (let x = 0; x <= 64; x += 16) niche(at, dir, side * 64, [x, PODIUM], 3, 8, 'woodCarved');
    for (const z of [50, 59]) buttress(at, 'E', 76, [side * z - (side < 0 ? 3 : 0), PODIUM], 4, 5, 'plasterSand');
    for (let x = 14; x < 70; x += 14) slit(at, dir, side * 59, [x, x + 9], TERRACE + 5);
    for (const z of [22, 34, 46]) slit(at, 'W', 10, [Math.min(side * z, side * (z + 8)), Math.max(side * z, side * (z + 8))], TERRACE + 5);
    rail(at, [10, side * 62], [72, side * 62], TERRACE);
    for (const x of [17, 34, 51]) skylight(at, x, side < 0 ? -45 : 32);
    planter(at, [14, side * 50], [68, side * 54], UPPER);
    at.fill([11, UPPER, side * 58], [72, UPPER, side * 58], 'sandstone');
    at.fill([11, UPPER, side * 17], [11, UPPER, side * 58], 'sandstone');
    at.fill([72, UPPER, side * 22], [72, UPPER, side * 58], 'sandstone');
  }
}

function neck(at: Builder) {
  const block: Row = (y) => (y % 11 === 0 ? 'sandstone' : 'plasterSand');
  slab(at, { from: PODIUM, to: NECK.top, x0: NECK.x0, x1: NECK.x1, half: NECK.half + 1, west: 0, east: 0.045, side: 0.045, block });
  for (let x = -10; x < 58; x += 8) {
    for (const side of SIDES) {
      at.fill([x, UPPER + 2, side * 12], [x + 1, NECK.top - 4, side * 16], null);
      at.fill([x + 3, UPPER, side * 15], [x + 6, NECK.top - 1, side * 17], 'sandstone');
    }
  }
}

function soffit(x: number, z: number): [number, BlockId, BlockId] {
  const { x0, x1, half, from, to } = DISH;
  const away = Math.abs(z);
  const west = (NECK.x0 - x) / (NECK.x0 - x0);
  const east = (x - NECK.x1) / (x1 - NECK.x1);
  const flank = (away - NECK.half) / (half - NECK.half);
  const t = Math.max(west, east, flank, 0);
  const slope = from + Math.floor(t * (to - from));
  if (t === 0) return [from, 'sandstone', 'sandstone'];
  if (t === west && away <= 3) return away <= 1 ? [Math.min(62, slope + 3), 'floorDark', 'sandstone'] : [slope - 1, 'plasterSand', 'plasterSand'];
  if (t > 0.95) return [to - 2, 'sandstone', 'sandstone'];
  const long = flank === t;
  const start = long ? NECK.x0 + t * (x0 - NECK.x0) : -NECK.half - t * (half - NECK.half);
  const span = long ? NECK.x1 - NECK.x0 + t * (x1 - x0 - NECK.x1 + NECK.x0) : -2 * start;
  const bays = long ? 9 : 7;
  const g = (((long ? x : z) - start) / span) * bays;
  const middle = (Math.abs((g % 1) - 0.5) / bays) * span < 0.5;
  if ((Math.abs(g - Math.round(g)) / bays) * span <= 0.8 + t * 1.2) return [slope - 1, 'sandstone', 'plasterSand'];
  const band = Math.floor(t * 5);
  const low = from + band * 4;
  const depth = t * 5 - band;
  if (depth < 0.22) return [low, 'sandstone', 'glyphStone'];
  const lamp = middle && band > 0 && Math.abs(depth - 0.6) < 0.07;
  return [band === 3 ? 62 : low + 4, lamp ? 'lampGlow' : 'masonry', 'masonry'];
}

function dish(at: Builder) {
  const { x0, x1, half, from, floor, rim, wall } = DISH;
  for (let x = x0; x <= x1; x++) {
    for (let z = -half; z <= half; z++) {
      const edge = Math.min(x - x0, x1 - x, half - Math.abs(z));
      const [under, face, body] = soffit(x, z);
      const top = edge <= wall ? rim - 1 : floor - 1;
      for (let y = under; y <= top; y++) {
        const crown: BlockId = y === rim - 1 || y < 69 ? 'sandstone' : 'glyphStone';
        at.set(x, y, z, y === under ? face : y > 67 ? crown : body);
      }
      const along = edge === half - Math.abs(z) ? x : z;
      const row = edge === 4 || edge === 7 || edge === 10;
      if (row && hash2(Math.floor((along + edge * 3) / 9), edge) > 0.45 && (along + edge * 3 + 900) % 9 > 1) at.set(x, rim - 1, z, null);
    }
  }
  at.fill([x0, from, -1], [x0 + wall + 1, rim - 1, 1], null);
  at.fill([x0 + wall + 1, floor - 1, -1], [x0 + wall + 1, floor, 1], 'sandstone');
  at.fill([x0 + wall + 1, floor + 1, -1], [x0 + wall + 1, floor + 1, 1], 'slabSand');
}

function eastCourt(at: Builder) {
  for (let y = PODIUM; y <= UPPER + 1; y++) {
    const half = 18 + Math.floor((y - PODIUM) * 0.25);
    at.fill([NECK.x1 + 1, y, -half], [90, y, half], null);
  }
}

function drifts(at: Builder) {
  const { x0, x1, half } = EDGE;
  for (let x = x0 - 14; x <= x1 + 14; x++) {
    for (let z = -half - 14; z <= half + 14; z++) {
      const away = Math.max(x0 - 2 - x, x - x1 - 2, Math.abs(z) - half - 2);
      const onFlight = Math.abs(z) >= half && FLIGHTS.some((flight) => x >= flight - 1 && x <= flight + 7);
      if (away < -1 || away > 11 || onFlight || (x < x0 && Math.abs(z) < 27) || (x > x1 && Math.abs(z) < COURT_HALF)) continue;
      const swell = Math.min(4.4, 13 * Math.max(0, valueNoise(x + 90, z + 170, 22) - 0.4));
      const pile = swell * (1 - Math.max(0, away) / 12) ** 1.4 + 0.5 * valueNoise(x, z, 5) - 0.3;
      if (pile > 0.1) heap(at, x, z, duneHeight(x + 0.5, z + 0.5) - PALACE_ORIGIN[1] + pile);
    }
  }
}

export const palace: Part = {
  name: 'palace',
  origin: PALACE_ORIGIN,
  min: [-64, -4, -90],
  max: [120, 83, 90],
  build(at) {
    podium(at);
    tiers(at);
    neck(at);
    dish(at);
    podiumGarden(at);
    eastCourt(at);
    drifts(at);
  },
};
