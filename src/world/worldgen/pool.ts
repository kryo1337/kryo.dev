import type { BlockId } from '../map/blocks';
import { POOL_ORIGIN, POOL_WINDOW as WINDOW } from '../map/layout';
import { valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';
import { sandDrift, stairs } from './shapes';

const ROOM = { x0: 2, x1: 42, top: 19 };
const BAY = 10;
const BASIN = { x0: 8, x1: 33, half: 10 };
const STEPS = { x0: 34, half: 13, rise: 4 };
const DAIS = STEPS.x0 + STEPS.rise;
const TABLE = 43;
const OUTSIDE = 58;
const HALLWAY = { x0: -5, x1: -2, z0: -4, z1: 27 };
const DIAL = { y: 15, face: 1 };
const SIDES = [-1, 1];

const bayAt = (x: number) => {
  const u = (x - ROOM.x0) % BAY;
  return u < 3 ? -1 : Math.min(u - 3, BAY - 1 - u);
};

const lean = (y: number) => Math.max(0, Math.floor((y - 4) / 2));

const framed = (x: number, y: number) => bayAt(x) === 0 || y < 6 || y > 17;

function innerHalf(x: number, y: number): number {
  const bay = bayAt(x);
  if (y < 4) return bay < 0 ? 15 : 17;
  return 14 - lean(y) + (bay < 0 ? 0 : framed(x, y) ? 1 : 3);
}

function shell(at: Builder) {
  for (let x = ROOM.x0; x <= ROOM.x1; x++) {
    const rib = bayAt(x) < 0;
    for (let y = 0; y <= ROOM.top; y++) {
      const half = innerHalf(x, y);
      at.fill([x, y, -half], [x, y, half], null);
      const wall: BlockId = rib ? 'sandstone' : y < 4 ? 'glyphStone' : framed(x, y) ? 'sandstone' : 'plasterSand';
      const leaning = rib && y >= 4;
      for (const side of SIDES) {
        at.fill([x, y, side * (half + 1)], [x, y, side * Math.min(18, half + 2)], wall);
        if (leaning) at.set(x, y, side * (half + 1), y % 2 ? null : side > 0 ? 'steepTopS' : 'steepTopN');
      }
    }
    at.fill([x, 20, -8], [x, 22, 8], rib ? 'sandstone' : 'masonry');
    if (bayAt(x) > 0) at.fill([x, 20, -6], [x, 20, 6], null);
    at.fill([x, 20, -1], [x, 21, 1], null);
    at.fill([x, -1, -17], [x, -1, 17], 'floorSlab');
    if (!rib) for (const side of SIDES) at.fill([x, 0, side * 16], [x, 0, side * 17], 'sandstone');
  }
}

function basin(at: Builder) {
  const { x0, x1, half } = BASIN;
  at.fill([x0 - 1, -1, -half - 1], [x1, -1, half + 1], 'sandstone');
  at.fill([x0, -2, -half], [x1, -2, half], 'floorDark');
  at.fill([x0 + 1, -1, -half], [x1 - 1, -1, half], 'water');
  at.fill([x0, -1, -half], [x0, -1, half], 'stairSandW');
  at.fill([x1, -1, -half], [x1, -1, half], 'stairSandE');
}

function dais(at: Builder) {
  const { x0, half, rise } = STEPS;
  at.fill([DAIS, 0, -17], [ROOM.x1, rise - 1, 17], 'sandstone');
  at.fill([DAIS, rise - 1, -14], [ROOM.x1, rise - 1, 14], 'floorSlab');
  stairs(at, [x0, 0, -half], 'E', half * 2 + 1, rise);
  for (const side of SIDES) {
    at.fill([x0, 0, side * (half + 1)], [DAIS, rise, side * 17], 'sandstone');
    at.fill([x0 - 1, 0, side * (half + 1)], [x0 - 1, 1, side * 15], 'sandstone');
    at.set(x0 - 1, 2, side * (half + 1), 'brazier');
    at.set(DAIS, rise + 1, side * (half + 1), 'brazier');
  }
}

const reach = (x: number) => {
  if (x <= 43) return 13;
  if (x === 44) return 12;
  if (x <= 46) return 11;
  return x <= 50 ? 8.4 : x <= 53 ? 10 : 11.4;
};

function sunWindow(at: Builder) {
  const floor = STEPS.rise;
  for (let x = ROOM.x1 + 1; x <= OUTSIDE; x++) {
    const radius = reach(x);
    for (let y = floor; y <= 20; y++) {
      for (let z = -14; z <= 14; z++) {
        const r = Math.hypot(y - WINDOW.y, z);
        const open = r <= radius || (Math.abs(z) <= 1 && y > WINDOW.y);
        if (open) at.set(x, y, z, null);
        else if (x < 48) at.set(x, y, z, x === 43 ? (Math.abs(z) > 13 ? 'sandstone' : 'ribbedStone') : x % 2 ? 'sandstone' : 'plasterSand');
        else if (at.get(x, y, z) && r < radius + 2) at.set(x, y, z, x > 53 ? 'sandstone' : 'plasterSand');
      }
    }
    if (x > 46) at.fill([x, 21, -1], [x, 22, 1], null);
    at.fill([x, floor - 1, -10], [x, floor - 1, 10], 'floorSlab');
  }
  at.set(46, WINDOW.y, 0, 'sunRingW');
  at.fill([OUTSIDE - 1, floor, -11], [OUTSIDE - 1, floor, 11], 'sandstone');
}

function doorway(at: Builder) {
  for (let y = 0; y <= 12; y++) {
    for (let x = -1; x <= 1; x++) {
      const nest = x === 1 ? 1 : 0;
      const half = 3 + nest - Math.floor(Math.max(0, y - 1 - nest) / 3);
      at.fill([x, y, -5], [x, y, 5], 'sandstone');
      if (half >= 0 && y < 10 + nest) at.fill([x, y, -half], [x, y, half], null);
    }
  }
  at.fill([-1, -1, -4], [1, -1, 4], 'floorSlab');
}

function dial(at: Builder) {
  const { y: middle, face } = DIAL;
  for (let y = 10; y <= ROOM.top; y++) {
    for (let z = -5; z <= 5; z++) {
      const r = Math.hypot(y - middle, z);
      const slot = Math.abs(z) <= 1 && r > 3.2;
      const depth = r <= 3.2 ? 0 : slot || r <= 4.5 ? 2 : r <= 5.6 ? 1 : 0;
      if (!at.get(face, y, z) || (r > 5.6 && !slot)) continue;
      if (depth) at.fill([face + 1 - depth, y, z], [face, y, z], null);
      at.set(face - depth, y, z, depth === 1 ? 'sandstone' : 'plasterSand');
    }
  }
  at.set(0, 11, 0, 'brazier');
}

function hallway(at: Builder) {
  const { x0, x1, z0, z1 } = HALLWAY;
  for (let z = z0; z <= z1; z++) {
    at.fill([x0, -1, z], [x1, -1, z], 'floorSlab');
    if (z <= 4) {
      at.fill([x0, 0, z], [x1, 10, z], null);
      continue;
    }
    at.fill([x0, 0, z], [x1, 5, z], null);
    at.fill([x0 + 1, 6, z], [x1 - 1, 7, z], null);
    at.set(x0, 4, z, 'steepTopW');
    at.set(x1, 4, z, 'steepTopE');
    const u = (z - 5) % 6;
    if (u < 2 || z > 25) continue;
    at.fill([x0 - 1, 1, z], [x0 - 1, 3, z], null);
    at.fill([x1 + 1, 1, z], [x1 + 1, 3, z], null);
    if (u === 3) at.set((z - 5) % 12 < 6 ? x0 - 1 : x1 + 1, 1, z, 'lampGlobe');
  }
  at.fill([x0 - 1, 0, z1], [x1 + 1, 1, z1], null);
  at.fill([x0 + 1, -1, -1], [x1 - 1, -1, z1], 'clothRed');
  at.fill([x0 + 1, -1, -1], [ROOM.x0 + 1, -1, 1], 'clothRed');
  at.fill([x0, 2, -3], [x0, 2, 3], 'stairSandWI');
  at.set(x0, 3, 0, 'trianglesE');
  for (const x of [x0, x1]) {
    at.set(x, 0, z0, 'sandstone');
    at.set(x, 1, z0, 'brazier');
  }
}

function furnish(at: Builder) {
  for (const side of SIDES) {
    at.set(ROOM.x0, 2, side * 9, 'trianglesE');
    at.fill([ROOM.x0, 0, side * 5], [ROOM.x0, 5, side * 5], 'sandstone');
    at.set(ROOM.x0, 6, side * 5, 'brazier');
    at.set(ROOM.x0, 9, side * 8, 'stairSandWI');
    at.set(ROOM.x0, 10, side * 8, 'sandstone');
    at.set(ROOM.x0, 11, side * 8, 'brazier');
    at.set(DAIS + 2, STEPS.rise, side * 13, 'urn');
  }
  for (let x = 8; x < STEPS.x0; x += BAY) {
    for (const side of SIDES) {
      at.set(x, 1, side * 16, 'lampGlobe');
      at.set(x, 6, side * 16, 'brazier');
    }
  }
  for (const x of [13, 23]) {
    for (const side of SIDES) {
      at.fill([x - 1, 0, side * 15], [x + 1, 0, side * 15], 'sandstone');
      at.set(x, 1, side * 15, 'brazier');
    }
  }
  at.fill([TABLE - 3, STEPS.rise - 1, -3], [TABLE + 3, STEPS.rise - 1, 3], 'floorStar');
  at.set(TABLE, STEPS.rise, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: STEPS.rise, z: 0, rotationY: -Math.PI / 2, projectIndex: 5 });
}

function drifts(at: Builder) {
  for (let x = ROOM.x0; x < STEPS.x0; x++) {
    const bay = bayAt(x);
    if (bay < 0) continue;
    for (const side of SIDES) {
      for (const d of [16, 17]) sandDrift(at, x, 1, side * d, (d - 14.4) * 2.4 - bay * 1.9 + valueNoise(x + side * 40, 7, 6) * 4 - 2);
    }
  }
}

export const pool: Part = {
  name: 'pool',
  origin: POOL_ORIGIN,
  min: [-6, -2, -20],
  max: [58, 22, 27],
  build(at) {
    shell(at);
    basin(at);
    dais(at);
    sunWindow(at);
    doorway(at);
    dial(at);
    hallway(at);
    furnish(at);
    drifts(at);
  },
};
