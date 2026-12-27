import { valueNoise } from './noise';

export const PLAZA_LEVEL = 4;

const FLATS = [
  { x0: -44, x1: 150, z0: -76, z1: 76 },
  { x0: -150, x1: -40, z0: -38, z1: 38 },
];
const PLAZA_BLEND = 34;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function ridge(phase: number, climb: number): number {
  const t = phase - Math.floor(phase);
  return t < climb ? (t / climb) ** 1.3 : (1 - (t - climb) / (1 - climb)) ** 1.5;
}

function openDunes(x: number, z: number): number {
  const bend = 34 * valueNoise(x * 0.35 + 90, z - 40, 58) + 22 * Math.sin(z * 0.021 + 0.8);
  const swell = 0.3 + 0.95 * valueNoise(x - 70, z + 130, 85);
  const large = ridge((x + bend) / 74, 0.33) * 17 * swell;
  const turn = x * 0.87 + z * 0.5;
  const small = ridge((turn + 13 * valueNoise(x + 20, z + 60, 24)) / 25, 0.36) * 2.1 * valueNoise(x + 300, z - 80, 40);
  return large + small + 0.8 * valueNoise(x, z, 11);
}

export function duneHeight(x: number, z: number): number {
  const away = Math.min(...FLATS.map(({ x0, x1, z0, z1 }) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))));
  const flat = PLAZA_LEVEL - 0.6 + 1.1 * valueNoise(x + 11, z - 7, 14);
  if (away === 0) return flat;
  return flat + (openDunes(x, z) + 1 - flat) * smooth(0, PLAZA_BLEND, away);
}

const MESAS: [x: number, z: number, radius: number, height: number][] = [
  [470, -300, 74, 92],
  [610, -210, 46, 58],
  [560, 60, 60, 74],
  [380, 250, 52, 66],
  [300, 420, 88, 96],
  [90, -520, 80, 104],
  [-180, -390, 58, 70],
  [-430, -160, 84, 98],
  [-520, 130, 50, 60],
  [-300, 400, 76, 84],
  [20, 620, 60, 70],
];

function farDunes(x: number, z: number): number {
  const bend = 90 * valueNoise(x + 400, z - 300, 210);
  return 4 + ridge((x + bend) / 230, 0.36) * 13 * (0.35 + 0.8 * valueNoise(x - 900, z + 700, 260));
}

export function farHeight(x: number, z: number): { height: number; rock: number } {
  const away = Math.hypot(x, z);
  const far = smooth(210, 380, away);
  const sand = (away < 380 ? duneHeight(x, z) * (1 - far) : 0) + far * farDunes(x, z);
  let rock = 0;
  MESAS.forEach(([mx, mz, radius, height], i) => {
    const angle = Math.atan2(z - mz, x - mx);
    const edge = radius * (0.72 + 0.5 * valueNoise(Math.cos(angle) * 9 + i * 40, Math.sin(angle) * 9, 3.1));
    const inside = 1 - Math.hypot(x - mx, z - mz) / edge;
    if (inside <= 0) return;
    const wall = Math.min(1, inside * 3.4);
    const crown = 0.82 + 0.3 * valueNoise(x + i * 50, z, 34);
    rock = Math.max(rock, height * (wall < 0.35 ? wall * 0.6 : wall < 0.8 ? 0.21 + (wall - 0.35) * 1.5 : 0.9) * crown);
  });
  return { height: Math.max(sand, rock), rock: smooth(0, 6, rock - sand) };
}
