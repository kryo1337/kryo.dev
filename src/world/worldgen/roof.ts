import type { BlockId } from '../map/blocks';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';
import { palm, sandDrift, stairs } from './shapes';

const SIDES = [-1, 1] as const;
const INNER = { x: 66, z: 58 };
const RIM = 10;
const TABLE = 24;
const CHANNEL = 14;
const PASSAGE = -38;
const COURT = { x0: -58, x1: -18, z0: 12, z1: 47 };

const BAYS_X = [-45, -27, -9, 9, 27, 45];
const BAYS_Z = [-54, -36, -18, 18, 36, 54];

type Span = readonly [number, number];

function paving(at: Builder) {
  at.fill([-INNER.x, 0, -INNER.z], [INNER.x, RIM, INNER.z], null);
  for (let x = -INNER.x; x <= INNER.x; x++) {
    for (let z = -INNER.z; z <= INNER.z; z++) {
      if (x >= -4 && x <= 5 && Math.abs(z) <= 3) continue;
      const line = Math.abs(z) === 10 || (Math.abs(z) > 10 && Math.abs(z) % 12 === 9) || (x + 72) % 12 === 7;
      at.set(x, -1, z, line ? 'plasterSand' : 'floorSlab');
    }
  }
}

function lawn(at: Builder, [x0, x1]: Span, y: number, [za, zb]: Span, bushes = 0.012, hedge = 9) {
  const [z0, z1] = [Math.min(za, zb), Math.max(za, zb)];
  const wide = Math.min(x1 - x0, z1 - z0) > 6;
  const care = hedge < 1 ? 0.25 : 0.1;
  for (let x = x0; x <= x1; x++) {
    const trail = (z0 + z1) / 2 + 5 * (valueNoise(x + 60, z0 + 90, 8) - 0.5);
    for (let z = z0; z <= z1; z++) {
      const lush = valueNoise(x + 30, z + 80, 9) + (wide && Math.abs(z - trail) < 1 ? -1 : care);
      at.set(x, y - 1, z, lush > 0.42 ? 'grassFull' : lush > 0.24 ? 'coarseDirt' : 'sand');
      if (at.get(x, y, z)) continue;
      const pick = hash2(x * 3, z * 5);
      if (lush > hedge) at.set(x, y, z, valueNoise(x + 9, z + 5, 4) > 0.7 ? 'leavesDry' : 'leaves');
      else if (lush > 0.5 && hash2(x * 11, z * 3) < bushes) at.set(x, y, z, hash2(x, z * 9) > 0.97 ? 'agave' : 'shrub');
      else if (pick < (lush > 0.45 ? lush * 0.8 : 0.16) && lush > -0.5) at.plant('tufts', x, y, z);
      else if (lush > 0.6 && pick > 0.95) at.plant('flowers', x, y, z);
    }
  }
}

function water(at: Builder, [x0, x1]: Span, y: number, [z0, z1]: Span) {
  at.fill([x0, y - 1, z0], [x1, y - 1, z1], 'floorDark');
  at.fill([x0, y, z0], [x1, y, z1], 'water');
}

function ziggurat(at: Builder, base: number, [x0, x1]: Span, [za, zb]: Span, tiers: readonly number[], ledge: number) {
  const z0 = Math.min(za, zb);
  const z1 = Math.max(za, zb);
  let y = base;
  let start = 0;
  for (const height of tiers) {
    for (let k = 0; k < height; k++) {
      const n = start + (k >> 1);
      at.fill([x0 + n, y + k, z0 + n], [x1 - n, y + k, z1 - n], k === height - 1 ? 'plasterSand' : 'sandstone');
      if (k !== height - 2 || z1 - z0 < 2 * n + 8) continue;
      for (const [out, id] of [[1, 'rockDark'], [0, null]] as const) {
        const m = n + out;
        for (const x of [x0 + m, x1 - m]) at.fill([x, y + k, z0 + n + 3], [x, y + k, z1 - n - 3], id);
        for (const z of [z0 + m, z1 - m]) at.fill([x0 + n + 3, y + k, z], [x1 - n - 3, y + k, z], id);
      }
    }
    y += height;
    start += ((height - 1) >> 1) + ledge;
    const n = start - ledge + 1;
    at.fill([x0 + n, y - 1, z0 + n], [x1 - n, y - 1, z1 - n], 'grassFull');
    if (height !== tiers.at(-1)) at.fill([x0 + start, y - 1, z0 + start], [x1 - start, y - 1, z1 - start], 'sandstone');
  }
}

function overgrow(at: Builder, [x0, x1]: Span, [y0, y1]: Span, [z0, z1]: Span) {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
        if (at.get(x, y - 1, z) !== 'grassFull' || at.get(x, y, z)) continue;
        const pick = hash2(x * 3 + y, z * 7);
        if (pick > 0.985) at.set(x, y, z, 'shrub');
        else if (pick < 0.5) at.plant('tufts', x, y, z);
      }
    }
  }
}

function rimWall(at: Builder) {
  for (let y = 0; y < RIM - 1; y++) {
    const out = 2 - Math.floor(y / 3);
    const id: BlockId = y % 3 === 2 ? 'plasterSand' : 'ribbedStone';
    for (const side of SIDES) {
      at.fill([side * (INNER.x - out), y, -INNER.z], [side * INNER.x, y, INNER.z], id);
      at.fill([-INNER.x, y, side * (INNER.z - out)], [INNER.x, y, side * INNER.z], id);
    }
  }
  at.fill([-INNER.x, 0, -1], [-INNER.x + 2, RIM, 1], null);
  for (const side of SIDES) {
    for (let x = -54; x <= 54; x += 12) {
      at.fill([x, 1, side * (INNER.z - 2)], [x + 1, 7, side * INNER.z], null);
      at.fill([x, 1, side * (INNER.z + 1)], [x + 1, 7, side * (INNER.z + 1)], 'rockDark');
      if ((x + 54) % 24 === 0) at.set(x, 1, side * INNER.z, 'lampGlobe');
    }
  }
}

function rimWalk(at: Builder) {
  const top = RIM - 1;
  for (const side of SIDES) {
    at.fill([-78, top, side * 64], [78, top, side * 70], 'floorSlab');
    at.fill([side * 72, top, -70], [side * 78, top, 70], 'floorSlab');
    at.fill([-79, top, side * 71], [79, RIM, side * 71], 'sandstone');
    at.fill([side * 79, top, -71], [side * 79, RIM, 71], 'sandstone');
    for (const c of BAYS_X) {
      at.fill([c - 2, top, side * 59], [c + 2, top, side * 70], 'plasterSand');
      at.fill([c - 3, top, side * 71], [c + 3, top, side * 71], 'plasterSand');
      at.fill([c - 3, RIM, side * 71], [c + 3, RIM, side * 71], null);
      at.fill([c - 3, RIM, side * 72], [c + 3, RIM, side * 72], 'plasterSand');
      at.fill([c - 2, RIM, side * 72], [c + 2, RIM, side * 72], side > 0 ? 'slopeN' : 'slopeS');
    }
    for (const c of BAYS_Z) {
      at.fill([side * 67, top, c - 2], [side * 78, top, c + 2], 'plasterSand');
      at.fill([side * 79, top, c - 3], [side * 79, top, c + 3], 'plasterSand');
      at.fill([side * 79, RIM, c - 3], [side * 79, RIM, c + 3], null);
      at.fill([side * 80, RIM, c - 3], [side * 80, RIM, c + 3], 'plasterSand');
      at.fill([side * 80, RIM, c - 2], [side * 80, RIM, c + 2], side > 0 ? 'slopeW' : 'slopeE');
    }
    at.fill([-3, top, side * 65], [3, top, side * 69], 'floorStar');
    for (const end of SIDES) {
      at.fill([end * 71, top, side * 63], [end * 75, top, side * 67], 'floorStar');
      for (let k = 0; k < 4; k++) {
        at.fill([end * 79, RIM + k, side * 71], [end * (75 + k), RIM + k, side * (67 + k)], k % 2 ? 'plasterSand' : 'sandstone');
      }
      at.set(end * 76, RIM + 1, side * 68, 'brazier');
    }
  }
  at.fill([79, RIM, -6], [79, RIM, 6], 'slopeW');
  at.fill([79, RIM, -1], [79, RIM, 1], 'plasterSand');
  at.fill([-79, -2, -1], [-67, RIM, 1], null);
  at.fill([-70, -1, -1], [-66, -1, 1], 'floorSlab');
  at.fill([-71, -1, -1], [-71, 0, 1], 'sandstone');
  at.fill([-69, top, -1], [-67, top, 1], 'slabSandTop');
  for (const side of SIDES) at.fill([-79, RIM, side * 2], [-71, RIM, side * 2], 'sandstone');
}

function planter(at: Builder, [xa, xb]: Span, [za, zb]: Span) {
  const [x0, x1, z0, z1] = [Math.min(xa, xb), Math.max(xa, xb), Math.min(za, zb), Math.max(za, zb)];
  at.fill([x0, RIM, z0], [x1, RIM, z1], 'plasterSand');
  lawn(at, [x0 + 1, x1 - 1], RIM + 1, [z0 + 1, z1 - 1], 0.03, 0.82);
}

function rimBeds(at: Builder) {
  for (const side of SIDES) {
    at.fill([-72, RIM - 1, side * 59], [72, RIM - 1, side * 63], 'sandstone');
    at.fill([side * 67, RIM - 1, -63], [side * 71, RIM - 1, 63], 'sandstone');
    for (let x = -60; x <= 48; x += 18) planter(at, [x - 1, x + 12], [side * 59, side * 63]);
    for (const end of SIDES) {
      planter(at, [side * 67, side * 71], [end * 38, end * 56]);
      if (side < 0) planter(at, [-71, -67], [end * 5, end * 17]);
    }
  }
}

function rimStairs(at: Builder) {
  for (const side of SIDES) {
    const run = side * 20;
    at.fill([-66, 0, run], [-62, RIM, run + side * 9], null);
    stairs(at, [-66, 0, run], side > 0 ? 'S' : 'N', 5, RIM, 'sandstone');
    at.fill([-66, 0, side * 30], [-62, RIM - 1, side * 35], 'sandstone');
    at.fill([-66, RIM - 1, side * 30], [-62, RIM - 1, side * 35], 'floorSlab');
    at.fill([-72, RIM - 1, side * 30], [-67, RIM - 1, side * 35], 'floorSlab');
  }
  stairs(at, [57, 0, -4], 'E', 9, RIM, 'sandstone');
  at.fill([67, RIM - 1, -9], [78, RIM - 1, 9], 'floorSlab');
  at.fill([71, RIM - 1, -3], [77, RIM - 1, 3], 'floorStar');
  for (const side of SIDES) {
    for (let x = 56; x <= 66; x++) at.fill([x, 0, side * 5], [x, x - 56, side * 6], 'plasterSand');
    at.fill([67, RIM, side * 5], [68, RIM, side * 6], 'plasterSand');
    at.set(68, RIM + 1, side * 5, 'brazier');
  }
}

function gatehouse(at: Builder) {
  for (let y = 0; y <= 10; y++) {
    const n = (y >> 1) + (y >= 7 ? 2 : 0);
    const id: BlockId = y === 6 || y === 10 ? 'plasterSand' : 'masonry';
    at.fill([-17 + n, y, n - 10], [y >= 7 ? -2 : 1, y, 10 - n], id);
  }
  for (let x = -4; x <= 1; x++) {
    const frame = Math.max(0, x + 2);
    for (let y = 0; y <= 4 + Math.min(1, frame); y++) at.fill([x, y, -3 - frame], [x, y, 3 + frame], null);
  }
  at.fill([-17, 1, 0], [-5, 5, 0], null);
  at.fill([-3, 8, -2], [-2, 8, 2], null);
  at.fill([-4, 8, -2], [-4, 8, 2], 'rockDark');
  for (let z = -6; z <= 6; z++) at.set(2, 6, z, 'friezeE');
  for (const side of SIDES) {
    at.fill([2, 0, side * 4], [6, 0, side * 5], 'sandstone');
    at.fill([7, 0, side * 4], [8, 1, side * 5], 'plasterSand');
    at.set(7, 2, side * 5, 'brazier');
  }
}

function axis(at: Builder) {
  water(at, [-60, -19], -1, [-1, 1]);
  for (const side of SIDES) {
    at.fill([-61, -1, side * 2], [-18, -1, side * 2], 'plasterSand');
    for (const x of [-56, -45, -31, -20]) {
      at.fill([x - 1, -1, side * 6 - 1], [x + 1, -1, side * 6 + 1], 'grassFull');
      palm(at, x, 0, side * 6, 6 + Math.round(hash2(x, side) * 2));
      at.plant('tufts', x + 1, 0, side * 6);
      at.plant('tufts', x - 1, 0, side * 7);
    }
  }
  at.fill([18, 0, -5], [28, 0, 5], 'floorSlab');
  at.fill([TABLE - 3, 0, -3], [TABLE + 3, 0, 3], 'floorStar');
  at.fill([17, 0, -5], [17, 0, 5], 'stairSandE');
  at.fill([29, 0, -5], [29, 0, 5], 'stairSandW');
  at.fill([18, 0, -6], [28, 0, -6], 'stairSandS');
  at.fill([18, 0, 6], [28, 0, 6], 'stairSandN');
  at.set(TABLE, 1, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 1, z: 0, rotationY: -Math.PI / 2, projectIndex: 3 });
  water(at, [31, 50], -1, [-5, 5]);
  for (const z of [-6, 6]) at.fill([30, -1, z], [51, -1, z], 'plasterSand');
  for (const x of [30, 51]) at.fill([x, -1, -6], [x, -1, 6], 'plasterSand');
  at.fill([50, -1, -2], [50, -1, 2], 'slabSand');
}

function pylons(at: Builder) {
  for (const side of SIDES) {
    for (const [z0, z1, top, x0] of [[16, 24, 18, 50], [27, 35, 14, 53]] as const) {
      for (let y = 0; y < top; y++) {
        const n = y >> 1;
        const id: BlockId = y % 6 === 5 ? 'plasterSand' : 'masonry';
        at.fill([x0 + 1 + n, y, side * z0], [70, y, side * z1], id);
        if (y % 2 === 0 && top > 14) at.fill([x0 + n, y, side * z0], [x0 + n, y, side * z1], 'steepE');
      }
      const shelf = x0 + 2 + (top >> 1);
      at.fill([shelf, top - 2, side * (z0 + 1)], [69, top - 2, side * (z1 - 1)], 'grassFull');
      at.fill([shelf, top - 1, side * (z0 + 1)], [69, top - 1, side * (z1 - 1)], null);
      at.fill([shelf + 2, top - 1, side * (z0 + 3)], [67, top - 1, side * (z1 - 3)], 'sandstone');
      for (let z = z0 + 2; z < z1; z += 4) at.fill([70, 11, side * z], [70, top - 4, side * z], 'rockDark');
      const lid = Math.min(15, top - 1);
      at.fill([x0 + 5, 10, side * (z0 + 4)], [x0 + 12, lid, side * (z0 + 4)], null);
      at.fill([x0 + 9, 10, side * (z0 + 4)], [x0 + 12, lid, side * (z0 + 4)], 'rockDark');
    }
    at.fill([58, 0, side * 25], [70, 11, side * 26], 'rockDark');
    at.fill([57, 0, side * 7], [66, 1, side * 15], 'sandstone');
    at.fill([57, 1, side * 7], [57, 1, side * 15], 'plasterSand');
    lawn(at, [59, 65], 2, [side * 8, side * 14], 0.08);
  }
}

function eastGarden(at: Builder) {
  for (const side of SIDES) {
    water(at, [CHANNEL - 1, CHANNEL + 1], -1, side > 0 ? [6, 54] : [-54, -6]);
    at.fill([CHANNEL - 1, -1, side * 6], [CHANNEL + 1, -1, side * 6], 'slabSand');
    for (const x of [CHANNEL - 2, CHANNEL + 2]) at.fill([x, -1, side * 6], [x, -1, side * 55], 'plasterSand');
    for (const z of [22, 40]) at.fill([CHANNEL - 1, -1, side * z], [CHANNEL + 1, -1, side * (z + 3)], 'floorSlab');
    ziggurat(at, 0, [20, 47], [side * 21, side * 45], [6, 5, 3], 3);
    for (let i = 0; i < 6; i++) at.fill([18 + i, i, side * 33 - 1], [18 + i, 5, side * 33 + 1], null);
    stairs(at, [18, 0, side * 33 - 1], 'E', 3, 6, 'sandstone');
    for (const z of [30, 36]) at.set(18, 0, side * z, 'brazier');
    overgrow(at, [20, 47], [6, 14], [side * 21, side * 45]);
    lawn(at, [19, 48], 0, [side * 12, side * 18]);
    lawn(at, [-14, 9], 0, [side * 14, side * 21]);
    lawn(at, [-14, 9], 0, [side * 26, side * 44]);
    blades(at, side);
    at.fill([18, 0, side * 48], [62, 0, side * 56], 'sandstone');
    lawn(at, [19, 61], 1, [side * 49, side * 55]);
    lawn(at, [51, 61], 0, [side * 38, side * 45]);
    palm(at, 21, 1, side * 52, 7);
    for (const end of SIDES) palm(at, end * 68, RIM + 1, side * 46, end > 0 ? 6 : 5);
    palm(at, -8, 0, side * 38, 8);
  }
}

function blades(at: Builder, side: number) {
  at.fill([-7, -1, side * 30], [2, -1, side * 40], 'plasterSand');
  at.fill([-6, -1, side * 31], [1, -1, side * 39], 'floorSlab');
  at.fill([-7, 0, side * 30], [2, 0, side * 40], null);
  for (const [z, top] of [[32, 7], [35, 14], [38, 10]] as const) {
    for (let y = 0; y <= top; y++) at.fill([Math.floor((y * 7) / top) - 6, y, side * z], [1, y, side * z], y ? 'sandstone' : 'plasterSand');
  }
}

function portico(at: Builder, side: number) {
  for (let x = -60; x <= 0; x += 12) {
    at.fill([x - 1, 0, side * 50], [x + 2, 0, side * 52], 'plasterSand');
    at.fill([x, 1, side * 50], [x + 1, 6, side * 51], 'sandstone');
    at.fill([x - 1, 6, side * 50], [x + 2, 6, side * 51], 'plasterSand');
    at.fill([x, 7, side * 52], [x + 1, 8, side * 57], 'sandstone');
    if (x < 0) at.fill([x + 6, 8, side * 52], [x + 7, 8, side * 57], 'plasterSand');
    if (x < 0 && x > -48) {
      at.fill([x + 3, 0, side * 50], [x + 10, 0, side * 51], 'sandstone');
      lawn(at, [x + 4, x + 9], 1, [side * 50, side * 51], 0, 0.3);
    }
  }
  at.fill([-61, 7, side * 50], [3, 8, side * 51], 'sandstone');
  at.fill([-61, 9, side * 49], [3, 9, side * 51], 'plasterSand');
}

function springs(at: Builder) {
  for (const side of SIDES) {
    for (let y = 0; y < RIM; y++) {
      const n = Math.floor(y / 4);
      at.fill([CHANNEL - 7 + n, y, side * 56], [CHANNEL + 7 - n, y, side * INNER.z], 'plasterSand');
      if (y < 9) at.fill([CHANNEL - 5, y, side * 55], [CHANNEL + 5, y, side * 55], y < 2 ? 'sandstone' : 'plasterSand');
    }
    at.fill([CHANNEL - 1, 0, side * 55], [CHANNEL + 1, 1, side * 55], 'rockDark');
    at.set(CHANNEL, 2, side * 54, side < 0 ? 'trianglesS' : 'trianglesN');
    for (const x of [CHANNEL - 5, CHANNEL + 5]) at.set(x, 0, side * 53, 'urn');
    for (const x of [33, 42]) at.fill([x, 0, side * 9], [x + 5, 0, side * 9], 'slabSand');
    at.fill([55, 0, side * 5], [56, 1, side * 6], 'plasterSand');
    at.set(55, 2, side * 5, 'brazier');
  }
}

function sunkenCourt(at: Builder, side: number) {
  const { x0, x1, z0, z1 } = COURT;
  at.fill([x0, -2, side * z0], [x1, -1, side * z1], null);
  at.fill([x0, -3, side * z0], [x1, -3, side * z1], 'floorSlab');
  at.fill([x0 - 1, -1, side * (z0 - 1)], [x1 + 1, -1, side * (z0 - 1)], 'plasterSand');
  at.fill([x0 - 1, -1, side * (z1 + 1)], [x1 + 1, -1, side * (z1 + 1)], 'plasterSand');
  for (const x of [x0 - 1, x1 + 1]) at.fill([x, -1, side * z0], [x, -1, side * z1], 'plasterSand');
  for (const x of [x0, x1 - 2]) {
    at.fill([x, -2, side * z0], [x + 2, -2, side * z1], 'sandstone');
    lawn(at, [x, x + 2], -1, [side * z0, side * z1], 0.06);
  }
  ziggurat(at, -2, [-48, -28], [side * 19, side * 37], [5, 4, 3], 2);
  at.fill([PASSAGE - 1, -2, side * 18], [PASSAGE + 1, 10, side * 38], null);
  overgrow(at, [-48, -28], [3, 10], [side * 19, side * 37]);
  for (const z of [24, 32]) at.set(PASSAGE - 1, -2, side * z, 'lampGlobe');
  for (const [a, b] of [[-54, -50], [-26, -22]] as const) {
    for (let z = z0 + 1; z < z1 - 4; z += 8) lawn(at, [a, b], -2, [side * z, side * (z + 5)]);
  }
  at.fill([-48, -3, side * 41], [-28, -3, side * 41], 'plasterSand');
  at.fill([-47, -3, side * 42], [-29, -3, side * 46], 'water');
  for (let k = 0; k < 2; k++) {
    at.fill([PASSAGE - 3, -1 - k, side * (z0 + k)], [PASSAGE + 3, -1 - k, side * (z0 + k)], side > 0 ? 'stairSandN' : 'stairSandS');
  }
  at.fill([PASSAGE - 3, -2, side * z0], [PASSAGE + 3, -2, side * z0], 'sandstone');
}

function drifts(at: Builder) {
  for (const sx of SIDES) {
    for (const sz of SIDES) {
      for (let a = 0; a < 14; a++) {
        for (let b = 0; b < 10; b++) {
          const x = sx * (63 - a);
          const z = sz * (55 - b);
          const pile = 3.2 * (1 - a / 14) * (1 - b / 10) * (0.6 + valueNoise(x + 90, z + 90, 5)) - 0.35;
          for (let y = 0; y < pile; y++) sandDrift(at, x, y, z, y + 1 <= pile ? 8 : (pile - y) * 8);
        }
      }
    }
  }
}

export const roof: Part = {
  name: 'roof',
  origin: [28, 68, 0],
  min: [-80, -3, -72],
  max: [80, 19, 72],
  build(at) {
    paving(at);
    rimBeds(at);
    rimWall(at);
    rimWalk(at);
    rimStairs(at);
    pylons(at);
    gatehouse(at);
    axis(at);
    eastGarden(at);
    springs(at);
    for (const side of SIDES) {
      sunkenCourt(at, side);
      portico(at, side);
    }
    drifts(at);
  },
};
