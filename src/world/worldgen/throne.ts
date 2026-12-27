import type { BlockId } from '../map/blocks';
import { THRONE_ORIGIN, THRONE_WINDOW as WINDOW } from '../map/layout';
import { valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';
import { sandDrift } from './shapes';

const SIDES = [-1, 1] as const;
const WEST = 2;
const TOP = 20;
const TABLE = { x: 22, z: -7 };
const THRONE = 42;
const CARPET = 3;
const EYE = 5.3;
const ROUND = 0.3;
const VAULT = [16, 14, 14, 13, 12, 11, 10, 8, 6];
const RINGS: Record<number, number> = {
  12: 15, 13: 14, 14: 14, 15: 14, 16: 15,
  28: 14, 29: 13, 30: 13, 31: 13, 32: 14,
  38: 14, 39: 13, 40: 13, 41: 14, 42: 14, 43: 13, 44: 13,
  45: 13, 46: 12, 47: 12, 48: 11, 49: 10, 50: 10, 51: 9, 52: 9,
  53: 9, 54: 10, 55: 11, 56: 12, 57: 13, 58: 13,
};
const CORES = [13, 14, 15, 29, 30, 31, 39, 40];
const FLIGHTS = [
  { x: 12, y: 0, rise: 2 },
  { x: 29, y: 2, rise: 2 },
  { x: 36, y: 4, rise: 1 },
];
const STAGE = 5;
const BAYS = [
  { from: 2, to: 11, y: 0 },
  { from: 17, to: 27, y: 2 },
];

const ringHalf = (radius: number, y: number) =>
  Math.min(y > 12 ? 14 : 17, Math.floor(Math.sqrt(Math.max(0, (radius + ROUND) ** 2 - (y - WINDOW.y) ** 2))));
const halfAt = (x: number, y: number) => (RINGS[x] ? ringHalf(RINGS[x], y) : y < 12 ? 17 : VAULT[y - 12]);
const floorAt = (x: number) => FLIGHTS.reduce((y, flight) => y + Math.min(flight.rise, Math.max(0, Math.floor((x - flight.x + 1) / 2))), 0);
const isHalfStep = (x: number) => FLIGHTS.some((flight) => x >= flight.x && x < flight.x + flight.rise * 2 && (x - flight.x) % 2 === 0);

function wallAt(x: number, y: number): BlockId {
  if (CORES.includes(x)) return 'sandstone';
  if (x >= 41 && x <= 44) return 'glyphStone';
  if (RINGS[x]) return x > 44 && RINGS[x] % 2 ? 'sandstone' : 'plasterSand';
  if (y === 12) return 'sandstone';
  return y > 12 ? 'masonry' : 'glyphStone';
}

function carve(at: Builder) {
  for (let x = WEST; x <= 51; x++) {
    const floor = floorAt(x);
    for (let y = floor; y <= TOP + 1; y++) {
      const half = y > TOP ? -1 : halfAt(x, y);
      for (let z = -18; z <= 18; z++) {
        if (Math.abs(z) <= half) at.set(x, y, z, null);
        else if (Math.abs(z) <= half + 2 || at.get(x, y, z)) at.set(x, y, z, wallAt(x, y));
      }
    }
  }
}

function smoothRibs(at: Builder) {
  for (const x of CORES) {
    for (let y = floorAt(x) + 1; y <= TOP; y++) {
      const half = halfAt(x, y);
      const above = y === TOP ? half : halfAt(x, y + 1);
      const below = halfAt(x, y - 1);
      for (const side of SIDES) {
        const face = side < 0 ? 'N' : 'S';
        if (below < half) at.set(x, y, side * half, above === half ? `steep${face}` : `slope${face}`);
        else if (above < half) at.set(x, below === half ? y - 1 : y, side * half, below === half ? `steepTop${face}` : `slopeTop${face}`);
      }
    }
  }
}

function floors(at: Builder) {
  for (let x = WEST; x <= 51; x++) {
    const y = floorAt(x);
    const half = Math.min(17, halfAt(x, y));
    const step = isHalfStep(x);
    for (let z = -half; z <= half; z++) {
      const lane = Math.abs(z);
      const red = lane <= CARPET && x < THRONE + 3;
      at.set(x, y - 1, z, red ? (lane === CARPET ? 'clothSand' : 'clothRed') : 'floorSlab');
      if (step) at.set(x, y, z, red && lane < CARPET ? 'slabWood' : 'slabSand');
    }
  }
}

function benches(at: Builder) {
  for (const { from, to, y } of BAYS) {
    for (const side of SIDES) {
      for (let tier = 0; tier < 3; tier++) {
        const z = 11 + tier * 2;
        at.fill([from, y, side * z], [to, y + tier, side * 17], 'sandstone');
        at.fill([from, y + tier, side * z], [to, y + tier, side * z], 'plasterSand');
      }
      const middle = Math.round((from + to) / 2);
      at.set(middle, y + 4, side * 17, side < 0 ? 'trianglesS' : 'trianglesN');
      at.set(middle, y + 3, side * 15, 'lampGlobe');
    }
  }
}

function window(at: Builder) {
  for (let x = 52; x <= 58; x++) {
    for (let y = 0; y <= 23; y++) {
      for (let z = -15; z <= 15; z++) {
        const r = Math.hypot(y - WINDOW.y, z) - ROUND;
        if (r <= RINGS[x] && (x > 52 || y >= STAGE)) at.set(x, y, z, x > 52 || r < EYE ? null : r < EYE + 1 ? 'bronze' : 'latticeGridZ');
        else if (at.get(x, y, z) && r <= RINGS[x] + 2) at.set(x, y, z, RINGS[x] % 2 ? 'sandstone' : 'plasterSand');
      }
    }
  }
}

function throneStage(at: Builder) {
  const seat = STAGE + 1;
  at.fill([THRONE - 4, STAGE, -7], [THRONE - 4, STAGE, 7], 'slabDark');
  at.fill([THRONE - 3, STAGE, -7], [THRONE + 3, STAGE, 7], 'floorDark');
  at.fill([THRONE - 3, STAGE, -2], [THRONE - 2, STAGE, 2], 'clothRed');
  at.set(THRONE, seat, 0, 'monolithW');
  for (const side of SIDES) {
    at.fill([THRONE - 1, seat, side * 3], [THRONE + 1, seat, side * 4], 'verdigris');
    at.fill([THRONE - 1, seat + 1, side * 4], [THRONE + 1, seat + 1, side * 6], 'verdigris');
    at.set(THRONE - 2, seat, side * 6, 'brazier');
  }
}

function door(at: Builder) {
  for (let x = -1; x < WEST; x++) {
    const step = Math.abs(x);
    for (let y = 0; y <= 11 + step; y++) {
      const half = Math.floor(4.4 - (y - step) * 0.24) + step;
      at.fill([x, y, -half - 1], [x, y, half + 1], 'sandstone');
      at.fill([x, y, -half], [x, y, half], null);
    }
    at.fill([x, -1, -5], [x, -1, 5], 'floorSlab');
    at.fill([x, -1, -CARPET], [x, -1, CARPET], 'clothRed');
  }
}

function risingSun(at: Builder) {
  const base = 13;
  for (let y = base; y <= TOP; y++) {
    for (let z = -8; z <= 8; z++) {
      const r = Math.hypot(y - base, z);
      if (r > 8) continue;
      const depth = r < 2.5 ? 0 : r < 4 ? 2 : r < 5.4 ? 1 : r < 6.8 ? 2 : 0;
      if (depth) at.fill([WEST - depth, y, z], [WEST - 1, y, z], null);
      at.set(WEST - 1 - depth, y, z, r < 2.5 ? 'bronze' : depth === 1 ? 'sandstone' : 'plasterSand');
    }
  }
}

function corridor(at: Builder) {
  for (let z = -26; z <= 6; z++) {
    const hall = Math.abs(z) <= 6;
    const rib = !hall && z % 5 === 0;
    const height = hall ? 13 : 8;
    for (let y = 0; y <= height; y++) {
      const inset = rib ? 1 : Math.max(0, y - height + 2);
      at.fill([-6, y, z], [-1, y, z], y < 1 || rib ? 'sandstone' : 'ribbedStone');
      if (inset < 2) at.fill([inset - 5, y, z], [-2 - inset, y, z], null);
    }
    at.fill([-6, -1, z], [-1, -1, z], 'floorSlab');
    at.fill([-4, -1, z], [-3, -1, z], 'clothRed');
    if (!hall && !rib && (z + 100) % 5 === 3) at.set(-6, 1, z, 'lampGlobe');
  }
}

function furnish(at: Builder) {
  for (const side of SIDES) at.fill([TABLE.x - 3, 1, side * 4], [TABLE.x + 3, 1, side * 10], 'floorStar');
  at.set(TABLE.x, 2, TABLE.z, 'stoneTableW');
  at.machine({ x: TABLE.x, y: 2, z: TABLE.z, rotationY: -Math.PI / 2, projectIndex: 2 });
  at.fill([TABLE.x - 1, 2, -TABLE.z - 1], [TABLE.x + 1, 2, -TABLE.z + 1], 'slabSand');
  at.set(TABLE.x, 2, -TABLE.z, 'sandstone');
  at.set(TABLE.x, 3, -TABLE.z, 'brazier');
  at.fill([-5, 2, -3], [-5, 2, 3], 'stairSandWI');
  at.set(-5, 3, 0, 'trianglesE');
  at.set(-5, 0, -5, 'brazier');
  for (const x of [-5, -2]) {
    at.set(x, 0, 5, 'sandstone');
    at.set(x, 1, 5, 'brazier');
  }
  for (const side of SIDES) {
    for (const [x, z] of [[4, 6], [10, 6], [27, 4], [34, 6], [46, 8]]) {
      const y = floorAt(x);
      at.set(x, y, side * z, 'sandstone');
      at.set(x, y + 1, side * z, 'brazier');
    }
    at.set(WEST, 10, side * 9, 'stairSandWI');
    at.set(WEST, 11, side * 9, 'sandstone');
    at.set(WEST, 12, side * 9, 'brazier');
    at.set(WEST, 0, side * 7, 'urn');
    at.set(35, 4, side * 16, 'lampGlobe');
    for (const x of [33, 37]) at.set(x, floorAt(x), side * 16, 'urn');
  }
}

function drifts(at: Builder) {
  for (let x = WEST; x <= 51; x++) {
    if (x > 11 && x < 46) continue;
    for (let z = -17; z <= 17; z++) {
      const corner = Math.max(0, Math.abs(z) - 6) / 11;
      const depth = 8 * valueNoise(x + 40, z + 90, 5) * corner - 1.5;
      if (depth > 0) sandDrift(at, x, floorAt(x), z, Math.min(5, depth));
    }
  }
}

export const throne: Part = {
  name: 'throne',
  origin: THRONE_ORIGIN,
  min: [-6, -2, -27],
  max: [58, 23, 20],
  build(at) {
    carve(at);
    floors(at);
    smoothRibs(at);
    benches(at);
    window(at);
    corridor(at);
    door(at);
    risingSun(at);
    throneStage(at);
    furnish(at);
    drifts(at);
  },
};
