import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part, Vec3 } from './parts';
import { ease, groundOf, mix, reshape } from './ribs';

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

const TRAIL: Vec3 = [-87, 4, -47];
const trailX = (z: number) => Math.round(0.32 * -z + 3 * Math.sin(z * 0.07));

function plate(at: Builder, ground: (x: number, z: number) => number, x: number, z: number) {
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (valueNoise(x + dx + 70, z + dz + 200, 3.5) + Math.abs(dx) * 0.08 > 0.86) continue;
      const halves = Math.round(ground(x + dx, z + dz) * 2);
      const level = halves >> 1;
      at.fill([x + dx, level - 2, z + dz], [x + dx, level - 1, z + dz], 'floorSlab');
      at.fill([x + dx, level, z + dz], [x + dx, level + 2, z + dz], null);
      if (halves & 1) at.set(x + dx, level, z + dz, 'slabSand');
    }
  }
}

function marker(at: Builder, ground: (x: number, z: number) => number, x: number, z: number) {
  const y = Math.floor(ground(x, z));
  at.fill([x - 2, y - 3, z - 2], [x + 2, y, z + 2], 'sandstone');
  for (let k = 1; k <= 9; k++) {
    const half = k < 8 ? 1 : 0;
    at.fill([x - half, y + k, z - 1], [x + half, y + k, z + 1], k < 8 ? 'plasterSand' : 'sandstone');
  }
  at.fill([x, y + 3, z - 1], [x, y + 6, z + 1], null);
  at.fill([x, y + 3, z], [x, y + 6, z], 'lampGlow');
}

const trail: Part = {
  name: 'trail',
  origin: TRAIL,
  min: [-10, -8, -78],
  max: [36, 18, 0],
  build(at) {
    const ground = groundOf(TRAIL);
    for (let i = 0; i < 19; i++) {
      const z = -3 - i * 4;
      const x = trailX(z);
      plate(at, ground, x, z);
      if (i % 4 === 3 && i < 15) marker(at, ground, x + (i % 8 === 3 ? -6 : 6), z);
    }
  },
};

const SOUTH_TRAIL: Vec3 = [-90, 4, 44];

const southTrail: Part = {
  name: 'south-trail',
  origin: SOUTH_TRAIL,
  min: [-24, -8, 0],
  max: [24, 20, 16],
  build(at) {
    const ground = groundOf(SOUTH_TRAIL);
    const height = (x: number, z: number) => {
      const valley = mix(1, ground(x, z), ease(9, 21, Math.abs(x)) ** 0.8);
      return mix(ground(x, z), valley, ease(1, 8, z));
    };
    for (let x = -24; x <= 24; x++) for (let z = 3; z < 12; z++) reshape(at, x, z, ground(x, z), height(x, z));
    for (const z of [7, 11]) plate(at, height, 0, z);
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
    bank(at, ground, -7, 0, 9, 3);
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

export const rocks: Part[] = [
  { name: 'sun-rock', at: [150, -102] as [number, number], radius: 26, height: 46, long: 1.3, turn: 0.5 },
  { name: 'needle-rock', at: [104, -132] as [number, number], radius: 13, height: 34 },
  { name: 'shade-rock', at: [-92, 104] as [number, number], radius: 24, height: 38, long: 1.4, turn: -0.6 },
  { name: 'south-rock', at: [92, 122] as [number, number], radius: 20, height: 30, long: 1.5, turn: 0.2 },
  { name: 'court-boulder', at: [-116, -66] as [number, number], radius: 6, height: 6, long: 1.4, turn: 0.9 },
  { name: 'low-boulder', at: [-150, 56] as [number, number], radius: 4, height: 4, long: 1.3 },
].map(rock).concat(trail, southTrail, ring, avenue);
