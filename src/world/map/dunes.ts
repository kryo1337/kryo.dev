import { hash2, smooth, valueNoise } from './noise';

const PLAZA_LEVEL = 4;

const FLATS = [
  { x0: -52, x1: 130, z0: -76, z1: 76 },
  { x0: -150, x1: -40, z0: -38, z1: 38 },
];
const PLAZA_BLEND = 30;

const CALM: [x: number, z: number, radius: number, calm: number][] = [
  [-20, -134, 58, 0.72],
  [-87, 98, 54, 0.62],
  [150, 74, 40, 0.7],
  [-143, -98, 36, 0.82],
  [-76, -84, 44, 0.62],
  [-184, 4, 62, 0.6],
];

const ROAD_HALF = 3.5;
const ROAD_BANK = 15;
const ROADS: [x0: number, z0: number, x1: number, z1: number, half: number][] = [
  [-86.5, -46, -86.5, -122.5, ROAD_HALF],
  [-86.5, -122.5, -86.5, -122.5, 9],
  [-86.5, -122.5, -76.5, -122.5, ROAD_HALF],
  [-76.5, -122.5, 12.5, -139.5, ROAD_HALF],
  [-24.5, -134, -24.5, -83, ROAD_HALF],
  [-86.5, 44, -86.5, 72, ROAD_HALF],
];

function roadAway(x: number, z: number): number {
  let away = ROAD_BANK;
  for (const [x0, z0, x1, z1, half] of ROADS) {
    const [dx, dz] = [x1 - x0, z1 - z0];
    const t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
    away = Math.min(away, Math.hypot(x - x0 - t * dx, z - z0 - t * dz) - half);
  }
  return away;
}

interface Waves {
  cos: number;
  sin: number;
  length: number;
  height: number;
  bend: number;
  bends: number;
  rise: number;
  seed: number;
}

const toward = (heading: number) => ({ cos: Math.cos(heading), sin: Math.sin(heading) });

const ROLLERS: Waves = { ...toward(0.3), length: 104, height: 25, bend: 44, bends: 135, rise: 0.62, seed: 1 };
const CROSSING: Waves = { ...toward(-0.75), length: 70, height: 16, bend: 27, bends: 92, rise: 0.6, seed: 2 };
const CHOP: Waves = { ...toward(0.72), length: 26, height: 3, bend: 10, bends: 36, rise: 0.6, seed: 3 };
const SWASH: Waves = { ...toward(0.45), length: 17, height: 1.1, bend: 9, bends: 27, rise: 0.6, seed: 5 };
const RIPPLES: Waves = { ...toward(0.12), length: 10, height: 0.75, bend: 5, bends: 24, rise: 0.58, seed: 4 };

function waves(x: number, z: number, { cos, sin, length, height, bend, bends, rise, seed }: Waves): number {
  const u = x * cos + z * sin;
  const v = z * cos - x * sin;
  const phase = (u + 2 * bend * (valueNoise(v + seed * 71, u * 0.2 - seed * 43, bends) - 0.5)) / length;
  const crest = Math.floor(phase);
  const t = phase - crest;
  const side = t < rise ? t / rise : (1 - t) / (1 - rise);
  const tall = 0.22 + 0.55 * valueNoise(v + crest * 191, crest * 83 + seed * 57, length * 1.15) + 0.33 * hash2(crest, seed);
  return height * tall * (t < rise ? side ** 1.45 : side ** 1.2);
}

interface Star {
  x: number;
  z: number;
  radius: number;
  height: number;
  arms: number;
  turn: number;
}

const STARS: Star[] = [
  { x: 62, z: 172, radius: 62, height: 33, arms: 3, turn: 0.5 },
  { x: -172, z: 158, radius: 54, height: 30, arms: 4, turn: 1.1 },
  { x: 178, z: 8, radius: 44, height: 21, arms: 3, turn: 2.2 },
  { x: -168, z: -176, radius: 60, height: 31, arms: 5, turn: 0.2 },
  { x: 300, z: 130, radius: 95, height: 46, arms: 4, turn: 0.8 },
  { x: -330, z: 40, radius: 100, height: 48, arms: 3, turn: 1.9 },
  { x: 210, z: -300, radius: 90, height: 42, arms: 5, turn: 0.4 },
  { x: -120, z: 320, radius: 100, height: 50, arms: 4, turn: 2.6 },
];

function star(x: number, z: number, { x: cx, z: cz, radius, height, arms, turn }: Star): number {
  const r = Math.hypot(x - cx, z - cz) / radius;
  if (r >= 1) return 0;
  const angle = (Math.atan2(z - cz, x - cx) + turn + 0.7 * r + 0.22 * Math.sin(r * 5 + turn)) / (2 * Math.PI);
  const share = angle * arms - Math.floor(angle * arms);
  const off = Math.abs(share - 0.5) * 2;
  return height * (1 - r) ** 1.15 * (1 - (1.7 / arms) * smooth(0, 0.5, r) * (1 - off ** 1.3));
}

interface Crescent {
  x: number;
  z: number;
  size: number;
  cos: number;
  sin: number;
}

const CRESCENTS: Crescent[] = [
  { x: -176, z: -30, size: 20, ...toward(0.2) },
  { x: -172, z: 26, size: 14, ...toward(-0.15) },
  { x: -182, z: 62, size: 17, ...toward(0.35) },
  { x: 40, z: -104, size: 16, ...toward(-0.3) },
  { x: 72, z: -96, size: 12, ...toward(0.1) },
  { x: 14, z: 104, size: 17, ...toward(0.4) },
  { x: -230, z: -60, size: 30, ...toward(0.1) },
  { x: -260, z: 110, size: 26, ...toward(0.3) },
];

function crescent(x: number, z: number, { x: cx, z: cz, size, cos, sin }: Crescent): number {
  const u = ((x - cx) * cos + (z - cz) * sin) / size;
  const v = ((z - cz) * cos - (x - cx) * sin) / size;
  if (Math.abs(u) > 1.6 || Math.abs(v) > 1.3) return 0;
  const back = 0.42 * (1 - (u < 0 ? (u / 1.5) ** 2 : 0) - (v / 1.15) ** 2);
  const slip = (0.45 + 0.95 * v * v - u) * 0.62;
  return size * Math.max(0, Math.min(back, slip));
}

function openDunes(x: number, z: number, away: number): number {
  const far = smooth(190, 420, away);
  const calm = CALM.reduce((left, [cx, cz, radius, strength]) => left * (1 - strength * (1 - smooth(0.45, 1, Math.hypot(x - cx, z - cz) / radius))), 1);
  const mix = smooth(0.36, 0.64, valueNoise(x + 640, z - 210, 130));
  const strong = 0.5 + 0.75 * valueNoise(x - 70, z + 330, 150);
  const rollers = waves(x, z, ROLLERS) * (1 - 0.75 * mix);
  const crossing = waves(x, z, CROSSING) * (0.3 + 0.7 * mix);
  const high = Math.max(rollers, crossing);
  const large = (high + 0.3 * Math.min(rollers, crossing)) * strong * (1 + 0.5 * far);
  const features = Math.max(...STARS.map((each) => star(x, z, each)), ...CRESCENTS.map((each) => crescent(x, z, each)));
  const body = Math.max(large, features) + 0.25 * Math.min(large, features);
  const low = 1 - smooth(4, 16, body);
  const chop = waves(x, z, CHOP) * (0.25 + 0.75 * low) * smooth(0.3, 0.7, valueNoise(x + 300, z - 80, 62)) * (1 - far);
  const ripples = waves(x, z, RIPPLES) * smooth(0.4, 0.72, valueNoise(x - 510, z + 90, 38)) * (1 - smooth(200, 250, away));
  const level = 5 * (valueNoise(x + 77, z + 19, 120) - 0.62);
  return level + (body + chop) * calm + ripples;
}

function openHeight(x: number, z: number): number {
  const off = Math.min(...FLATS.map(({ x0, x1, z0, z1 }) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))));
  const flat = PLAZA_LEVEL - 0.6 + waves(x, z, SWASH);
  if (off === 0) return flat;
  const shore = PLAZA_BLEND * (0.7 + 0.9 * valueNoise(x - 40, z + 260, 44));
  return flat + (openDunes(x, z, Math.hypot(x, z)) + PLAZA_LEVEL - 0.6 - flat) * smooth(0, shore, off);
}

export function duneHeight(x: number, z: number): number {
  const height = openHeight(x, z);
  const away = roadAway(x, z);
  return away >= ROAD_BANK ? height : PLAZA_LEVEL + (height - PLAZA_LEVEL) * smooth(0.5, ROAD_BANK, away);
}
