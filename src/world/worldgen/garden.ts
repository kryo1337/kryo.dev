import type { BlockId } from '../map/blocks';
import { SAND_LAYER_IDS } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';
import { palm, sandDrift, stairs } from './shapes';

const ORIGIN = [-90, 4, 0] as const;
const EAST = 32;
const GATE = { x0: -57, x1: -53, inner: 13, thick: 6, height: 16 };
const TABLE = -14;
const CROSS = { x0: -2, x1: 8 };
const BEDS = [
  { x0: -32, x1: -3 },
  { x0: 9, x1: 28 },
];
const LEVELS = [
  { z: 15, top: 0 },
  { z: 20, top: 2 },
  { z: 26, top: 4 },
];
const BASINS = [
  { x0: -30, x1: -4 },
  { x0: 10, x1: 27 },
];
const JOG = -33;
const WALL = { z: 34, height: 7 };
const PALMS: [x: number, z: number, height: number][] = [
  [-27, -29, 13],
  [-24, -23, 9],
  [-19, -30, 10],
  [-29, -17, 8],
  [13, -29, 12],
  [18, -23, 9],
  [23, -30, 14],
  [26, -21, 8],
  [-28, 23, 12],
  [-23, 29, 14],
  [-18, 23, 8],
  [12, 22, 10],
  [16, 30, 13],
  [21, 28, 9],
  [26, 23, 12],
  [-42, -27, 11],
  [-38, -31, 8],
  [-44, 25, 12],
  [-39, 29, 9],
];

const SIDES = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const dune = (x: number, z: number) => duneHeight(x + ORIGIN[0] + 0.5, z + 0.5) - ORIGIN[1];
const inCross = (x: number) => x >= CROSS.x0 && x <= CROSS.x1;

function surface(at: Builder, x: number, z: number) {
  for (let y = 14; y > -4; y--) if (at.get(x, y - 1, z)) return y;
  return 0;
}

export function heap(at: Builder, x: number, z: number, height: number) {
  const eighths = Math.round(height * 8);
  const full = eighths >> 3;
  for (let y = -3; y <= full; y++) {
    const here = at.get(x, y, z);
    if (here && !here.startsWith('sandLayer')) continue;
    if (y < full) at.set(x, y, z, 'sand');
    else if (eighths & 7) at.set(x, y, z, SAND_LAYER_IDS[(eighths & 7) - 1]);
  }
}

function paved(x: number, z: number) {
  const away = Math.abs(z);
  const worn = valueNoise(x + 40, z + 80, 5);
  if (x === EAST && away > 18) return false;
  if (x < -30 && away > 14) return away < 14 + 7 * worn && x > -48;
  if (x < -46) return away < 4 + 9 * worn + (x + 46) * 0.5;
  if (inCross(x) && away > 37) return worn > (away - 37) * 0.11 && x > CROSS.x0 + 1 && x < CROSS.x1 - 1;
  return away <= 14 || (inCross(x) && away <= 37) || (x > 28 && away <= 33);
}

function inGroove(x: number, z: number) {
  const away = Math.abs(z);
  if (z < 0 && x >= JOG && x < -30) return false;
  if (x === JOG) return away >= 5 && away <= 10;
  return x > -50 && away === (x > JOG ? 5 : 10);
}

function paving(at: Builder) {
  for (let x = -60; x <= EAST; x++) {
    for (let z = -46; z <= 46; z++) {
      if (!paved(x, z)) continue;
      const away = Math.abs(z);
      at.fill([x, -3, z], [x, -2, z], 'sandstone');
      at.set(x, -1, z, inGroove(x, z) ? 'slabSand' : away === 14 && x > -48 ? 'sandstone' : 'floorSlab');
      at.fill([x, 0, z], [x, 4, z], null);
    }
  }
}

function planters(at: Builder, side: number) {
  for (const { x0, x1 } of BEDS) {
    LEVELS.forEach(({ z, top }, level) => {
      const [west, east] = [x0 + level * 2, x1 - level * 2];
      const wall: BlockId = level ? 'ribbedStone' : 'plasterSand';
      at.fill([west, -2, side * z], [east, top, side * WALL.z], wall);
      at.fill([west, top, side * z], [east, top, side * WALL.z], 'sandstone');
      for (let x = west + 1; x < east; x++) {
        for (let away = z + 1; away < WALL.z; away++) at.set(x, top, side * away, hash2(x + 3, away * side) > 0.4 ? 'grassFull' : 'coarseDirt');
      }
    });
  }
}

function grow(at: Builder, side: number) {
  for (const { x0, x1 } of BEDS) {
    for (let x = x0; x <= x1; x++) {
      for (let away = LEVELS[0].z; away < WALL.z; away++) {
        const z = side * away;
        const y = surface(at, x, z);
        const soil = at.get(x, y - 1, z);
        if (soil !== 'grassFull' && soil !== 'coarseDirt') continue;
        const pick = hash2(x * 5 + 1, z * 3 + y);
        const thick = valueNoise(x + 60, z + 20, 4);
        if (thick > 0.6 && pick < 0.22) at.set(x, y, z, 'shrub');
        else if (pick > 0.99) at.set(x, y, z, 'agave');
        else if (pick > 0.55) at.plant('tufts', x, y, z);
        else if (pick > 0.48) at.plant('flowers', x, y, z);
      }
    }
  }
}

function oasis(at: Builder, cx: number, cz: number) {
  for (let x = cx - 3; x <= cx + 3; x++) {
    for (let z = cz - 3; z <= cz + 3; z++) {
      const away = Math.hypot(x - cx, z - cz);
      const pick = hash2(x * 5 + 1, z * 3);
      if (away > 2.2 + 1.4 * valueNoise(x, z, 3)) continue;
      at.fill([x, -2, z], [x, -1, z], 'grassFull');
      at.set(x, 0, z, null);
      if (away === 0) continue;
      if (pick < 0.09) at.set(x, 0, z, 'shrub');
      else if (pick > 0.98) at.set(x, 0, z, 'agave');
      else at.plant(pick > 0.85 ? 'flowers' : 'tufts', x, 0, z);
    }
  }
}

function lookout(at: Builder, side: number) {
  const base = LEVELS[2].top + 1;
  const [near, far] = [28, 32];
  const x = BEDS[0].x1;
  at.fill([x - 14, -1, side * (near - 1)], [x + 1, base - 1, side * (far + 1)], 'sandstone');
  at.fill([x - 13, base - 1, side * near], [x - 5, base - 1, side * far], 'floorSlab');
  at.fill([x - 3, 0, side * near], [x + 1, base, side * far], null);
  stairs(at, [x + 1, 0, Math.min(side * near, side * far)], 'W', far - near + 1, base, 'sandstone');
}

function wall(at: Builder, side: number) {
  for (let x = -50; x <= EAST; x++) {
    if (inCross(x)) continue;
    const ruin = Math.max(0, -26 - x);
    const pier = (x + 56) % 7 < 2;
    const bite = ruin ? 9 * valueNoise(x + side * 30, 5, 5) - 2 : 0;
    const height = Math.round(WALL.height - ruin * 0.14 - Math.max(0, bite)) + (pier ? 1 : 0);
    if (height < 0) continue;
    at.fill([x, -2, side * (pier ? WALL.z - 1 : WALL.z)], [x, height, side * (WALL.z + 2)], pier ? 'sandstone' : 'masonry');
    if (height === WALL.height) at.fill([x, height, side * WALL.z], [x, height, side * (WALL.z + 2)], 'sandstone');
  }
}

function crossGate(at: Builder, side: number) {
  const [front, back] = [WALL.z - 1, WALL.z + 6];
  for (const [inner, out] of [
    [CROSS.x0 - 1, -1],
    [CROSS.x1 + 1, 1],
  ]) {
    for (let y = -2; y <= 13; y++) {
      const inset = Math.max(0, y >> 2);
      const reach = inner + out * (5 - inset);
      const wedge = y >= 0 && y % 4 > 1;
      at.fill([inner, y, side * (front + inset)], [reach, y, side * (back - inset)], y === 10 || y === 11 ? 'glyphStone' : 'sandstone');
      if (!wedge) continue;
      const anchor = y % 4 === 2;
      at.fill([reach, y, side * (front + inset)], [reach, y, side * (back - inset)], anchor ? (out > 0 ? 'steepW' : 'steepE') : null);
      at.fill([inner, y, side * (front + inset)], [reach - out, y, side * (front + inset)], anchor ? (side > 0 ? 'steepS' : 'steepN') : null);
      at.fill([inner, y, side * (back - inset)], [reach - out, y, side * (back - inset)], anchor ? (side > 0 ? 'steepN' : 'steepS') : null);
    }
  }
}

function basins(at: Builder) {
  for (const { x0, x1 } of BASINS) {
    for (const side of [-1, 1]) {
      at.fill([x0 - 1, -2, side * 7], [x1 + 1, -1, side * 12], 'sandstone');
      at.fill([x0, -1, side * 8], [x1, -1, side * 11], 'water');
    }
  }
}

function podium(at: Builder) {
  at.fill([TABLE - 3, 0, -3], [TABLE + 3, 0, 3], 'floorSlab');
  at.fill([TABLE - 1, 0, -1], [TABLE + 1, 0, 1], 'floorStar');
  at.fill([TABLE - 4, 0, -3], [TABLE - 4, 0, 3], 'stairSandE');
  at.fill([TABLE + 4, 0, -3], [TABLE + 4, 0, 3], 'stairSandW');
  at.fill([TABLE - 3, 0, -4], [TABLE + 3, 0, -4], 'stairSandS');
  at.fill([TABLE - 3, 0, 4], [TABLE + 3, 0, 4], 'stairSandN');
  for (const x of [-4, 4]) for (const z of [-4, 4]) at.set(TABLE + x, 0, z, 'slabSand');
  at.set(TABLE, 1, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 1, z: 0, rotationY: -Math.PI / 2, projectIndex: 0 });
}

function gate(at: Builder, side: number) {
  const { x0, x1, inner, thick, height } = GATE;
  for (let y = -3; y < height; y++) {
    const lean = Math.max(0, y >> 1);
    const near = inner - lean;
    const far = inner + thick - lean;
    at.fill([x0, y, side * near], [x1, y, side * (far - 1)], y > height - 5 && y < height - 1 ? 'glyphStone' : 'sandstone');
    if (y < 0 || y % 2) continue;
    at.fill([x0, y, side * (near - 1)], [x1, y, side * (near - 1)], side > 0 ? 'steepTopS' : 'steepTopN');
    at.fill([x0, y, side * far], [x1, y, side * far], side > 0 ? 'steepN' : 'steepS');
  }
  at.fill([x1, 3, side * inner], [x1, 8, side * inner], 'lampGlow');
}

function furnish(at: Builder, side: number) {
  for (const x of [-33, -3, 9, 29]) {
    at.set(x, 0, side * 14, 'pedestal');
    at.set(x, 1, side * 14, 'urn');
  }
  for (const x of [-24, 17]) at.fill([x, 0, side * 14], [x + 3, 0, side * 14], 'slabSand');
  for (const x of [-24, -17, -10, 11, 18, 25]) at.set(x, 1, side * 15, 'lampGlobe');
  at.set(TABLE + 3, 1, side * 3, 'brazier');
  at.fill([-15, 5, side * 32], [-10, 5, side * 32], 'slabSand');
  at.set(-16, 5, side * 28, 'brazier');
  at.set(-8, 5, side * 32, 'urn');
  at.fill([EAST, 0, 0], [EAST, 0, side * 4], 'slabSand');
  at.fill([EAST, 0, side * 7], [EAST, 0, side * 18], 'slabSand');
  at.fill([30, 0, side * 17], [31, 1, side * 18], 'sandstone');
  at.set(30, 2, side * 17, 'brazier');
  at.set(-51, -1, side * 14, 'sand');
  at.set(-51, 0, side * 14, 'brazier');
  for (const x of [CROSS.x0, CROSS.x1]) at.set(x, 0, side * 26, 'brazier');
  for (const x of [0, 6]) {
    at.fill([x, -2, side * 43], [x, 2, side * 43], 'sandstone');
    at.set(x, 3, side * 43, 'lampGlobe');
  }
}

function sandDepth(x: number, z: number) {
  const away = Math.abs(z);
  const west = clamp((-34 - x) / 14);
  const edge = away > 14 && inCross(x) ? clamp((Math.abs(x - 3) - 2) / 3) * 1.6 - 0.6 : clamp((away - 5) / 9);
  const streak = valueNoise(x * 0.35 + 30, z + 12, 5);
  return Math.min(7, Math.max(9 * streak - 5.6 + 2.2 * edge + 3 * west, west * dune(x, z) * 8));
}

function drifts(at: Builder) {
  for (let x = -60; x <= EAST; x++) {
    for (let z = -46; z <= 46; z++) {
      const away = Math.abs(z);
      const beyond = away - WALL.z - 3;
      const banked = 7 * clamp((x + 54) / 26) * valueNoise(x + z * 0.2, z < 0 ? 40 : 9, 9);
      if (beyond >= 0 && !inCross(x)) heap(at, x, z, dune(x, z) + banked * (1 - beyond / 10) ** 1.6);
      if (x > -46 && x < -31 && away > 14 && away < WALL.z) {
        if (at.get(x, -1, z) !== 'grassFull') heap(at, x, z, dune(x, z) + 3.2 * clamp((x + 46) / 13) * valueNoise(x * 0.5, z + 11, 5));
      }
      if (away > 40 || !paved(x, z) || (away < (x < -30 ? 7 : 2) && x > -45) || at.get(x, -1, z) === 'water') continue;
      if (at.get(x, -1, z) === 'slabSand') {
        if (!SIDES.some(([dx, dz]) => sandDepth(x + dx, z + dz) >= 1)) continue;
        at.set(x, -1, z, 'sand');
      }
      sandDrift(at, x, 0, z, sandDepth(x, z));
    }
  }
}

export const garden: Part = {
  name: 'garden',
  origin: ORIGIN,
  min: [-60, -5, -46],
  max: [EAST, 28, 46],
  build(at) {
    paving(at);
    basins(at);
    podium(at);
    for (const side of [-1, 1]) {
      planters(at, side);
      wall(at, side);
      crossGate(at, side);
      lookout(at, side);
      gate(at, side);
    }
    for (const [x, z] of PALMS) if (x < BEDS[0].x0) oasis(at, x, z);
    for (const [x, z, height] of PALMS) palm(at, x, surface(at, x, z), z, height);
    for (const side of [-1, 1]) {
      grow(at, side);
      furnish(at, side);
    }
    drifts(at);
  },
};
