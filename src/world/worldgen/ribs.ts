import { type BlockId, SAND_LAYER_IDS } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part, Vec3 } from './parts';
import { disc } from './shapes';

export const ease = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const groundOf = ([ox, oy, oz]: Vec3) => (x: number, z: number) => duneHeight(ox + x + 0.5, oz + z + 0.5) - oy;

const isLoose = (id: BlockId | undefined) => !id || id.startsWith('sand') && id !== 'sandstone';

export function reshape(at: Builder, x: number, z: number, before: number, after: number) {
  const eighths = Math.round(after * 8);
  const full = eighths >> 3;
  for (let y = Math.floor(Math.min(before, after)) - 1; y <= Math.max(before, after) + 1; y++) {
    if (!isLoose(at.get(x, y, z))) continue;
    at.set(x, y, z, y < full ? 'sand' : y === full && eighths & 7 ? SAND_LAYER_IDS[(eighths & 7) - 1] : null);
  }
}

interface Rib {
  x: number;
  half: number;
  height: number;
  north: number;
  south: number;
}

const ORIGIN: Vec3 = [-20, 4, -134];
const ground = groundOf(ORIGIN);
const TABLE = 12;
const FLOOR_RADIUS = 9.4;
const SPUR = 5;
const THICK = 3.4;
const CURVE = 2.1;
const RIBS: Rib[] = [
  { x: -35, half: 10, height: 19, north: 0.82, south: 0.6 },
  { x: -24, half: 14, height: 26, north: 1, south: 0.64 },
  { x: -13, half: 16, height: 30, north: 1, south: 1 },
  { x: -1, half: 18, height: 33, north: 1, south: 1 },
  { x: TABLE, half: 19, height: 35, north: 1, south: 1 },
  { x: 24, half: 17, height: 31, north: 0.72, south: 1 },
  { x: 35, half: 14, height: 25, north: 1, south: 0.86 },
  { x: 45, half: 10, height: 19, north: 0.7, south: 0.55 },
];

const axis = (x: number) => Math.round((TABLE - x) * 0.194);

const arc = (y: number, half: number, height: number) => half * (1 - (Math.max(0, y) / height) ** CURVE);

interface Lane {
  half: number;
  from: number;
  to: number;
  spot(along: number, aside: number): [x: number, z: number];
  along(x: number, z: number): [along: number, aside: number];
  climbs: [before: BlockId, after: BlockId];
  levels: Map<number, number>;
}

function lane(plan: Omit<Lane, 'levels'>, start: number): Lane {
  const levels = new Map<number, number>();
  for (const side of [-1, 1]) {
    let last = 0;
    for (let t = start; t >= plan.from - 1 && t <= plan.to + 1; t += side) {
      const near = [-4, -2, 0, 2, 4].reduce((sum, d) => sum + ground(...plan.spot(t + d, 0)), 0) / 5;
      if (Math.hypot(plan.spot(t, 0)[0] - TABLE, plan.spot(t, 0)[1]) > 10) last = Math.min(last + 1, Math.max(last - 1, Math.round(near)));
      levels.set(t, last);
    }
  }
  return { ...plan, levels };
}

const LANES = [
  lane(
    { half: 3, from: -40, to: 42, spot: (t, side) => [t, axis(t) + side], along: (x, z) => [x, z - axis(x)], climbs: ['stairSandW', 'stairSandE'] },
    TABLE
  ),
  lane({ half: 2, from: 6, to: 33, spot: (t, side) => [SPUR + side, t], along: (x, z) => [z, x - SPUR], climbs: ['stairSandN', 'stairSandS'] }, 6),
];

function footHeap(x: number, z: number): number {
  let heap = 0;
  for (const rib of RIBS) {
    for (const side of [-1, 1]) {
      const foot = axis(rib.x) + side * (arc(ground(rib.x, axis(rib.x) + side * rib.half), rib.half, rib.height) + 1.5);
      const away = Math.hypot(Math.max(0, Math.abs(x - rib.x + 1) - 2), (z - foot) * 0.8);
      heap = Math.max(heap, 3.2 * Math.max(0, 1 - away / 7) ** 1.6);
    }
  }
  return heap;
}

function terrain(at: Builder) {
  for (let x = -47; x <= 49; x++) {
    for (let z = -33; z <= 33; z++) {
      const dune = ground(x, z);
      const lanes = LANES.map((each) => ({ ...each, at: each.along(x, z) }));
      const clear = Math.min(...lanes.map(({ half, from, at: [t, aside] }) => (t < from ? 1 : ease(half + 2, half + 7, Math.abs(aside)))));
      let height = dune + footHeap(x, z) * clear;
      for (const { half, from, to, levels, at: [t, aside] } of lanes) {
        if (!levels.has(t)) continue;
        const level = [-2, -1, 0, 1, 2].reduce((sum, d) => sum + (levels.get(t + d) ?? levels.get(t) ?? 0), 0) / 5;
        const ends = Math.min(from < 0 ? ease(from - 1, from + 5, t) : 1, 1 - ease(to - 4, to + 1, t));
        height = mix(height, level, ends * (1 - ease(half + 1, half + 7, Math.abs(aside))));
      }
      reshape(at, x, z, dune, mix(0, height, ease(FLOOR_RADIUS, FLOOR_RADIUS + 6, Math.hypot(x - TABLE, z))));
    }
  }
}

function paving(at: Builder, { half, from, to, spot, climbs, levels }: Lane) {
  for (let t = from; t <= to - 3; t++) {
    const y = levels.get(t) ?? 0;
    const stair = (levels.get(t - 1) ?? y) > y ? climbs[0] : (levels.get(t + 1) ?? y) > y ? climbs[1] : null;
    for (let side = -half; side <= half; side++) {
      const [x, z] = spot(t, side);
      if (Math.hypot(x - TABLE, z) <= FLOOR_RADIUS + 0.6 || (from < 0 && t < from + 4)) continue;
      const buried = 1.7 * valueNoise(x + 40, z + 9, 6) + 0.16 * Math.abs(side) - (from < 0 ? 1.05 : 1.3);
      if (buried > 0.42) continue;
      at.set(x, y - 1, z, 'floorSlab');
      at.set(x, y, z, stair ?? (buried > 0.15 ? SAND_LAYER_IDS[Math.floor((buried - 0.15) * 8)] : null));
      at.set(x, y + 1, z, null);
    }
  }
}

function beacon(at: Builder, x: number, z: number) {
  const y = Math.floor(ground(x, z));
  at.fill([x - 1, y - 2, z - 1], [x + 1, y, z + 1], 'sandstone');
  at.fill([x, y + 1, z], [x, y + 3, z], 'glyphStone');
  at.set(x, y + 4, z, 'brazier');
}

function rib(at: Builder, { x, half, height, north, south }: Rib) {
  const crown = height + THICK;
  const c = axis(x);
  for (const side of [-1, 1]) {
    const limit = side < 0 ? north : south;
    const inward = side > 0 ? 'N' : 'S';
    const outward = side > 0 ? 'S' : 'N';
    const inner = (y: number) => Math.max(0, Math.round(arc(y, half, height)));
    const outer = (y: number) => Math.round(arc(y, half + THICK, crown));
    const top = Math.floor(limit === 1 ? crown : height * limit);
    const broken = (dx: number, y: number) => limit < 1 && y > top - 4 * hash2(x + dx * 3, side * 7) - 1;
    const base = Math.floor(ground(x, c + side * half)) - 3;
    for (let y = Math.max(-8, base); y <= top; y++) {
      const [a, b, a1, b0] = [inner(y), outer(y), inner(y + 1), outer(y - 1)];
      for (let dx = -1; dx <= 1; dx++) {
        if (broken(dx, y)) continue;
        const keel = dx ? 0 : 1;
        for (let r = Math.max(0, a - keel); r < b; r++) at.set(x + dx, y, c + side * r, 'sandstone');
        for (let r = b; r < b0 && y > 0 && !broken(dx, y - 1); r++) {
          at.set(x + dx, y, c + side * r, r === b ? `stairSand${inward}` : 'slabSand');
        }
        if (a1 >= a || a <= keel || broken(dx, y + 1)) continue;
        const tall = inner(y - 1) === a && y > 1;
        at.set(x + dx, tall ? y - 1 : y, c + side * (a - 1 - keel), `${tall ? 'steepTop' : 'slopeTop'}${outward}`);
      }
    }
  }
}

function fallen(at: Builder, x: number, z: number, length: number, turn: number) {
  for (let i = 0; i <= length * 2; i++) {
    const angle = turn + i * 0.035;
    const px = Math.round(x + (i / 2) * Math.cos(angle));
    const pz = Math.round(z + (i / 2) * Math.sin(angle));
    const top = Math.round(ground(px, pz) + 0.4 + 2.6 * Math.sin((Math.PI * i) / length / 2));
    at.fill([px - 1, top - 3, pz - 1], [px + 1, top, pz + 1], 'sandstone');
  }
}

function circle(at: Builder) {
  disc(at, [TABLE, -3, 0], FLOOR_RADIUS + 0.6, () => 'sandstone');
  disc(at, [TABLE, -2, 0], FLOOR_RADIUS + 0.6, () => 'sandstone');
  disc(at, [TABLE, -1, 0], FLOOR_RADIUS + 0.6, (r) => (r > 8.4 ? 'sandstone' : r > 5.4 && r < 6.5 ? 'floorDark' : r < 3.2 ? 'floorStar' : 'floorSlab'));
  for (const [dx, dz] of [[8, 4], [4, 8]]) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        at.set(TABLE + sx * dx, 0, sz * dz, 'glyphStone');
        at.set(TABLE + sx * dx, 1, sz * dz, 'brazier');
      }
    }
  }
  for (const side of [-1, 1]) at.fill([TABLE - 2, 0, side * 9], [TABLE + 2, 0, side * 9], 'sandstone');
  at.set(TABLE, 0, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 0, z: 0, rotationY: -Math.PI / 2, projectIndex: 4 });
}

export const ribs: Part = {
  name: 'ribs',
  origin: ORIGIN,
  min: [-48, -8, -34],
  max: [50, 40, 34],
  build(at) {
    terrain(at);
    LANES.forEach((each) => paving(at, each));
    RIBS.forEach((each) => rib(at, each));
    fallen(at, -20, 22, 11, 0.5);
    fallen(at, 26, -24, 10, -0.7);
    circle(at);
    for (const side of [-1, 1]) {
      beacon(at, -42, axis(-42) + side * 6);
      beacon(at, SPUR + side * 5, 31);
    }
  },
};
