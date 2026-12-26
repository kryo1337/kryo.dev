import type { PlantKind } from '../map/layout';
import { hash2, valueNoise } from '../map/noise';

export function plantAt(x: number, z: number, shade: boolean): [PlantKind, number] | null {
  const r = hash2(x * 3 + 7, z * 5 + 11);
  const tufts = 0.04 + 0.26 * Math.min(1, Math.max(0, (valueNoise(x - 50, z + 70, 5) - 0.3) / 0.4));
  if (r < tufts) return ['tufts', Math.floor(hash2(x, z) * 3)];
  const gx = Math.floor(x / 8);
  const gz = Math.floor(z / 8);
  const patch =
    hash2(gx * 5 + 1, gz * 7 + 2) < 0.2 &&
    Math.hypot(x - gx * 8 - 2 - hash2(gx, gz + 3) * 4, z - gz * 8 - 2 - hash2(gz, gx + 5) * 4) < 2.8;
  if (r < tufts + (patch ? 0.4 : 0.004)) return ['flowers', Math.floor(hash2(gx + 3, gz + 8) * 12)];
  if (shade && r > 0.965) return ['mushrooms', hash2(x, z + 1) < 0.5 ? 0 : 1];
  if (r > 0.996) return ['rocks', 0];
  return null;
}

export function meadowAt(x: number, z: number): [PlantKind, number] | null {
  const r = hash2(x * 7 + 19, z * 11 + 5);
  const tufts = 0.08 + 0.3 * valueNoise(x + 20, z - 60, 6);
  if (r < tufts) return ['tufts', Math.floor(hash2(x + 6, z) * 3)];
  const patch = valueNoise(x - 130, z + 45, 6);
  if (r < tufts + (patch > 0.6 ? 0.34 : 0.05)) return ['flowers', Math.floor(hash2(Math.floor(x / 6) + 11, Math.floor(z / 6) - 7) * 12)];
  if (r > 0.975) return ['mushrooms', hash2(x, z + 1) < 0.5 ? 0 : 1];
  return null;
}
