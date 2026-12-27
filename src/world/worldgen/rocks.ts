import { hash2, valueNoise } from '../map/noise';
import type { Part } from './parts';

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
  const strata = Math.max(3, height / 9);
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
          const crown = height * (0.72 + 0.34 * valueNoise(x + seed, z, radius * 0.45));
          for (let y = -SUNK; y <= Math.min(height, crown); y++) {
            const level = Math.floor((y + 40) / strata);
            const ledge = (hash2(level, ox) - 0.35) * Math.min(3, radius * 0.1);
            const taper = 1.04 - 0.36 * Math.max(0, y / height) ** 1.4;
            if (away > edge * taper + ledge) continue;
            const band = valueNoise(y * 3.1 + 200, x * 0.12 + z * 0.09, 7);
            at.set(x, y, z, band > 0.66 ? 'rockDark' : 'rock');
          }
        }
      }
    },
  };
}

export const rocks: Part[] = [
  { name: 'sun-rock', at: [150, -102] as [number, number], radius: 26, height: 46, long: 1.3, turn: 0.5 },
  { name: 'needle-rock', at: [104, -132] as [number, number], radius: 13, height: 34 },
  { name: 'shade-rock', at: [-92, 104] as [number, number], radius: 24, height: 38, long: 1.4, turn: -0.6 },
  { name: 'south-rock', at: [92, 122] as [number, number], radius: 20, height: 30, long: 1.5, turn: 0.2 },
  { name: 'court-boulder', at: [-116, -66] as [number, number], radius: 6, height: 6, long: 1.4, turn: 0.9 },
  { name: 'low-boulder', at: [-150, 56] as [number, number], radius: 4, height: 4, long: 1.3 },
].map(rock);
