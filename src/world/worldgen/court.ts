import type { BlockId } from '../map/blocks';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';
import { palm, plantBed, sandDrift, stairs } from './shapes';

const AXIS_Y = 8;
const RING = { from: 10.5, to: 17.5, depth: [1, 1, 2, 2, 3, 3, 3] };
const RING_BLOCKS: BlockId[] = ['glyphStone', 'sandstone', 'plasterSand'];
const LINTEL = 24;
const EDGE = 30;
const SAND = -8;
const POOLS = [
  [7, 14],
  [24, 28],
] as const;
const POOL_HALF = 4;
const ISLAND = { x0: 15, x1: 23 };
const TABLE = 21;
const FANG = { from: 26, bend: 8, top: 23 };
const BED = { x0: 11, x1: 21 };
const PASS = { x0: 22, x1: 25 };
const SIDES = [
  { side: -1, wall: 'N', axis: 'S' },
  { side: 1, wall: 'S', axis: 'N' },
] as const;

function rings(at: Builder) {
  for (let z = -17; z <= 17; z++) {
    for (let y = 0; y < LINTEL; y++) {
      const a = Math.abs(z);
      const r = Math.hypot(z, y - AXIS_Y);
      if (r < RING.from || r > RING.to || (a <= 1 && y > AXIS_Y)) continue;
      const step = Math.floor(y > AXIS_Y ? Math.min(r - RING.from, a - 1.5) : r - RING.from);
      const depth = RING.depth[step];
      at.fill([1, y, z], [depth, y, z], RING_BLOCKS[depth - 1]);
    }
  }
}

function lintel(at: Builder) {
  at.fill([1, LINTEL, -18], [3, LINTEL + 2, 18], 'sandstone');
  at.fill([4, LINTEL + 1, -18], [4, LINTEL + 1, 18], 'stairSandWI');
  at.fill([4, LINTEL + 2, -18], [4, LINTEL + 2, 18], 'plasterSand');
  for (let z = -17; z <= 17; z++) {
    const hang = Math.floor(9 * valueNoise(z + 40, 7, 4) * Math.min(1, Math.max(0, Math.abs(z) - 5) / 6));
    for (let k = 1; k <= hang; k++) if (!at.get(4, LINTEL + 1 - k, z)) at.set(4, LINTEL + 1 - k, z, 'ivyE');
  }
}

function portals(at: Builder) {
  for (const { side } of SIDES) {
    at.fill([1, 0, side * 10], [4, 6, side * 16], 'sandstone');
    at.fill([1, 7, side * 10], [5, 7, side * 16], 'glyphStone');
    at.fill([1, 8, side * 11], [4, 8, side * 15], 'slabSand');
    at.fill([1, 0, side * 12], [3, 4, side * 14], null);
    at.fill([4, 0, side * 11], [4, 5, side * 15], null);
    at.set(5, 0, side * 10, 'brazier');
    at.set(9, 0, side * 17, 'pedestal');
    at.set(9, 1, side * 17, 'brazier');
  }
}

function sideRibs(at: Builder) {
  for (const { side, wall } of SIDES) {
    for (const x of [6, 11]) {
      for (let y = 0; y <= 22; y++) {
        const a = 16 + Math.floor(y / 4);
        at.fill([x, y, side * a], [x + 1, y, side * (a + 2)], 'plasterSand');
        if (y && y % 4 === 0) for (const dx of [0, 1]) at.set(x + dx, y, side * (a - 1), `steep${wall}`);
      }
    }
  }
}

function pools(at: Builder) {
  for (const [x0, x1] of POOLS) {
    at.fill([x0 - 1, -1, -POOL_HALF - 1], [x1 + 1, -1, POOL_HALF + 1], 'sandstone');
    at.fill([x0 - 1, 0, -POOL_HALF - 1], [x1 + 1, 0, POOL_HALF + 1], 'slabSand');
    at.fill([x0, -2, -POOL_HALF], [x1, -2, POOL_HALF], 'verdigris');
    at.fill([x0, 0, -POOL_HALF], [x1, 0, POOL_HALF], null);
    const middle = Math.floor((x0 + x1) / 2);
    at.fill([middle - 1, 0, -POOL_HALF - 1], [middle + 1, 0, POOL_HALF + 1], null);
    at.fill([x0, -1, -POOL_HALF], [x1, -1, POOL_HALF], 'water');
  }
}

function island(at: Builder) {
  const { x0, x1 } = ISLAND;
  at.fill([x0, 0, -5], [x1, 0, 5], 'sandstone');
  at.fill([x0 + 1, 0, -4], [x1 - 1, 0, 4], 'floorSlab');
  at.fill([TABLE - 3, 0, -3], [TABLE + 1, 0, 3], 'floorStar');
  at.fill([x0, 0, -6], [x1, 0, -6], 'stairSandS');
  at.fill([x0, 0, 6], [x1, 0, 6], 'stairSandN');
  for (const x of [x0, x1]) for (const z of [-5, 5]) at.set(x, 1, z, 'urn');
  at.set(TABLE, 1, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 1, z: 0, rotationY: -Math.PI / 2, projectIndex: 6 });
}

function bed(at: Builder, side: number, x0: number, x1: number, from: number, to: number, height: number, face: BlockId) {
  at.fill([x0, 0, side * from], [x1, height - 1, side * to], face);
  if (height > 1) {
    at.fill([x0, height, side * from], [x1, height, side * from], 'slabSand');
    for (const x of [x0, x1]) for (let a = from + 1; a <= to; a++) if (!at.get(x, height, side * a)) at.set(x, height, side * a, 'slabSand');
  }
  plantBed(at, [x0 + 1, height, side * (from + 1)], [x1 - 1, height, side * to], 1.2);
}

function gardens(at: Builder) {
  const { x0, x1 } = BED;
  for (const { side, axis } of SIDES) {
    at.fill([14, 0, side * 25], [x1, 5, side * 25], 'ribbedStone');
    at.fill([14, 6, side * 25], [x1, 6, side * 25], 'slabSand');
    for (const [x, a, base, height] of [[14, 13, 1, 7], [19, 13, 1, 8], [17, 17, 3, 9], [18, 22, 6, 8]]) palm(at, x, base, side * a, height);
    bed(at, side, 14, x1, 19, 24, 6, 'ribbedStone');
    bed(at, side, x0, x1, 14, 18, 3, 'ribbedStone');
    bed(at, side, x0, x1, 10, 13, 1, 'plasterSand');
    for (let x = x0; x <= x1; x++) {
      const hang = Math.round(2.4 * valueNoise(x + 5, side * 30, 3));
      for (let k = 0; k < hang; k++) if (!at.get(x, 2 - k, side * 13)) at.set(x, 2 - k, side * 13, `ivy${axis}`);
      for (let k = 0; k <= hang; k++) if (x >= 14) at.set(x, 5 - k, side * 18, `ivy${axis}`);
    }
    for (const [x, a] of [[13, 12], [17, 11]]) at.set(x, 1, side * a, 'agave');
    for (const [x, a] of [[15, 13], [16, 13], [18, 13], [20, 13], [20, 12], [12, 11]]) at.set(x, 1, side * a, 'shrub');
    for (const x of [13, 18]) at.fill([x, 0, side * 9], [x + 2, 0, side * 9], 'slabSand');
    at.set(x0, 1, side * 10, 'urn');
    at.set(x1, 1, side * 10, 'brazier');
    for (let a = 14; a <= 17; a++) at.set(x0 - 1, 2, side * a, 'friezeW');
  }
}

function terrace(at: Builder) {
  at.fill([27, -12, -27], [EDGE, -2, 27], 'strata');
  at.fill([26, -1, -27], [EDGE, -1, 27], 'floorSlab');
  at.fill([EDGE, -1, -27], [EDGE, -1, 27], 'sandstone');
}

function fangs(at: Builder) {
  const { from, bend, top } = FANG;
  const inside = (y: number) => 18 - Math.min(4, Math.max(0, Math.floor((y - bend) / 2) + 1));
  const outside = (y: number) => 26 - Math.floor(y / 2);
  for (const { side, wall, axis } of SIDES) {
    for (let y = 0; y <= top; y++) {
      const inner = inside(y);
      const outer = outside(y);
      at.fill([from, y, side * inner], [EDGE, y, side * outer], y % 9 === 8 ? 'sandstone' : 'plasterSand');
      for (let x = from; x <= EDGE; x++) {
        if (inside(y + 2) < inner && y % 2 === 0) at.set(x, y, side * (inner - 1), `steepTop${wall}`);
        if (y % 2 === 0) at.set(x, y, side * (outer + 1), `steep${axis}`);
      }
    }
    at.fill([from, 3, side * 20], [from, 9, side * 20], 'glyphStone');
  }
}

function passages(at: Builder) {
  const { x0, x1 } = PASS;
  for (const { side } of SIDES) {
    at.fill([x0 + 1, -1, side * 6], [x1 - 1, -1, side * 27], 'plasterSand');
    at.fill([x0 - 2, 0, side * 20], [x0 - 1, 8, side * 22], 'sandstone');
    at.fill([x0, 6, side * 20], [x1, 6, side * 22], 'glyphStone');
    at.fill([x0 - 2, 7, side * 20], [x1, 8, side * 22], 'sandstone');
    at.fill([x0 - 2, 9, side * 19], [x1, 9, side * 23], 'plasterSand');
    at.set(x0 - 1, 0, side * 26, 'brazier');
    for (let a = 20; a <= 22; a++) {
      at.set(x0, 5, side * a, 'stairSandWI');
      at.set(x1, 5, side * a, 'stairSandEI');
    }
  }
}

function descent(at: Builder) {
  stairs(at, [41, SAND, -12], 'W', 25, 4, 'sandstone');
  at.fill([35, SAND, -12], [37, SAND + 3, 12], 'sandstone');
  at.fill([35, SAND + 3, -12], [37, SAND + 3, 12], 'floorSlab');
  stairs(at, [34, SAND + 4, -12], 'W', 25, 4, 'sandstone');
  at.fill([31, SAND, -12], [34, SAND + 3, 12], 'sandstone');
  for (const { side } of SIDES) {
    for (const [x, top] of [[31, 0], [35, -4]]) {
      at.fill([x, -12, side * 13], [x + 3, top - 1, side * 17], 'plasterSand');
      at.fill([x, top, side * 13], [x + 3, top, side * 17], 'glyphStone');
      at.fill([x, top + 1, side * 13], [x + 3, top + 1, side * 17], 'slabSand');
    }
    at.set(33, 1, side * 15, 'pedestal');
    at.set(33, 2, side * 15, 'brazier');
    at.set(37, -3, side * 15, 'sandstone');
    at.set(37, -2, side * 15, 'urn');
  }
}

function drifts(at: Builder) {
  for (let x = 31; x <= 56; x++) {
    for (let z = -28; z <= 28; z++) {
      const far = Math.abs(x - 41) / 14;
      const pile = Math.min(1, (28 - Math.abs(z)) / 9) * (1 - far);
      const top = SAND - 1 + (4.4 * valueNoise(x + 70, z + 90, 9) + 1.7) * pile;
      for (let y = SAND - 2; y < top; y++) {
        const below = at.get(x, y - 1, z);
        const here = at.get(x, y, z);
        if (here && !here.startsWith('sandLayer') && !here.startsWith('stair')) continue;
        const depth = Math.floor((top - y) * 8);
        const lying = here?.startsWith('stair') ? 7 : Number(here?.slice(-1) ?? 0);
        if (depth <= lying || !below) continue;
        if (below.startsWith('stair') || below.startsWith('sandLayer')) at.set(x, y - 1, z, 'sand');
        at.set(x, y, z, depth >= 8 ? 'sand' : (`sandLayer${depth}` as BlockId));
      }
    }
  }
}

function dust(at: Builder) {
  for (let x = 5; x <= EDGE; x++) {
    for (let z = -20; z <= 20; z++) {
      const a = Math.abs(z);
      const corner = x < 12 ? Math.max(0, a - 12) / 5 : (Math.max(0, x - 22) / 8) * (Math.max(0, a - 5) / 11);
      sandDrift(at, x, 0, z, 9 * valueNoise(x + 30, z + 60, 4) * Math.min(1, corner) - 1);
    }
  }
}

function oasis(at: Builder) {
  for (const [x, z, height] of [[48, 17, 8], [46, -18, 9]]) {
    let y = SAND - 2;
    while (at.get(x, y, z)) y++;
    at.set(x, y - 1, z, 'sand');
    palm(at, x, y, z, height);
    for (let k = 0; k < 9; k++) {
      const px = x + Math.round(5 * hash2(k, x) - 2.5);
      const pz = z + Math.round(5 * hash2(z + 40, k) - 2.5);
      let py = SAND - 2;
      while (at.get(px, py, pz)) py++;
      const ground = at.get(px, py - 1, pz);
      if (!ground?.startsWith('sand')) continue;
      const sunk = /[1-4]$/.test(ground) ? 1 : 0;
      if (!sunk) at.set(px, py - 1, pz, 'sand');
      at.set(px, py - sunk, pz, k % 3 ? 'shrub' : 'agave');
    }
  }
}

export const court: Part = {
  name: 'court',
  origin: [60, 12, 0],
  min: [1, -12, -34],
  max: [64, 26, 34],
  build(at) {
    terrace(at);
    rings(at);
    portals(at);
    lintel(at);
    sideRibs(at);
    pools(at);
    island(at);
    gardens(at);
    fangs(at);
    passages(at);
    descent(at);
    drifts(at);
    dust(at);
    oasis(at);
  },
};
