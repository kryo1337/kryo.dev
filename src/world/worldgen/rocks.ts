import { type Mountain, mountainReach, mountainShape } from '../map/mountains';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part, Vec3 } from './parts';
import { ease, groundOf, mix, reshape } from './ribs';
import { paveRoad } from './roads';

interface Shape {
  name: string;
  at: [x: number, z: number];
  radius: number;
  height: number;
  long?: number;
  turn?: number;
}

const SUNK = 5;

function rock({ name, at: [ox, oz], radius, height, long = 1, turn = 0 }: Shape): Part {
  const reach = Math.ceil(radius * Math.max(1, long) * 1.3);
  const seed = ox * 0.7 + oz * 1.3;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const strata = Math.max(3, height / 8);
  return {
    name,
    origin: [ox, 4, oz],
    min: [-reach, -SUNK, -reach],
    max: [reach, height, reach],
    build(at) {
      for (let x = -reach; x <= reach; x++) {
        for (let z = -reach; z <= reach; z++) {
          const u = (x * cos + z * sin) / long;
          const v = z * cos - x * sin;
          const away = Math.hypot(u, v);
          const angle = Math.atan2(v, u);
          const bulge = valueNoise(Math.cos(angle) * 10 + seed, Math.sin(angle) * 10, 4.2);
          const crack = valueNoise(Math.cos(angle) * 40 + seed, Math.sin(angle) * 40, 3.1);
          const edge = radius * (0.74 + 0.4 * bulge) - (crack > 0.76 ? 1.5 : 0);
          const crown = 2 * Math.round(height * (0.36 + 0.17 * valueNoise(x + seed, z, radius * 0.45)));
          for (let y = -SUNK; y <= Math.min(height, crown); y++) {
            const level = Math.floor((y + 40) / strata);
            const foot = level * strata - 40;
            const ledge = foot < strata ? 0 : Math.round((hash2(level, ox) - 0.75) * Math.min(4, radius * 0.13));
            const taper = 1.04 - 0.36 * Math.max(0, foot / height) ** 1.4;
            if (away > edge * taper + ledge) continue;
            at.set(x, y, z, hash2(level, oz) > 0.72 ? 'rockDark' : 'rock');
          }
        }
      }
      for (let x = 1 - reach; x < reach; x++) {
        for (let z = 1 - reach; z < reach; z++) {
          for (let y = -SUNK; y < 14 && y < height; y++) {
            const solid = (dx: number, dz: number) => (at.get(x + dx, y, z + dz)?.startsWith('rock') ? 1 : 0);
            if (!solid(0, 0) && solid(1, 0) + solid(-1, 0) + solid(0, 1) + solid(0, -1) > 2) at.set(x, y, z, 'rock');
          }
        }
      }
    },
  };
}

const loose = (at: Builder, x: number, y: number, z: number) => at.get(x, y, z)?.startsWith('sand') !== false && at.get(x, y, z) !== 'sandstone';

function bank(at: Builder, ground: (x: number, z: number) => number, cx: number, cz: number, radius: number, height: number) {
  const reach = Math.ceil(radius);
  for (let x = cx - reach; x <= cx + reach; x++) {
    for (let z = cz - reach; z <= cz + reach; z++) {
      const rise = height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius) ** 1.5;
      if (rise > 0.1 && loose(at, x, Math.floor(ground(x, z)), z)) reshape(at, x, z, ground(x, z), ground(x, z) + rise);
    }
  }
}

const ROAD = 3;

function marker(at: Builder, x: number, z: number) {
  at.fill([x - 2, -4, z - 2], [x + 2, 0, z + 2], 'sandstone');
  at.fill([x - 1, 1, z - 1], [x + 1, 7, z + 1], 'plasterSand');
  at.fill([x, 3, z - 1], [x, 6, z + 1], 'lampGlow');
  at.fill([x, 8, z], [x, 9, z], 'sandstone');
}

const CORNER = -76;

const trail: Part = {
  name: 'trail',
  origin: [-87, 4, -47],
  min: [-10, -8, -86],
  max: [10, 18, 0],
  build(at) {
    for (let z = CORNER; z <= 0; z++) for (let x = -ROAD; x <= ROAD; x++) paveRoad(at, x, z, Math.abs(x) === ROAD);
    for (let x = ROAD; x <= 10; x++) for (let z = -ROAD; z <= ROAD; z++) paveRoad(at, x, CORNER + z, Math.abs(z) === ROAD);
    for (let x = -6; x <= 6; x++) {
      for (let z = -6; z <= 6; z++) {
        const away = Math.max(Math.abs(x), Math.abs(z));
        paveRoad(at, x, CORNER + z, away === 6);
        if (away <= 2) at.set(x, -1, CORNER + z, 'floorStar');
      }
    }
    for (const side of [-1, 1]) {
      for (const z of [-6, 6]) {
        at.set(side * 6, 0, CORNER + z, 'glyphStone');
        at.set(side * 6, 1, CORNER + z, 'brazier');
      }
      for (const z of [-14, -28, -42, -56]) marker(at, side * 7, z);
    }
  },
};

const southTrail: Part = {
  name: 'south-trail',
  origin: [-87, 4, 44],
  min: [-10, -8, 0],
  max: [10, 20, 16],
  build(at) {
    for (let z = 3; z <= 13; z++) for (let x = -ROAD; x <= ROAD; x++) paveRoad(at, x, z, Math.abs(x) === ROAD);
  },
};

const RING: Vec3 = [-143, 4, -98];

const ring: Part = {
  name: 'sunken-ring',
  origin: RING,
  min: [-20, -11, -12],
  max: [24, 20, 12],
  build(at) {
    const ground = groundOf(RING);
    for (let x = -12; x <= 12; x++) {
      for (let y = -8; y <= 18; y++) {
        const r = Math.hypot(x, y - 5);
        const angle = Math.atan2(y - 5, x);
        if (r > 12.3 || r < 7.4 || (angle > 0.5 && angle < 1.02)) continue;
        const half = r > 9.7 ? 2 : 1;
        at.fill([x, y, -half], [x, y, half], half > 1 ? 'sandstone' : 'masonry');
      }
    }
    for (let i = 0; i < 9; i++) {
      const y = Math.round(ground(14 + i, 5) + 1.4 * Math.sin((Math.PI * i) / 8));
      at.fill([13 + i, y - 2, 4], [13 + i, y, 7], 'masonry');
    }
    bank(at, ground, -7, 0, 9, 2.4);
  },
};

const AVENUE: Vec3 = [124, 4, 78];
const axisZ = (x: number) => Math.round(-0.194 * x);

const avenue: Part = {
  name: 'lost-avenue',
  origin: AVENUE,
  min: [-6, -10, -24],
  max: [60, 22, 14],
  build(at) {
    const ground = groundOf(AVENUE);
    const TOPS = [10, 6, 11, 3, 7, 11, 5, 8];
    TOPS.forEach((top, i) => {
      const x = (i >> 1) * 11;
      const z = axisZ(x) + (i & 1 ? 5 : -5);
      const whole = top > 8;
      const y = Math.floor(ground(x, z)) + top - (i >> 1);
      at.fill([x - 1, -7, z - 1], [x + 1, y, z + 1], 'masonry');
      if (whole) at.fill([x - 2, y + 1, z - 2], [x + 2, y + 1, z + 2], 'sandstone');
      else at.fill([x - 1, y - (i & 1), z - 1], [x + 1 - (i & 1), y, z + 1 - (i >> 1 & 1)], null);
    });
    const x = 50;
    const z = axisZ(x);
    const base = Math.floor(ground(x, z));
    for (let y = -6; y <= base + 20; y++) {
      const lean = Math.max(0, Math.floor((y - base) * 0.1));
      const open = y <= base + 17 && y >= base;
      at.fill([x - 1, y, z - 7 + lean], [x + 1, y, z + 7 - lean], 'sandstone');
      if (open) at.fill([x - 1, y, z - 3 + (lean >> 1)], [x + 1, y, z + 3 - (lean >> 1)], null);
    }
    bank(at, ground, x - 1, z + 7, 6, 2.6);
    bank(at, ground, 12, axisZ(12) - 5, 6, 1.8);
  },
};

const ROOT = 10;

function climbable(heights: Int16Array, size: number): Int16Array {
  const tops = new Int16Array(heights.length);
  const seen = new Uint8Array(heights.length);
  const levels = new Map<number, number[]>();
  const reach = (n: number, top: number) => {
    tops[n] = top;
    seen[n] = 1;
    const level = levels.get(top);
    if (level) level.push(n);
    else levels.set(top, [n]);
  };
  heights.forEach((height, n) => {
    if (n < size || n >= heights.length - size || n % size === 0 || n % size === size - 1) reach(n, height);
  });
  for (let level = Math.min(...levels.keys()); levels.size; ) {
    const n = levels.get(level)?.pop();
    if (n === undefined) {
      levels.delete(level);
      level++;
      continue;
    }
    for (const next of [n - 1, n + 1, n - size, n + size]) {
      if (next < 0 || next >= heights.length || seen[next]) continue;
      reach(next, Math.max(heights[next], level - 1));
      level = Math.min(level, tops[next]);
    }
  }
  return tops;
}

function crag(name: string, mountain: Mountain): Part {
  const { x: ox, z: oz, height } = mountain;
  const reach = Math.ceil(mountainReach(mountain));
  const shape = mountainShape(mountain);
  return {
    name,
    origin: [ox, 4, oz],
    min: [-reach, -ROOT, -reach],
    max: [reach, Math.ceil(height * 1.15), reach],
    build(at) {
      const size = reach * 2 + 1;
      const ground = groundOf([ox, 4, oz]);
      const heights = Int16Array.from({ length: size * size }, (_, n) => {
        const [x, z] = [Math.floor(n / size) - reach, (n % size) - reach];
        return Math.max(Math.round(shape.top(ox + x, oz + z)), Math.floor(ground(x, z)));
      });
      const tops = climbable(heights, size);
      for (let x = -reach; x <= reach; x++) {
        for (let z = -reach; z <= reach; z++) {
          const top = tops[(x + reach) * size + z + reach];
          if (top < 1 || shape.top(ox + x, oz + z) < 1) continue;
          const hollow = Math.round(shape.hollow(ox + x, oz + z));
          const wander = 5 * valueNoise(Math.abs(x) + ox, z - oz, 17);
          for (let y = hollow > 1 ? hollow : -ROOT; y < top; y++) at.set(x, y, z, hash2(Math.floor((y + wander) / 4), ox) > 0.66 ? 'rockDark' : 'rock');
        }
      }
    },
  };
}

function mushroom(name: string, [ox, oz]: [x: number, z: number], radius: number, height: number): Part {
  const reach = Math.ceil(radius * 1.4);
  const origin: Vec3 = [ox, 4, oz];
  const foot = Math.floor(groundOf(origin)(0, 0));
  const outline = (t: number) => (t < 0.3 ? mix(0.66, 0.46, t / 0.3) : t < 0.52 ? mix(0.46, 1, ease(0.3, 0.52, t)) : Math.sqrt(Math.max(0, 1 - ((t - 0.52) / 0.5) ** 2.4)));
  return {
    name,
    origin,
    min: [-reach, foot - 4, -reach],
    max: [reach, foot + height, reach],
    build(at) {
      for (let y = -4; y <= height; y++) {
        const t = Math.max(0, y / height);
        for (let x = -reach; x <= reach; x++) {
          for (let z = -reach; z <= reach; z++) {
            const u = x - radius * 0.24 * t;
            const angle = Math.atan2(z, u);
            const bulge = valueNoise(Math.cos(angle) * 9 + ox, Math.sin(angle) * 9 + y * 0.5, 4.5);
            if (Math.hypot(u, z) > radius * outline(t) * (0.86 + 0.32 * bulge)) continue;
            at.set(x, foot + y, z, hash2(Math.floor((y + 3 * bulge) / 3), oz) > 0.6 ? 'rockDark' : 'rock');
          }
        }
      }
    },
  };
}

export const rocks: Part[] = [
  crag('sun-rock', { kind: 'massif', x: 146, z: -112, long: 34, wide: 19, height: 50, turn: 0.5 }),
  crag('needle-rock', { kind: 'spires', x: 96, z: -138, long: 20, wide: 13, height: 42, turn: -0.3 }),
  crag('shade-rock', { kind: 'temple', x: -87, z: 105, long: 40, wide: 26, height: 44 }),
  crag('south-rock', { kind: 'domes', x: 104, z: 134, long: 30, wide: 17, height: 32, turn: 0.3 }),
  crag('sand-arch', { kind: 'arch', x: -8, z: 146, long: 27, wide: 7, height: 30, turn: 0.4 }),
  crag('west-table', { kind: 'mesa', x: -176, z: 116, long: 17, wide: 11, height: 26, turn: 0.9 }),
  rock({ name: 'court-boulder', at: [-116, -66], radius: 6, height: 6, long: 1.4, turn: 0.9 }),
  rock({ name: 'low-boulder', at: [-150, 56], radius: 4, height: 4, long: 1.3 }),
  mushroom('tall-mushroom', [-168, 34], 8, 14),
  mushroom('trail-mushroom', [-126, -84], 6, 10),
  mushroom('dune-mushroom', [40, 122], 9, 15),
  trail,
  southTrail,
  ring,
  avenue,
];
