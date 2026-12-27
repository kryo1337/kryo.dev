import { type BlockId, SAND_LAYER_IDS } from '../map/blocks';
import { HALL_ORIGIN, HALL_WINDOW as WINDOW } from '../map/layout';
import { valueNoise } from '../map/noise';
import type { Builder, Part } from './parts';

const LENGTH = 40;
const BACK = 50;
const CEILING = 22;
const SLOT_TOP = 20;
const PORCH = -26;
const DAIS = { x0: 21, x1: 39, half: 5 };
const TABLE = 27;
const SIDES = [-1, 1] as const;

const RIBS = [
  { x0: 0, x1: 1, core: 0 },
  { x0: 8, x1: 10, core: 9 },
  { x0: 18, x1: 20, core: 19 },
  { x0: 28, x1: 30, core: 29 },
];
const PANELS = [14, 24];
const EXIT = { x0: 34, x1: 36, near: 12, far: 14, height: 5 };

const PASSAGE = [
  { x0: -26, x1: -25, half: 5, top: 13, frame: true },
  { x0: -24, x1: -22, half: 6, top: 13, frame: false },
  { x0: -21, x1: -20, half: 5, top: 12, frame: true },
  { x0: -19, x1: -17, half: 6, top: 13, frame: false },
  { x0: -16, x1: -15, half: 5, top: 11, frame: true },
  { x0: -14, x1: -12, half: 6, top: 13, frame: false },
  { x0: -11, x1: -10, half: 5, top: 10, frame: true },
  { x0: -9, x1: -7, half: 6, top: 12, frame: false },
  { x0: -6, x1: -3, half: 5, top: 9, frame: true },
  { x0: -2, x1: -2, half: 6, top: 10, frame: true },
  { x0: -1, x1: -1, half: 7, top: 11, frame: true },
];

const out = (side: number) => (side < 0 ? 'N' : 'S');
const layer = (depth: number): BlockId | null => (depth >= 8 ? 'sand' : depth >= 1 ? SAND_LAYER_IDS[Math.floor(depth) - 1] : null);
const ribAt = (x: number) => RIBS.find(({ x0, x1 }) => x >= x0 && x <= x1);

function ribHalf(x: number, core: number, y: number): number {
  if (y >= CEILING - 1) return -1;
  return Math.min(bayHalf(x, y), Math.max(1, Math.min(9, 1 + Math.floor((17 - y) / 2))) + (x === core ? 0 : 1));
}

function bayHalf(x: number, y: number): number {
  const wall = x < 8 ? (y < 7 ? 9 : 8) : x > 30 || y < 8 ? 10 : 9;
  return Math.min(wall, CEILING - y);
}

const inWindow = (y: number, z: number) =>
  Math.hypot(y - WINDOW.y, z) <= WINDOW.radius || (Math.abs(z) <= 1 && y > WINDOW.y && y < SLOT_TOP);

function skin(at: Builder, x: number, y: number, z: number, id: BlockId) {
  if (at.get(x, y, z)) at.set(x, y, z, id);
}

function lean(at: Builder, x: number, half: (y: number) => number, top: number) {
  for (let y = 2; y <= top; y++) {
    const below = half(y - 1);
    if (half(y) >= below || half(y - 2) !== below) continue;
    for (const side of SIDES) at.set(x, y - 2, side * below, `steepTop${out(side)}`);
  }
}

function porch(at: Builder) {
  for (const { x0, x1, half, top, frame } of PASSAGE) {
    const span = (y: number) => Math.min(half, 1 + Math.floor((top - y) / 2));
    for (let x = x0; x <= x1; x++) {
      for (let y = 0; y <= top + 1; y++) {
        const open = y > top ? -1 : span(y);
        for (let z = open + 1; z <= half + 3; z++) for (const side of SIDES) skin(at, x, y, side * z, frame ? 'sandstone' : 'ribbedStone');
        if (open >= 0) at.fill([x, y, -open], [x, y, open], null);
        if (frame || y === 0 || y > top || open === span(y - 1)) continue;
        for (const side of SIDES) at.set(x, y - 1, side * span(y - 1), `stairSand${out(side)}I`);
      }
      if (frame) lean(at, x, span, top);
    }
  }
}

function interior(at: Builder) {
  for (let x = 0; x < LENGTH; x++) {
    const rib = ribAt(x);
    const half = (y: number) => (rib ? ribHalf(x, rib.core, y) : bayHalf(x, y));
    for (let y = 0; y <= CEILING; y++) {
      const open = half(y);
      const wall: BlockId = rib || y === 0 ? 'sandstone' : y < 8 ? 'plasterSand' : 'ribbedStone';
      for (const side of SIDES) {
        for (let z = open + 1; z <= Math.min(11, open + 4); z++) at.set(x, y, side * z, wall);
      }
      if (open >= 0) at.fill([x, y, -open], [x, y, open], null);
    }
    if (rib) lean(at, x, half, CEILING);
    else {
      for (let y = 7; y < CEILING; y++) {
        if (half(y + 1) < half(y) && half(y) > 0) for (const side of SIDES) at.set(x, y, side * half(y), `stairSand${out(side)}I`);
      }
    }
  }
}

function sideDoors(at: Builder) {
  for (const side of SIDES) {
    const deep = side * 9;
    at.fill([2, 5, deep], [2, 6, deep], 'sandstone');
    at.fill([7, 5, deep], [7, 6, deep], 'sandstone');
    at.fill([3, 0, side * 10], [6, 4, side * 11], null);
    at.fill([2, 7, deep], [7, 13, deep], 'sandstone');
    at.fill([3, 9, side * 10], [6, 11, side * 10], 'plasterSand');
    at.fill([3, 9, deep], [6, 10, deep], null);
    at.fill([4, 11, deep], [5, 11, deep], null);
    at.fill([3, 9, side * 11], [6, 10, side * 11], 'lampGlow');
    at.fill([4, 11, side * 11], [5, 11, side * 11], 'lampGlow');
    at.fill([3, 9, side * 10], [6, 10, side * 10], 'latticeGridX');
    at.fill([4, 11, side * 10], [5, 11, side * 10], 'latticeGridX');
    for (const [x, y] of [[2, 3], [3, 5], [3, 9]]) {
      at.set(x, y, deep, 'steepTopW');
      at.set(9 - x, y, deep, 'steepTopE');
    }
  }
}

function eastEnd(at: Builder) {
  for (let y = 0; y <= CEILING; y++) {
    for (let z = -11; z <= 11; z++) at.set(LENGTH, y, z, y === 0 || y === 7 ? 'sandstone' : 'plasterSand');
  }
  for (let y = 0; y < SLOT_TOP; y++) {
    for (let z = -10; z <= 10; z++) {
      if (!inWindow(y, z)) continue;
      at.fill([LENGTH, y, z], [BACK, y, z], null);
      at.set(WINDOW.x, y, z, 'latticeGridZ');
    }
  }
  at.set(LENGTH - 1, WINDOW.y, 0, 'sunRingW');
  at.set(BACK + 1, WINDOW.y, 0, 'sunRingE');
}

function exits(at: Builder) {
  const { x0, x1, near, far, height } = EXIT;
  for (const side of SIDES) {
    at.fill([x0 - 2, 0, side * 10], [x1 + 2, 7, side * 10], 'sandstone');
    at.fill([x0 - 1, 0, side * 10], [x1 + 1, 3, side * 10], null);
    at.fill([x0, 4, side * 10], [x1, 5, side * 10], null);
    for (const [x, y] of [[1, 2], [0, 4]]) {
      at.set(x0 - x, y, side * 10, 'steepTopW');
      at.set(x1 + x, y, side * 10, 'steepTopE');
    }
    at.fill([x0, 0, side * 11], [x1, height - 1, side * far], null);
    at.fill([x0, 0, side * near], [BACK + 1, height - 1, side * far], null);
    at.fill([x0, -1, side * 11], [BACK, -1, side * far], 'floorSlab');
    for (const x of [37, 42, 43, 49, 50]) {
      for (const z of [near - 1, far + 1]) at.fill([x, 0, side * z], [x, height, side * z], 'sandstone');
      at.fill([x, height, side * near], [x, height, side * far], 'sandstone');
      at.set(x, height - 2, side * near, side < 0 ? 'steepTopS' : 'steepTopN');
      at.set(x, height - 2, side * far, `steepTop${out(side)}`);
    }
    for (const x of [x0 - 2, x1 + 2]) at.set(x, 0, side * 8, 'brazier');
  }
}

function floors(at: Builder) {
  at.fill([PORCH, -1, -7], [-1, -1, 7], 'floorSlab');
  at.fill([0, -1, -11], [LENGTH - 1, -1, 11], 'floorSlab');
  for (const side of SIDES) at.fill([PORCH, -1, side * 3], [DAIS.x0 - 2, -1, side * 3], 'floorDark');
  at.fill([DAIS.x0, 0, -DAIS.half], [DAIS.x1, 0, DAIS.half], 'floorSlab');
  at.fill([DAIS.x0 + 1, 0, 1 - DAIS.half], [DAIS.x1 - 1, 0, DAIS.half - 1], 'floorDark');
  at.fill([DAIS.x0 + 2, 0, 2 - DAIS.half], [DAIS.x1 - 2, 0, DAIS.half - 2], 'floorStar');
  at.fill([DAIS.x0 - 1, 0, -DAIS.half], [DAIS.x0 - 1, 0, DAIS.half], 'stairSandE');
  at.fill([DAIS.x0, 0, -DAIS.half - 1], [DAIS.x1, 0, -DAIS.half - 1], 'stairSandS');
  at.fill([DAIS.x0, 0, DAIS.half + 1], [DAIS.x1, 0, DAIS.half + 1], 'stairSandN');
}

function runners(at: Builder) {
  for (const side of SIDES) {
    at.fill([3, -1, side * 3], [6, -1, side * 11], 'clothSand');
    at.fill([4, -1, side * 3], [5, -1, side * 11], 'clothRed');
    at.fill([DAIS.x0 - 1, -1, side * 8], [EXIT.x0 - 1, -1, side * 8], 'floorDark');
    at.fill([DAIS.x0 - 2, -1, side * 3], [DAIS.x0 - 2, -1, side * 8], 'floorDark');
    at.fill([EXIT.x0, -1, side * 6], [EXIT.x1, -1, side * 13], 'clothSand');
    at.fill([EXIT.x0 + 1, -1, side * 13], [BACK, -1, side * 13], 'clothRed');
    at.fill([EXIT.x0 + 1, -1, side * 6], [EXIT.x0 + 1, -1, side * 13], 'clothRed');
  }
}

const onRunner = (x: number) => (x >= 3 && x <= 6) || (x >= EXIT.x0 && x <= EXIT.x1);

function furnish(at: Builder) {
  for (const x of [-22, -16, -10, -4, 2, 8, 14]) at.set(x, 0, 0, 'carpetX');
  at.set(0, 12, 0, 'trianglesE');
  for (const side of SIDES) {
    for (const x of PANELS) {
      at.fill([x - 3, 0, side * 10], [x + 3, 0, side * 10], 'sandstone');
      at.set(x, 1, side * 10, side < 0 ? 'trianglesS' : 'trianglesN');
    }
    for (const x of [-23, -18, -13, -8]) {
      at.fill([x - 1, 0, side * 6], [x + 1, 0, side * 6], 'sandstone');
      at.set(x, 1, side * 6, 'brazier');
    }
    for (const x of [35, 46]) {
      at.fill([x - 1, 0, side * 15], [x + 1, 2, side * 15], null);
      at.set(x, 0, side * 15, 'brazier');
    }
    for (const x of [1, 9]) at.set(x, 0, side * 7, 'brazier');
    at.set(DAIS.x0 - 1, 0, side * (DAIS.half + 1), 'sandstone');
    at.set(DAIS.x0 - 1, 1, side * (DAIS.half + 1), 'brazier');
  }
  at.set(14, 12, 0, 'lampRing');
  at.fill([14, 13, 0], [14, CEILING, 0], 'chain');
  at.set(TABLE, 1, 0, 'stoneTableW');
  at.machine({ x: TABLE, y: 1, z: 0, rotationY: -Math.PI / 2, projectIndex: 1 });
}

function wallHalf(x: number): number {
  const rib = ribAt(x);
  if (x >= 0) return rib ? ribHalf(x, rib.core, 0) : bayHalf(x, 0);
  return PASSAGE.find(({ x0, x1 }) => x >= x0 && x <= x1)?.half ?? 0;
}

function drifts(at: Builder) {
  for (let x = PORCH; x < LENGTH; x++) {
    const wall = wallHalf(x);
    for (let z = -11; z <= 11; z++) {
      const entrance = Math.max(0, 1 - (x - PORCH) / 26);
      const slope = Math.max(0, 1 - (wall - Math.abs(z)) / 4);
      const block = layer(11 * slope * (valueNoise(x + 9, Math.sign(z) * 60, 6) - 0.3 + entrance * 0.2));
      if (Math.abs(z) > 3 && !onRunner(x) && block && !at.get(x, 0, z) && at.get(x, -1, z)) at.set(x, 0, z, block);
    }
  }
}

export const hall: Part = {
  name: 'hall',
  origin: HALL_ORIGIN,
  min: [PORCH, -1, -16],
  max: [BACK + 1, CEILING, 16],
  build(at) {
    porch(at);
    interior(at);
    sideDoors(at);
    eastEnd(at);
    exits(at);
    floors(at);
    runners(at);
    furnish(at);
    drifts(at);
  },
};
