import { type BlockId, SAND_LAYER_IDS } from '../map/blocks';
import { HALL_ORIGIN, HALL_WINDOW as WINDOW } from '../map/layout';
import { valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';

const LENGTH = 40;
const BACK = 46;
const CEILING = 20;
const TOP = 46;
const AXIS_HALF = 3;
const COURT = -46;
const DAIS = { x0: 21, x1: 39, half: 6 };
const TABLE = 27;
const PIERS = [0, 8, 16, 24, 32];
const OPEN_PIERS = new Set([16, 24]);

const layer = (depth: number): BlockId | null => (depth >= 8 ? 'sand' : depth >= 1 ? SAND_LAYER_IDS[Math.floor(depth) - 1] : null);

interface Tier {
  from: number;
  to: number;
  half: number;
  lean: number;
  x0: number;
  x1: number;
  block: BlockId;
}

const TIERS: Tier[] = [
  { from: 0, to: 15, half: 26, lean: 0.34, x0: -8, x1: 50, block: 'masonry' },
  { from: 16, to: 17, half: 19, lean: 0, x0: -4, x1: 46, block: 'sandstone' },
  { from: 18, to: 30, half: 23, lean: 0.5, x0: -7, x1: 49, block: 'plasterSand' },
  { from: 31, to: 32, half: 14, lean: 0, x0: 1, x1: 42, block: 'sandstone' },
  { from: 33, to: TOP - 1, half: 18, lean: 0.45, x0: -2, x1: 45, block: 'plasterSand' },
];
const FINS = [-3, 9, 21, 33];

const tierAt = (y: number) => TIERS.find(({ to }) => y <= to)!;
const leaning = (y: number, { from, half, lean }: Tier) => half - Math.floor((y - from) * lean);

function pierAt(x: number): number | null {
  const pier = PIERS.find((start) => x === start || x === start + 1);
  return pier ?? (x === LENGTH - 1 ? x : null);
}

function innerHalf(x: number, y: number, z: number): number {
  const pier = pierAt(x);
  if (pier !== null) {
    if (y > 9) return Math.max(1, 7 - Math.floor((y - 9) / 1.7));
    if (z < 0 || !OPEN_PIERS.has(pier)) return 7;
    if (y > 7) return 7 + (9 - y);
  }
  if (y <= 9) return 9;
  if (y === 10) return 8;
  return 9 - Math.floor((y - 10) / 2.6);
}

const inWindow = (y: number, z: number) => Math.hypot(y - WINDOW.y, z) <= WINDOW.radius || (Math.abs(z) <= 1 && y > WINDOW.y && y < CEILING);

function shell(at: Builder) {
  at.fill([-18, -3, -26], [BACK + 4, -1, 26], 'sandstone');
  for (let y = 0; y < TOP; y++) {
    const tier = tierAt(y);
    const half = leaning(y, tier);
    const rise = Math.floor((y - tier.from) * 0.3);
    at.fill([tier.x0 + rise, y, -half], [tier.x1 - rise, y, half], tier.block);
    if (y < 18) at.fill([BACK + 1, y, -14], [BACK + 6, y, 14], null);
    if (y < 34) at.fill([BACK - 6, y, -13], [BACK, y, 13], y > 17 ? 'plasterSand' : 'masonry');
  }
  for (let y = 21; y < 29; y++) {
    const half = leaning(y, tierAt(y));
    for (let x = 2; x < 44; x += 4) {
      for (const side of [-1, 1]) at.fill([x, y, side * (half - 1)], [x, y, side * 24], null);
    }
  }
  for (const z of [-9, -5, 4, 8]) at.fill([44, 21, z], [52, 40, z + 1], null);
  for (let y = 0; y < 38; y++) {
    const reach = 34 - Math.floor(y * 0.62);
    for (const x of FINS) at.fill([x, y, -reach], [x + 3, y, reach], 'plasterSand');
    for (const side of [-1, 1]) {
      at.fill([BACK - 4, y, side * 14], [BACK + 13 - Math.floor(y * 0.45), y, side * 19], 'plasterSand');
      if (y > 4 && y < 30) at.fill([BACK + 2, y, side * 16], [BACK + 14, y, side * 17], null);
    }
  }
}

function facade(at: Builder) {
  for (const side of [-1, 1]) {
    for (let y = 0; y < TOP - 3; y++) {
      const out = 19 - Math.floor(y * 0.28);
      const wide = 18 - Math.floor(y * 0.12);
      at.fill([-out, y, side * 7], [0, y, side * wide], 'plasterSand');
      if (y > 3 && y < 34) at.fill([-out - 1, y, side * 11], [3 - out, y, side * 12], null);
    }
  }
  for (let y = 16; y < 30; y++) {
    const out = 8 + Math.min(6, Math.floor((y - 15) * 0.8));
    at.fill([-out, y, -6], [0, y, 6], y % 3 === 0 ? 'sandstone' : 'plasterSand');
  }
  at.fill([-14, 24, -1], [-9, 29, 1], null);
  for (let z = -6; z <= 6; z++) at.set(-11, 18, z, 'friezeW');
}

function portal(at: Builder) {
  for (let x = -14; x < 0; x++) {
    const step = x < -7 ? 2 : x < -5 ? 1 : 0;
    for (let y = 0; y <= 12 + step; y++) {
      const half = AXIS_HALF + step - Math.max(0, Math.floor((y - 7 - step) / 2));
      if (half >= 0) at.fill([x, y, -half], [x, y, half], null);
    }
  }
}

function interior(at: Builder) {
  for (let x = 0; x < LENGTH; x++) {
    for (let y = 0; y <= CEILING; y++) {
      for (const side of [-1, 1]) {
        const half = innerHalf(x, y, side);
        at.fill([x, y, 0], [x, y, side * half], null);
        const pier = pierAt(x) !== null;
        const wall: BlockId = pier || y === 10 || y === 0 ? 'sandstone' : y < 10 ? (side < 0 ? 'ribbedStone' : 'plasterSand') : 'masonry';
        at.set(x, y, side * (half + 1), wall);
        if (pier && y < 10) at.set(x, y, side * (half + 2), wall);
      }
    }
  }
}

function lightWells(at: Builder) {
  for (const x of [4, 12, 20, 28]) {
    for (let k = 0; k < 20; k++) at.fill([x, 14 + k, -6 - k], [x + 1, 15 + k, -6 - k], null);
  }
}

function sunWindow(at: Builder) {
  for (let y = 0; y < CEILING; y++) {
    for (let z = -8; z <= 8; z++) {
      if (!inWindow(y, z)) continue;
      at.fill([LENGTH, y, z], [BACK, y, z], null);
      at.set(WINDOW.x, y, z, 'latticeGridZ');
    }
  }
  at.set(LENGTH - 1, WINDOW.y, 0, 'sunRingW');
  at.set(BACK + 1, WINDOW.y, 0, 'sunRingE');
}

function floors(at: Builder) {
  for (let x = COURT; x < LENGTH; x++) {
    const half = x < -20 ? 9 : x < 0 ? 6 : 9;
    for (let z = -half; z <= half; z++) {
      if (x < -20 && valueNoise(x + 40, z, 6) > 0.62 && Math.abs(z) > 2) continue;
      at.set(x, -1, z, 'floorSlab');
      const above = at.get(x, 0, z);
      if (x >= -20 && (above === 'sand' || above?.startsWith('sandLayer'))) at.set(x, 0, z, null);
    }
  }
  at.fill([DAIS.x0, 0, -DAIS.half], [DAIS.x1, 0, DAIS.half], 'sandstone');
  at.fill([DAIS.x0 + 1, 0, 1 - DAIS.half], [DAIS.x1, 0, DAIS.half - 1], 'floorSlab');
  at.fill([TABLE - 3, 0, -3], [TABLE + 3, 0, 3], 'floorStar');
  at.fill([DAIS.x0 - 1, 0, -DAIS.half], [DAIS.x0 - 1, 0, DAIS.half], 'stairSandE');
}

function furnish(at: Builder) {
  for (const x of [2, 8, 14]) at.set(x, 0, 0, 'carpetX');
  at.set(16, 1, 9, 'reliefSunN');
  for (const x of [2, 10, 18, 26]) at.fill([x, 0, -9], [x + 5, 0, -9], 'sandstone');
  for (const x of [5, 13, 21, 29]) at.set(x, 1, -9, 'lampGlobe');
  for (const x of [11, 16, 22]) at.set(x, 0, 8, 'lampGlobe');
  for (let x = 0; x < LENGTH; x++) {
    for (const side of [-1, 1]) {
      if (pierAt(x) === null) at.set(x, 9, side * 9, side < 0 ? 'friezeS' : 'friezeN');
    }
  }
  at.set(11, 12, 0, 'lampRing');
  at.fill([11, 13, 0], [11, CEILING, 0], 'chain');
  for (const z of [-5, 5]) {
    at.fill([DAIS.x0 + 1, 1, z], [DAIS.x0 + 1, 2, z], 'sandstone');
    at.set(DAIS.x0 + 1, 3, z, 'brazier');
  }
  for (const x of [-25, -34]) {
    for (const z of [-7, 7]) {
      at.fill([x, 0, z], [x + 1, 0, z + 1], 'sandstone');
      at.fill([x, 1, z], [x, 3, z], 'sandstone');
      at.set(x, 4, z, 'brazier');
    }
  }
  at.set(TABLE, 1, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 1, z: 0, rotationY: -Math.PI / 2, projectIndex: 0 });
}

function drifts(at: Builder) {
  const rest = (x: number, y: number, z: number, depth: number) => {
    const block = layer(depth);
    if (block && !at.get(x, y, z) && at.get(x, y - 1, z)) at.set(x, y, z, block);
  };
  for (let x = -20; x < LENGTH; x++) {
    for (let z = -9; z <= 9; z++) {
      const onDais = x >= DAIS.x0 && Math.abs(z) <= DAIS.half;
      const entrance = Math.max(0, 1 - (x + 20) / 26);
      const corner = Math.max(0, Math.abs(z) - 4) / 5;
      const depth = 7 * valueNoise(x + 9, z + 50, 5) * (corner * 0.9 + entrance * 0.5) - 1.2;
      if (Math.abs(z) > 2 || x < 1) rest(x, onDais ? 1 : 0, z, depth);
    }
  }
  for (let x = -8; x <= BACK + 4; x++) {
    for (const side of [-1, 1]) {
      const wall = TIERS[0].half;
      for (let d = 1; d <= 9; d++) {
        const z = side * (wall + d);
        const pile = 8 * valueNoise(x + side * 90, d * 0.5, 9) * (1 - d / 10) ** 2;
        const full = Math.floor(pile);
        for (let y = 0; y <= full; y++) {
          const now = at.get(x, y, z);
          if (now && !now.startsWith('sandLayer')) continue;
          at.set(x, y, z, y < full ? 'sand' : layer((pile - full) * 8));
        }
      }
    }
  }
}

export const hall: Part = {
  name: 'hall',
  origin: HALL_ORIGIN,
  min: [-48, -4, -37],
  max: [62, TOP, 37],
  build(at) {
    shell(at);
    facade(at);
    portal(at);
    interior(at);
    lightWells(at);
    sunWindow(at);
    floors(at);
    furnish(at);
    drifts(at);
  },
};
