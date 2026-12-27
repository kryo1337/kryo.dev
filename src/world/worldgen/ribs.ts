import { type BlockId, SAND_LAYER_IDS } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { hash2 } from '../map/noise';
import type { Builder, Part, Vec3 } from './parts';
import { paveRoad } from './roads';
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
  whole: number;
}

const ORIGIN: Vec3 = [-30, 4, -134];
const ground = groundOf(ORIGIN);
const TABLE = 12;
const FLOOR_RADIUS = 9.4;
const SPUR = 5;
const LANE = { half: 3, from: -47, to: 42, foot: 50 };
const THICK = 3.4;
const CURVE = 2.1;
const RIBS: Rib[] = [
  { x: -35, half: 10, height: 19, whole: 0.72 },
  { x: -24, half: 14, height: 26, whole: 1 },
  { x: -13, half: 16, height: 30, whole: 1 },
  { x: -1, half: 18, height: 33, whole: 1 },
  { x: TABLE, half: 19, height: 35, whole: 1 },
  { x: 24, half: 17, height: 31, whole: 1 },
  { x: 35, half: 14, height: 25, whole: 1 },
  { x: 45, half: 10, height: 19, whole: 0.72 },
];

const axis = (x: number) => Math.round((TABLE - x) * 0.194);

const arc = (y: number, half: number, height: number) => half * (1 - (Math.max(0, y) / height) ** CURVE);

function footHeap(x: number, z: number): number {
  let heap = 0;
  for (const rib of RIBS) {
    for (const side of [-1, 1]) {
      const foot = axis(rib.x) + side * (arc(ground(rib.x, axis(rib.x) + side * rib.half), rib.half, rib.height) + 1.5);
      const away = Math.hypot(Math.max(0, Math.abs(x - rib.x) - 1.5), (z - foot) * 0.8);
      heap = Math.max(heap, Math.max(0, 1 - away / 5) ** 1.6);
    }
  }
  return heap;
}

function terrain(at: Builder) {
  for (let x = -47; x <= 49; x++) {
    for (let z = -33; z <= 33; z++) {
      const dune = ground(x, z);
      const height = mix(0, dune + footHeap(x, z), ease(FLOOR_RADIUS, FLOOR_RADIUS + 6, Math.hypot(x - TABLE, z)));
      if (height !== dune) reshape(at, x, z, dune, height);
    }
  }
}

function paving(at: Builder) {
  const across = (x: number, z: number) => (x >= LANE.from && x <= LANE.to ? Math.abs(z - axis(x)) : Infinity);
  const down = (x: number, z: number) => (z >= axis(x) && z <= LANE.foot ? Math.abs(x - SPUR) : Infinity);
  for (let x = LANE.from; x <= LANE.to; x++) {
    for (let z = -34; z <= LANE.foot; z++) {
      const aside = Math.min(across(x, z), down(x, z));
      if (aside <= LANE.half && Math.hypot(x - TABLE, z) > FLOOR_RADIUS + 0.6) paveRoad(at, x, z, aside === LANE.half);
    }
  }
}

function beacon(at: Builder, x: number, z: number) {
  const y = Math.floor(ground(x, z));
  at.fill([x - 1, y - 2, z - 1], [x + 1, y, z + 1], 'sandstone');
  at.fill([x, y + 1, z], [x, y + 3, z], 'glyphStone');
  at.set(x, y + 4, z, 'brazier');
}

function rib(at: Builder, { x, half, height, whole }: Rib) {
  const crown = height + THICK;
  const c = axis(x);
  for (const side of [-1, 1]) {
    const inward = side > 0 ? 'N' : 'S';
    const outward = side > 0 ? 'S' : 'N';
    const inner = (y: number) => Math.max(0, Math.round(arc(y, half, height)));
    const outer = (y: number) => Math.round(arc(y, half + THICK, crown));
    const top = Math.floor(whole === 1 ? crown : height * whole);
    const broken = (dx: number, y: number) => whole < 1 && y > top - 4 * hash2(x + Math.abs(dx) * 3, 7) - 1;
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
  max: [50, 40, 51],
  build(at) {
    terrain(at);
    paving(at);
    RIBS.forEach((each) => rib(at, each));
    circle(at);
    for (const side of [-1, 1]) {
      beacon(at, -42, axis(-42) + side * 6);
      for (const z of [30, 46]) beacon(at, SPUR + side * 6, z);
    }
  },
};
