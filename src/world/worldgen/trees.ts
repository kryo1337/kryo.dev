import { hash2, valueNoise } from '../map/noise';
import { terrainHeight } from './arena/shape';

export type TreeBlock = 'log' | 'logBirch' | 'leaves' | 'leavesOrange' | 'leavesPine' | 'leavesPink';

export const GROVES = [
  { x: -28, z: -55, rx: 32, rz: 15 },
  { x: 26, z: 59, rx: 19, rz: 13 },
];
const groveDistance = (x: number, z: number) => Math.min(...GROVES.map((g) => Math.hypot((x - g.x) / g.rx, (z - g.z) / g.rz)));
export const inGrove = (x: number, z: number) => groveDistance(x, z) < 1;

export const BIG_OAKS: [number, number][] = [
  [-64, 6],
  [-25, 51],
  [-110, 7],
  [-119, -101],
  [-27, -147],
  [63, -137],
  [-108, 95],
  [30, 146],
  [136, 81],
  [158, 11],
];
const isBigOak = (x: number, z: number) => BIG_OAKS.some(([bx, bz]) => bx === x && bz === z);

export const OAK_GAP = 10;
export const treeGap = (x: number, z: number) => (isBigOak(x, z) ? OAK_GAP : inGrove(x, z) ? 6 : 4);
export const treePriority = (x: number, z: number) => (isBigOak(x, z) ? 2 : hash2(x * 5 + 17, z * 3 + 41));

export function treeChance(x: number, z: number, forest: number): number {
  if (isBigOak(x, z)) return 1;
  const g = groveDistance(x, z);
  if (g < 1.35) return g < 1 ? 0.6 : 0;
  const clump = (valueNoise(x + 310, z - 170, 14) + valueNoise(x - 90, z + 230, 6)) / 2 - 0.45 + 0.22 * forest;
  return 0.012 + 0.95 * Math.min(1, Math.max(0, clump / 0.08));
}

export const SUN_BEARING = Math.atan2(-28, 40);
const SUN_X = Math.cos(SUN_BEARING);
const SUN_Z = Math.sin(SUN_BEARING);
const SUN_SPOT = { x: 44, z: 2, y: 14, r: 10, reach: 70, wedge: 0.7 };

export function shadesSun(x: number, z: number, top: number, reach: number): boolean {
  const dx = x - SUN_SPOT.x;
  const dz = z - SUN_SPOT.z;
  const d = Math.hypot(dx, dz);
  const off = Math.abs(Math.atan2(dx * SUN_Z - dz * SUN_X, dx * SUN_X + dz * SUN_Z));
  if (d <= SUN_SPOT.r || (d < SUN_SPOT.reach && off < SUN_SPOT.wedge && top - SUN_SPOT.y > 0.05 * d)) return true;
  for (let s = 2; s < 120; s += 2) {
    const ex = Math.round(x - SUN_X * s);
    const ez = Math.round(z - SUN_Z * s);
    if (Math.max(Math.abs(ex), Math.abs(ez)) <= reach && top - terrainHeight(ex, ez) - 1.6 > 0.34 * s) return true;
  }
  return false;
}

const DIAGONALS = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;

export function growTree(tx: number, tz: number, base: number, lift: number, set: (x: number, y: number, z: number, id: TreeBlock) => void) {
  const canopy = (y: number, radius: number, leaf: TreeBlock, trimCorners: boolean) => {
    for (let x = tx - radius; x <= tx + radius; x++) {
      for (let z = tz - radius; z <= tz + radius; z++) {
        if (x === tx && z === tz) continue;
        const corner = Math.abs(x - tx) === radius && Math.abs(z - tz) === radius;
        if (corner && trimCorners) continue;
        if (corner && hash2(x * 7 + y - lift, z * 7) > 0.6) continue;
        set(x, y, z, leaf);
      }
    }
  };
  const blob = (cx: number, cy: number, cz: number, r: number, ry: number) => {
    for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
      for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) {
        for (let z = Math.ceil(cz - r); z <= cz + r; z++) {
          const d = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r) + (y - cy) ** 2 / (ry * ry);
          if (d > 1 || (d > 0.55 && hash2(x * 5 + y, z * 3 - y) > 0.6)) continue;
          set(x, y, z, 'leaves');
        }
      }
    }
  };
  const kind = hash2(tx * 3 + 5, tz * 3 + 1);
  const y0 = base + 1;
  if (isBigOak(tx, tz)) {
    const top = y0 + lift + 7 + Math.floor(hash2(tx * 13, tz * 13) * 2);
    for (let y = y0; y <= top + 1; y++) set(tx, y, tz, 'log');
    const turn = Math.floor(hash2(tx + 1, tz + 8) * 4);
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = DIAGONALS[(turn + k) % 4];
      const cy = top + 1 + (k % 2);
      for (let i = 1; i <= 3; i++) {
        set(tx + dx * i, cy - 3 + i, tz + dz * i, 'log');
        set(tx + dx * i, cy - 4 + i, tz + dz * i, 'leaves');
      }
      blob(tx + dx * 3, cy, tz + dz * 3, 2.6, 1.6);
    }
    blob(tx, top + 2, tz, 3.3, 2.4);
  } else if (inGrove(tx, tz)) {
    const th = lift + 4 + Math.floor(hash2(tx * 11, tz * 11) * 3);
    for (let y = y0; y < y0 + th; y++) set(tx, y, tz, 'log');
    const [dx, dz] = DIAGONALS[Math.floor(hash2(tx + 9, tz + 3) * 4)];
    const top = y0 + th;
    set(tx + dx, top, tz + dz, 'log');
    set(tx - dx, top, tz - dz, 'log');
    set(tx + 2 * dx, top + 1, tz + 2 * dz, 'log');
    set(tx - 2 * dx, top + 1, tz - 2 * dz, 'log');
    for (const s of [-2, -1, 1, 2]) set(tx + s * dx, top - 2 + Math.abs(s), tz + s * dz, 'leavesPink');
    for (let x = tx - 4; x <= tx + 4; x++) {
      for (let z = tz - 4; z <= tz + 4; z++) {
        const d = Math.hypot(x - tx, z - tz) + 0.9 * hash2(x * 3 + 1, z * 3 + 7);
        if (d < 3.6) set(x, top + 1, z, 'leavesPink');
        if (d < 4.4) set(x, top + 2, z, 'leavesPink');
        if (d < 2.8) set(x, top + 3, z, 'leavesPink');
        if (d > 3.2 && d < 4.2 && hash2(x + 5, z - 3) < 0.3) set(x, top, z, 'leavesPink');
      }
    }
  } else if (kind < 0.42) {
    const th = lift + 5 + Math.floor(hash2(tx * 3, tz * 3) * 2);
    const leaf: TreeBlock = hash2(tx, tz + 51) < 0.25 ? 'leavesOrange' : 'leaves';
    for (let y = y0; y < y0 + th; y++) set(tx, y, tz, 'log');
    canopy(y0 + th - 3, 2, leaf, false);
    canopy(y0 + th - 2, 2, leaf, false);
    canopy(y0 + th - 1, 1, leaf, false);
    canopy(y0 + th, 1, leaf, true);
    set(tx, y0 + th, tz, leaf);
  } else if (kind < 0.62) {
    const th = lift + 5 + Math.floor(hash2(tx * 5, tz * 5) * 3);
    for (let y = y0; y < y0 + th; y++) set(tx, y, tz, 'logBirch');
    canopy(y0 + th - 3, 2, 'leaves', true);
    canopy(y0 + th - 2, 2, 'leaves', true);
    canopy(y0 + th - 1, 1, 'leaves', false);
    canopy(y0 + th, 1, 'leaves', true);
    set(tx, y0 + th, tz, 'leaves');
  } else if (kind < 0.78) {
    const th = lift + 7 + Math.floor(hash2(tx * 7, tz * 7) * 3);
    const leaf: TreeBlock = hash2(tx + 4, tz + 51) < 0.2 ? 'leavesOrange' : 'leaves';
    for (let y = y0; y < y0 + th; y++) set(tx, y, tz, 'log');
    canopy(y0 + th - 4, 2, leaf, false);
    canopy(y0 + th - 3, 3, leaf, true);
    canopy(y0 + th - 2, 3, leaf, true);
    canopy(y0 + th - 1, 2, leaf, false);
    canopy(y0 + th, 1, leaf, false);
    set(tx, y0 + th, tz, leaf);
    canopy(y0 + th + 1, 1, leaf, true);
    set(tx, y0 + th + 1, tz, leaf);
  } else {
    const th = lift + 6 + Math.floor(hash2(tx * 9, tz * 9) * 4);
    for (let y = y0; y < y0 + th; y++) set(tx, y, tz, 'log');
    let layer = y0 + 2 + lift;
    let wide = hash2(tx + 2, tz + 7) < 0.5;
    while (layer < y0 + th - 1) {
      canopy(layer, wide ? 2 : 1, 'leavesPine', true);
      wide = !wide;
      layer++;
    }
    canopy(y0 + th - 1, 1, 'leavesPine', true);
    set(tx, y0 + th - 1, tz, 'leavesPine');
    set(tx, y0 + th, tz, 'leavesPine');
    set(tx, y0 + th + 1, tz, 'leavesPine');
  }
}
