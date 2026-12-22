import { BlockId } from './blocks';
import { hash2, valueNoise } from './noise';
import { buildFountain } from './fountain';
import { columnIndex, createVoxels, setVoxel, SIZE_X, SIZE_Z, voxelAt, voxelIndex, X0, Z0 } from './voxels';
import { WORLD_EDITS } from './world-edits';

export interface MachineSpot {
  x: number;
  z: number;
  rotationY: number;
  projectIndex: number;
}

export interface DecorSpot {
  x: number;
  z: number;
  v: number;
  y?: number;
}

export const decorSupportY = (spot: DecorSpot) => Math.ceil(spot.y ?? 1) - 1;

export const MIN = -37;
export const MAX = 37;
const PLAZA = 12;
const MOUNTAIN_EDGE = 16;
const RING_FOOT = 4;

export interface MachineBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const MACHINE_HALF_WIDTH = 0.95;
export const MACHINE_FORWARD = 0.15;
const MACHINE_BACK = -0.55 + MACHINE_FORWARD;
const MACHINE_FRONT = 0.61 + MACHINE_FORWARD;
const MACHINE_BASE_Y = 1;
const MACHINE_TOP_Y = 3.5;
const MACHINE_CELL_COVER = 0.25;

function machineBox(m: MachineSpot): MachineBox {
  const cx = m.x + 0.5;
  const cz = m.z + 0.5;
  const cos = Math.cos(m.rotationY);
  const sin = Math.sin(m.rotationY);
  const xs: number[] = [];
  const zs: number[] = [];
  for (const lx of [-MACHINE_HALF_WIDTH, MACHINE_HALF_WIDTH]) {
    for (const lz of [MACHINE_BACK, MACHINE_FRONT]) {
      xs.push(cx + lx * cos + lz * sin);
      zs.push(cz - lx * sin + lz * cos);
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: MACHINE_BASE_Y,
    maxY: MACHINE_TOP_Y,
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

function coveredCells(min: number, max: number): number[] {
  const out: number[] = [];
  for (let c = Math.floor(min); c < max; c++) {
    if (Math.min(max, c + 1) - Math.max(min, c) >= MACHINE_CELL_COVER) out.push(c);
  }
  return out;
}

const POND = { x: 16.5, z: 17, rx: 3.8, rz: 3 };

const CLEARED_TREES: [number, number][] = [
  [-18, 14],
  [-18, 18],
  [25, -22],
  [14, -18],
];

export const STREAM_GATE = { x: 17, z: -37, level: 6, width: 2.4, flow: 3 };
const STREAM_STEP = 3;

const LAKE = { x: 1, z: -20, rx: 11, rz: 6 };
const LAKE_ARM = { x: 8, z: -15, rx: 5, rz: 1.8 };
const STREAM: [number, number][] = [[18, -43], [STREAM_GATE.x, STREAM_GATE.z], [16, -32], [14, -27], [11, -23]];
const KNOLL = { x: 5.5, z: -18.5, r: 3 };

function lakeShape(x: number, z: number): number {
  const arm = Math.hypot((x - LAKE_ARM.x) / LAKE_ARM.rx, (z - LAKE_ARM.z) / LAKE_ARM.rz);
  return Math.min(arm, Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz)) + 0.4 * (valueNoise(x + 70, z - 30, 4) - 0.5);
}

function inLake(x: number, z: number): boolean {
  return lakeShape(x, z) < 1 && Math.hypot(x - KNOLL.x, z - KNOLL.z) > KNOLL.r + 0.6;
}

function inPond(x: number, z: number): boolean {
  const dx = (x - POND.x) / POND.rx;
  const dz = (z - POND.z) / POND.rz;
  return dx * dx + dz * dz <= 1;
}

export function hillHeight(x: number, z: number): number {
  const d = Math.max(Math.abs(x), Math.abs(z));
  if (d <= PLAZA + 2) return 0;
  if (Math.abs(x) <= 2 && z >= 13 && z <= 18) return 0;
  if (inPond(x, z) || inPond(x + 1, z) || inPond(x - 1, z) || inPond(x, z + 1) || inPond(x, z - 1)) return 0;
  const n = valueNoise(x + 40, z + 40, 8);
  return Math.min(2, Math.max(0, Math.round((n - 0.5) * 5)));
}

export function terrainHeight(x: number, z: number): number {
  const e = MAX - Math.max(Math.abs(x), Math.abs(z));
  if (e >= MOUNTAIN_EDGE) return hillHeight(x, z);
  const rise = MOUNTAIN_EDGE - e;
  const base = rise <= RING_FOOT ? rise : RING_FOOT + (rise - RING_FOOT) * 0.5;
  const n = valueNoise(x, z, 7);
  return Math.max(hillHeight(x, z), Math.min(16, Math.round(base * (0.6 + 0.8 * n))));
}

export type PlantKind = 'tufts' | 'flowers' | 'mushrooms' | 'rocks';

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

export const ROWS_BEFORE_TREES = 506;
export const ROWS_BEFORE_MEADOW = 3067;
export const ROWS_PLANTED = WORLD_EDITS.length;

export const VEG_FREE = new Set(WORLD_EDITS.slice(0, ROWS_BEFORE_TREES).map(([x, , z]) => columnIndex(x, z)));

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

export function buildWorld() {
  const voxels = createVoxels();

  const set = (x: number, y: number, z: number, id: BlockId) => setVoxel(voxels, x, y, z, id);
  const get = (x: number, y: number, z: number) => voxelAt(voxels, x, y, z);
  const has = (x: number, y: number, z: number) => get(x, y, z) !== undefined;

  const heights = new Int8Array(SIZE_X * SIZE_Z);
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      heights[columnIndex(x, z)] = terrainHeight(x, z);
    }
  }
  const shore = new Float32Array(SIZE_X * SIZE_Z).fill(Infinity);
  const lakeCells: [number, number][] = [];
  for (let x = LAKE.x - LAKE.rx - 2; x <= LAKE.x + LAKE.rx + 2; x++) {
    for (let z = LAKE.z - LAKE.rz - 2; z <= LAKE.z + LAKE.rz + 2; z++) {
      if (inLake(x, z)) lakeCells.push([x, z]);
    }
  }
  for (let x = Math.max(MIN + 2, LAKE.x - LAKE.rx - 14); x <= LAKE.x + LAKE.rx + 14; x++) {
    for (let z = Math.max(MIN + 2, LAKE.z - LAKE.rz - 14); z <= LAKE.z + LAKE.rz + 14; z++) {
      if (Math.hypot(x - KNOLL.x, z - KNOLL.z) <= KNOLL.r) continue;
      let d2 = Infinity;
      for (const [lx, lz] of lakeCells) d2 = Math.min(d2, (x - lx) ** 2 + (z - lz) ** 2);
      const d = Math.sqrt(d2);
      const c = columnIndex(x, z);
      shore[c] = d;
      heights[c] = Math.min(heights[c], Math.max(0, Math.floor((d - 2) * 1.2)));
    }
  }
  const streamSamples: [number, number, number][] = [];
  let streamLevel = STREAM_GATE.level;
  for (let i = 0; i < STREAM.length - 1; i++) {
    const [ax, az] = STREAM[i];
    const [bx, bz] = STREAM[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    for (let t = 0; t < len; t += 0.5) {
      const px = ax + ((bx - ax) * t) / len;
      const pz = az + ((bz - az) * t) / len;
      let ground = Infinity;
      for (const o of [0, STREAM_GATE.width + 1, -STREAM_GATE.width - 1]) {
        const ox = Math.round(px + ((bz - az) * o) / len);
        const oz = Math.max(MIN, Math.round(pz - ((bx - ax) * o) / len));
        ground = Math.min(ground, heights[columnIndex(ox, oz)] - 1);
      }
      streamLevel = Math.max(0, Math.min(streamLevel, 3 * Math.floor(ground / 3)));
      streamSamples.push([px, pz, streamLevel]);
    }
  }
  const channel = new Map<number, { level: number; floor: number }>();
  const flowLevel = (q: number, u: number) =>
    Math.max(0, Math.min(q, STREAM_GATE.flow - Math.max(0, (u - STREAM_GATE.z + STREAM_GATE.x) / STREAM_STEP)));
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= -PLAZA - 2; z++) {
      let rd2 = Infinity;
      let q = 0;
      let u = 0;
      for (const [px, pz, level] of streamSamples) {
        const d2 = (x - px) ** 2 + (z - pz) ** 2;
        if (d2 < rd2) {
          rd2 = d2;
          q = level;
          u = pz - px;
        }
      }
      const rd = Math.sqrt(rd2);
      const c = columnIndex(x, z);
      if (rd <= STREAM_GATE.width && !inLake(x, z)) {
        const f = Math.floor(flowLevel(q, z - x));
        channel.set(c, { level: f, floor: f - 1 });
      } else if (rd < 12) {
        const f = flowLevel(q, u);
        heights[c] = Math.min(heights[c], Math.floor((q > STREAM_GATE.flow ? Math.min(q, f + Math.max(0, rd - 4) * 0.6) : f) + 1 + Math.max(0, rd - STREAM_GATE.width - 0.5) * 1.1));
      }
    }
  }
  const sides = (c: number) => [c + 1, c - 1, c + SIZE_Z, c - SIZE_Z];
  const spill = new Map<number, number>();
  for (const [c, cell] of channel) {
    for (const n of sides(c)) {
      if (channel.has(n)) continue;
      const low = Math.min(...sides(n).map((m) => channel.get(m)?.level ?? Infinity));
      if (low < cell.level) spill.set(n, low);
    }
  }
  for (const [n, level] of spill) channel.set(n, { level, floor: level - 1 });
  for (const [c, cell] of channel) {
    for (const n of sides(c)) {
      const next = channel.get(n);
      if (next && next.level < cell.level) cell.floor = Math.min(cell.floor, next.level - 1);
      const x = Math.floor(n / SIZE_Z) + X0;
      const z = (n % SIZE_Z) + Z0;
      if (inLake(x, z) && cell.level > 0) cell.floor = Math.min(cell.floor, -1);
      if (!next && !inLake(x, z)) heights[n] = Math.max(heights[n], cell.level);
    }
  }
  for (const [c, cell] of channel) heights[c] = cell.floor;
  const heightAt = (x: number, z: number) => {
    const c = columnIndex(x, z);
    return c < 0 ? 0 : heights[c];
  };

  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const h = heightAt(x, z);
      const inPlaza = Math.abs(x) <= PLAZA && Math.abs(z) <= PLAZA;

      if (inPlaza) {
        const onEdge = Math.abs(x) === PLAZA || Math.abs(z) === PLAZA;
        set(x, 0, z, onEdge ? 'brick' : 'stone');
        continue;
      }
      if (h === 0 && inPond(x, z)) {
        set(x, -1, z, 'dirt');
        set(x, 0, z, 'water');
        continue;
      }
      const c = columnIndex(x, z);
      const stream = channel.get(c);
      if (stream) {
        for (let y = Math.min(0, stream.floor); y < stream.floor; y++) set(x, y, z, hash2(x * 13 + y, z * 17) < 0.3 ? 'stone' : 'dirt');
        set(x, stream.floor, z, valueNoise(x, z, 3) < 0.5 ? 'stone' : 'dirt');
        if (stream.level === 0 || inLake(x, z)) for (let y = stream.floor + 1; y <= stream.level; y++) set(x, y, z, 'water');
        continue;
      }
      if (inLake(x, z)) {
        const shape = lakeShape(x, z);
        const depth = shape < 0.4 ? 3 : shape < 0.75 ? 2 : 1;
        for (let y = 1 - depth; y <= 0; y++) set(x, y, z, 'water');
        set(x, -depth, z, valueNoise(x, z, 3) < 0.55 ? 'sand' : 'dirt');
        continue;
      }
      set(x, 0, z, h === 0 && shore[c] < 1.5 && valueNoise(x + 11, z - 7, 3) < 0.45 ? 'sand' : 'grass');

      const snowy = h >= 46;
      for (let y = 1; y <= h; y++) {
        if (y === h) {
          set(x, y, z, snowy ? 'snowCap' : 'grass');
        } else {
          set(x, y, z, hash2(x * 13 + y, z * 17) < 0.12 ? 'stone' : 'dirt');
        }
      }
    }
  }

  const USER_TERRAIN: [number, number, number, BlockId | null][] = [
    [-15, 2, 22, 'grass'],
    [-14, 2, 22, 'grass'],
    [-13, 2, 22, 'grass'],
    [-12, 1, 15, null],
    [-12, 1, 16, null],
    [-12, 1, 17, null],
    [-12, 2, 21, 'grass'],
    [-12, 2, 22, 'grass'],
    [-11, 1, -15, null],
    [-11, 1, 15, null],
    [-11, 1, 16, null],
    [-11, 1, 17, 'grass'],
    [-11, 2, 15, null],
    [-11, 2, 20, 'grass'],
    [-11, 2, 21, 'grass'],
    [-11, 2, 22, 'grass'],
    [-10, 1, -15, null],
    [-10, 1, 15, null],
    [-10, 1, 16, null],
    [-10, 1, 17, 'grass'],
    [-10, 1, 18, 'grass'],
    [-10, 2, 15, null],
    [-10, 2, 16, null],
    [-10, 2, 17, null],
    [-10, 2, 18, null],
    [-10, 2, 20, 'grass'],
    [-10, 2, 21, 'grass'],
    [-10, 2, 22, 'grass'],
    [-9, 1, 15, null],
    [-9, 1, 16, null],
    [-9, 1, 17, 'grass'],
    [-9, 1, 18, 'grass'],
    [-9, 2, 15, null],
    [-9, 2, 16, null],
    [-9, 2, 17, null],
    [-9, 2, 18, 'grass'],
    [-9, 2, 20, 'grass'],
    [-9, 2, 21, 'grass'],
    [-9, 2, 22, 'grass'],
    [-8, 1, 15, null],
    [-8, 1, 16, 'grass'],
    [-8, 1, 17, 'grass'],
    [-8, 1, 18, 'grass'],
    [-8, 2, 15, null],
    [-8, 2, 16, null],
    [-8, 2, 17, null],
    [-8, 2, 18, 'grass'],
    [-8, 2, 21, 'grass'],
    [-8, 2, 22, 'grass'],
    [-8, 3, 17, null],
    [-7, 1, 15, null],
    [-7, 1, 16, 'grass'],
    [-7, 1, 17, 'grass'],
    [-7, 1, 18, 'grass'],
    [-7, 2, 15, null],
    [-7, 2, 16, null],
    [-7, 2, 17, null],
    [-7, 2, 18, 'grass'],
    [-7, 2, 21, 'grass'],
    [-7, 2, 22, 'grass'],
    [-6, 1, 15, null],
    [-6, 1, 16, 'grass'],
    [-6, 1, 17, 'grass'],
    [-6, 1, 18, 'grass'],
    [-6, 2, 15, null],
    [-6, 2, 16, null],
    [-6, 2, 17, null],
    [-6, 2, 18, 'grass'],
    [-6, 2, 21, 'grass'],
    [-6, 2, 22, 'grass'],
    [-5, 1, 15, null],
    [-5, 1, 16, 'grass'],
    [-5, 1, 17, 'grass'],
    [-5, 1, 18, 'grass'],
    [-5, 2, 15, null],
    [-5, 2, 16, null],
    [-5, 2, 17, null],
    [-5, 2, 18, 'grass'],
    [-5, 2, 21, 'grass'],
    [-5, 2, 22, 'grass'],
    [-4, 1, 15, null],
    [-4, 1, 16, 'grass'],
    [-4, 1, 17, 'grass'],
    [-4, 1, 18, 'grass'],
    [-4, 2, 15, null],
    [-4, 2, 16, null],
    [-4, 2, 17, null],
    [-4, 2, 18, 'grass'],
    [-4, 2, 22, 'grass'],
    [-3, 1, 15, null],
    [-3, 1, 16, null],
    [-3, 1, 17, 'grass'],
    [-3, 1, 18, 'grass'],
    [-3, 2, 15, null],
    [-3, 2, 16, null],
    [-3, 2, 17, null],
    [-3, 2, 18, 'grass'],
    [-3, 2, 22, 'grass'],
    [-3, 3, 20, null],
    [-2, 1, 17, 'grass'],
    [-2, 1, 18, 'grass'],
    [-1, 1, 18, 'grass'],
    [-1, 2, 18, null],
    [-1, 3, 22, null],
    [0, 1, 17, null],
    [0, 1, 18, 'grass'],
    [1, 1, 18, 'grass'],
    [1, 1, 19, 'grass'],
    [1, 1, 20, 'grass'],
    [1, 2, 19, null],
    [1, 2, 20, null],
    [1, 3, 20, null],
    [2, 1, 18, 'grass'],
    [2, 1, 19, 'grass'],
    [2, 1, 20, 'grass'],
    [2, 1, 21, 'grass'],
    [2, 2, 19, null],
    [2, 2, 20, null],
    [2, 2, 21, null],
    [3, 1, -20, 'grass'],
    [3, 1, 15, null],
    [3, 1, 16, null],
    [3, 1, 17, null],
    [3, 1, 18, 'grass'],
    [3, 1, 19, 'grass'],
    [3, 1, 20, 'grass'],
    [3, 1, 21, 'grass'],
    [3, 2, 15, null],
    [3, 2, 16, null],
    [3, 2, 17, null],
    [3, 2, 18, null],
    [3, 2, 19, null],
    [3, 2, 20, null],
    [3, 2, 21, null],
    [4, 1, -20, 'grass'],
    [4, 1, 15, null],
    [4, 1, 16, null],
    [4, 1, 17, 'grass'],
    [4, 1, 18, 'grass'],
    [4, 1, 19, 'grass'],
    [4, 1, 20, 'grass'],
    [4, 2, 15, null],
    [4, 2, 16, null],
    [4, 2, 17, null],
    [4, 2, 18, null],
    [4, 2, 19, null],
    [4, 2, 20, null],
    [4, 3, 15, null],
    [5, 1, -20, 'grass'],
    [5, 1, -19, 'grass'],
    [5, 1, -18, 'grass'],
    [5, 1, 15, null],
    [5, 1, 16, 'grass'],
    [6, 1, -18, 'grass'],
    [6, 1, -17, 'grass'],
    [6, 1, 15, null],
    [7, 1, -17, 'grass'],
    [7, 1, -16, null],
    [7, 1, -15, null],
    [7, 1, 15, null],
    [8, 1, -16, null],
    [8, 1, -15, null],
    [8, 1, 15, null],
    [8, 1, 16, null],
    [9, 1, -16, null],
    [9, 1, -15, null],
    [9, 1, 15, null],
    [9, 1, 16, null],
    [10, 1, -17, null],
    [10, 1, -16, null],
    [10, 1, -15, null],
    [10, 1, 16, null],
    [10, 1, 17, null],
    [10, 1, 18, null],
    [11, 0, 16, 'grass'],
    [11, 1, 20, 'grass'],
    [11, 1, 21, 'grass'],
    [12, 1, 21, 'grass'],
    [13, 1, 21, 'grass'],
    [15, 1, 5, null],
    [15, 1, 6, null],
    [15, 1, 7, 'grass'],
    [15, 1, 8, 'grass'],
    [15, 1, 9, 'grass'],
    [15, 1, 10, null],
    [15, 1, 11, null],
    [15, 2, 6, null],
    [15, 2, 7, null],
    [15, 2, 8, null],
    [15, 2, 9, null],
    [15, 2, 10, null],
    [16, 1, 6, 'grass'],
    [16, 1, 7, 'grass'],
    [16, 1, 8, 'grass'],
    [16, 1, 9, 'grass'],
    [16, 1, 10, 'grass'],
    [16, 1, 11, null],
    [16, 2, 6, null],
    [16, 2, 7, null],
    [16, 2, 8, null],
    [16, 2, 9, null],
    [16, 2, 10, null],
    [16, 3, 9, null],
    [-21, 1, 2, 'grass'],
    [-21, 1, 3, 'grass'],
    [-21, 1, 4, 'grass'],
    [-21, 1, 5, 'grass'],
    [-21, 1, 6, 'grass'],
    [-21, 1, 7, 'grass'],
    [-21, 1, 8, 'grass'],
    [-21, 1, 9, 'grass'],
    [-20, 1, 5, 'grass'],
    [-20, 1, 6, 'grass'],
    [-20, 1, 7, 'grass'],
    [-20, 1, 8, 'grass'],
    [-11, 1, -15, null],
    [-10, 1, -15, null],
    [4, 2, -21, null],
    [4, 3, -22, null],
    [4, 3, -21, null],
    [4, 4, -21, null],
    [4, 6, -21, null],
    [6, 7, -21, null],
    [9, 1, -15, null],
    [9, 1, 15, null],
    [9, 2, -15, null],
    [9, 2, 15, null],
    [10, 1, -15, null],
    [16, 1, -21, null],
    [17, 1, -21, null],
  ];
  const TERRAIN_IDS = new Set<BlockId>(['grass', 'grassFull', 'dirt', 'stone', 'snowCap']);
  const applyUserTerrain = () => {
    for (const [x, y, z, id] of USER_TERRAIN) {
      if (id === null) {
        setVoxel(voxels, x, y, z, undefined);
      } else {
        set(x, y, z, id);
      }
    }
  };
  applyUserTerrain();
  for (const [x, , z] of USER_TERRAIN) {
    let top = 0;
    for (let y = 30; y >= 1; y--) {
      const b = get(x, y, z);
      if (b !== undefined && TERRAIN_IDS.has(b)) {
        top = y;
        break;
      }
    }
    heights[columnIndex(x, z)] = top;
  }

  buildFountain(set);
  const flowers: DecorSpot[] = [];
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      if (get(x, 1, z) !== 'hedge') continue;
      flowers.push({ x, z, v: Math.floor(hash2(x + 9, z + 4) * 12), y: 1.38 + hash2(x, z) * 0.3 });
    }
  }

  const machines: MachineSpot[] = [
    { x: 0, z: -11, rotationY: 0, projectIndex: 1 },
    { x: -6, z: -11, rotationY: 0, projectIndex: 3 },
    { x: 6, z: -11, rotationY: 0, projectIndex: 2 },
    { x: -11, z: -3, rotationY: Math.PI / 2, projectIndex: 4 },
    { x: -11, z: 3, rotationY: Math.PI / 2, projectIndex: 5 },
    { x: 11, z: -3, rotationY: -Math.PI / 2, projectIndex: 0 },
    { x: 11, z: 3, rotationY: -Math.PI / 2, projectIndex: 6 },
    { x: 0, z: 11, rotationY: Math.PI, projectIndex: 7 },
  ];

  const machineCells = new Set<number>();
  const machineBoxes: MachineBox[] = [];
  for (const m of machines) {
    const box = machineBox(m);
    machineBoxes.push(box);
    for (const cx of coveredCells(box.minX, box.maxX)) {
      for (const cy of coveredCells(box.minY, box.maxY)) {
        for (const cz of coveredCells(box.minZ, box.maxZ)) {
          machineCells.add(voxelIndex(cx, cy, cz));
        }
      }
    }
    const alongX = m.rotationY === 0 || Math.abs(m.rotationY) === Math.PI;
    for (let i = -1; i <= 1; i++) {
      const bx = alongX ? m.x + i : m.x;
      const bz = alongX ? m.z : m.z + i;
      set(bx, 0, bz, 'darkStone');
      const fx = alongX ? bx : bx + (m.rotationY > 0 ? 1 : -1);
      const fz = alongX ? bz + (m.rotationY === 0 ? 1 : -1) : bz;
      set(fx, 0, fz, i ? 'chiseled' : 'clayTile');
    }
  }

  const USER_RUIN: [number, number, number, BlockId][] = [
    [-12, 1, -12, 'slabBrick'],
    [-12, 2, -12, 'glowstone'],
    [-11, 1, -12, 'stairBrickEI'],
    [-12, 1, -11, 'stairBrickSI'],
    [-12, 1, -10, 'slabBrickTop'],
    [-10, 1, -12, 'slabBrickTop'],
    [-12, 2, -10, 'fenceBrick'],
    [-12, 3, -10, 'slabBrick'],
    [-12, 3, -11, 'stairBrickN'],
    [-12, 3, -12, 'slabBrickTop'],
    [-11, 3, -12, 'stairBrickW'],
    [-10, 2, -12, 'fenceBrick'],
    [-10, 3, -12, 'slabBrick'],
    [-13, 1, -13, 'slabBrickTop'],
    [-13, 2, -13, 'fenceBrick'],
    [-13, 1, -12, 'stairBrickNI'],
    [-13, 3, -12, 'stairBrickN'],
    [-13, 3, -13, 'slabBrick'],
    [-12, 3, -13, 'stairBrickW'],
    [-12, 1, -13, 'stairBrickWI'],
    [-12, 4, -12, 'slabBrick'],
    [-11, 1, -13, 'leavesPine'],
    [-13, 1, -11, 'leavesPine'],
  ];
  const USER_EDGE: [number, number, number, BlockId][] = [
    [-12, 1, -2, 'stairBrickSI'],
    [-12, 1, -1, 'stairBrickS'],
    [-12, 1, 0, 'slabBrickTop'],
    [-12, 1, 1, 'stairBrickN'],
    [-12, 1, 2, 'stairBrickNI'],
    [-12, 2, -2, 'fenceBrick'],
    [-12, 2, 0, 'glowstone'],
    [-12, 2, 2, 'fenceBrick'],
    [-12, 3, -2, 'stairBrickS'],
    [-12, 3, -1, 'stairBrickSI'],
    [-12, 3, 0, 'slabBrick'],
    [-12, 3, 1, 'stairBrickNI'],
    [-12, 3, 2, 'stairBrickN'],
    [-12, 4, 0, 'slabBrick'],
  ];
  const STAIR_CW: Record<string, string> = { N: 'W', W: 'S', S: 'E', E: 'N' };
  const rotateStair = (id: BlockId): BlockId => {
    const m = /^stairBrick([NSEW])(I?)$/.exec(id);
    return m ? (`stairBrick${STAIR_CW[m[1]]}${m[2]}` as BlockId) : id;
  };
  for (let k = 0; k < 4; k++) {
    for (const [bx, by, bz, bid] of [...USER_RUIN, ...USER_EDGE]) {
      let x = bx;
      let z = bz;
      let id = bid;
      for (let r = 0; r < k; r++) {
        const nx = z;
        z = -x;
        x = nx;
        id = rotateStair(id);
      }
      set(x, by, z, id);
    }
  }

  const isClearGrass = (x: number, z: number) =>
    heightAt(x, z) === 0 &&
    get(x, 0, z) === 'grass' &&
    !has(x, 1, z);

  const avoid = new Set([...VEG_FREE, ...USER_TERRAIN.map(([x, , z]) => columnIndex(x, z))]);
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const h = heightAt(x, z);
      if (h > 0 && h < 8 && !avoid.has(columnIndex(x, z)) && get(x, h, z) === 'grass' && !has(x, h + 1, z) && hash2(x * 19, z * 23 + h) < 0.025) {
        set(x, h + 1, z, 'leaves');
      }
      if (!isClearGrass(x, z) || inPond(x, z)) continue;
      if (Math.abs(x) <= PLAZA + 2 && Math.abs(z) <= PLAZA + 2) continue;
      const r = hash2(x * 23 + 5, z * 29 + 3);
      if (r < 0.006) {
        if (avoid.has(columnIndex(x, z))) continue;
        set(x, 1, z, 'leaves');
        if (hash2(x, z + 77) < 0.5 && isClearGrass(x + 1, z) && !avoid.has(columnIndex(x + 1, z))) set(x + 1, 1, z, 'leaves');
      } else if (r > 0.994 && heightAt(x + 3, z) + heightAt(x - 3, z) + heightAt(x, z + 3) + heightAt(x, z - 3) > 0) {
        set(x, 1, z, 'stone');
        if (hash2(x + 5, z) < 0.5 && isClearGrass(x + 1, z)) set(x + 1, 1, z, 'stone');
        if (hash2(x + 6, z) < 0.3) set(x, 2, z, 'stone');
      }
    }
  }

  const groundFor = (x: number, z: number): number | null => {
    const h = heightAt(x, z);
    if (h === 0) return isClearGrass(x, z) && !inPond(x, z) ? 0 : null;
    if (h > 6) return null;
    return get(x, h, z) === 'grass' && !has(x, h + 1, z) ? h : null;
  };

  const spots: [number, number, number, number][] = [];
  for (let px = MIN; px <= MAX; px++) {
    for (let pz = MIN; pz <= MAX; pz++) {
      if (hash2(px + 13, pz + 29) >= treeChance(px, pz, -0.3)) continue;
      if (px < 0 && pz < -14 && -px < (-4 - pz) * 1.2) continue;
      const base = groundFor(px, pz);
      if (base === null || CLEARED_TREES.some(([x, z]) => x === px && z === pz)) continue;
      let clear = true;
      for (let x = px - 1; x <= px + 1 && clear; x++) {
        for (let z = pz - 1; z <= pz + 1 && clear; z++) {
          const g = groundFor(x, z);
          if (g === null || Math.abs(g - base) > 1) clear = false;
          if (Math.abs(x) <= 2 && z >= 13 && z <= 18) clear = false;
          if (Math.abs(x) <= PLAZA + 2 && Math.abs(z) <= PLAZA + 2) clear = false;
        }
      }
      let top = 0;
      growTree(px, pz, base, 0, (x, y, z) => {
        top = Math.max(top, y);
        if (Math.max(Math.abs(x), Math.abs(z)) > MAX || avoid.has(columnIndex(x, z))) clear = false;
      });
      if (clear && !shadesSun(px, pz, top, PLAZA)) spots.push([treePriority(px, pz), px, pz, base]);
    }
  }
  spots.sort((a, b) => b[0] - a[0]);
  const trees: { x: number; z: number }[] = [];
  for (const [, px, pz, base] of spots) {
    if (trees.some((t) => Math.max(Math.abs(t.x - px), Math.abs(t.z - pz)) < 5)) continue;
    growTree(px, pz, base, 0, (x, y, z, id) => {
      if (id === 'log' || id === 'logBirch' || !has(x, y, z)) set(x, y, z, id);
    });
    trees.push({ x: px, z: pz });
  }

  applyUserTerrain();
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      for (let y = 0; y <= heightAt(x, z); y++) {
        const above = get(x, y + 1, z);
        if (get(x, y, z) === 'grass' && above !== undefined && TERRAIN_IDS.has(above)) set(x, y, z, 'dirt');
      }
    }
  }

  const tufts: DecorSpot[] = [];
  const mushrooms: DecorSpot[] = [];
  const rocks: DecorSpot[] = [];
  const decor = { tufts, mushrooms, rocks, flowers };
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const r = hash2(x * 3 + 7, z * 5 + 11);
      const h = heightAt(x, z);
      const meadow = valueNoise(x + 100, z - 100, 9);
      const flowerKind = () => Math.floor(hash2(x + 3, z + 8) * 12);
      const tuftChance = 0.15 + valueNoise(x, z, 6) * 0.3;
      const flowerChance = meadow > 0.62 || shore[columnIndex(x, z)] < 3.5 ? 0.35 : 0.05;
      if (h > 0) {
        if (get(x, h, z) !== 'grass' || has(x, h + 1, z)) continue;
        if (h > 3) {
          const plant = plantAt(x, z, false);
          if (plant) decor[plant[0]].push({ x, z, v: plant[1], y: h + 1 });
        } else if (r < tuftChance) {
          tufts.push({ x, z, v: Math.floor(hash2(x, z) * 3), y: h + 1 });
        } else if (r < tuftChance + flowerChance) {
          flowers.push({ x, z, v: flowerKind(), y: h + 1 });
        }
        continue;
      }
      if (!isClearGrass(x, z) || inPond(x, z)) continue;
      if (r < tuftChance) {
        tufts.push({ x, z, v: Math.floor(hash2(x, z) * 3) });
      } else if (r < tuftChance + flowerChance) {
        flowers.push({ x, z, v: flowerKind() });
      } else if (r > 0.988) {
        rocks.push({ x, z, v: 0 });
      }
    }
  }
  const shroomKeys = new Set<number>();
  for (const t of trees) {
    for (let x = t.x - 2; x <= t.x + 2; x++) {
      for (let z = t.z - 2; z <= t.z + 2; z++) {
        if (!isClearGrass(x, z) || inPond(x, z) || shroomKeys.has(columnIndex(x, z))) continue;
        if (hash2(x * 11 + 3, z * 13 + 17) < 0.18) {
          shroomKeys.add(columnIndex(x, z));
          mushrooms.push({ x, z, v: hash2(x, z + 1) < 0.5 ? 0 : 1 });
        }
      }
    }
  }

  const decorCells = new Set<number>();
  for (const spots of Object.values(decor)) {
    for (const spot of spots) {
      const support = decorSupportY(spot);
      decorCells.add(voxelIndex(spot.x, support, spot.z));
      decorCells.add(voxelIndex(spot.x, support + 1, spot.z));
    }
  }

  return { voxels, machines, machineCells, machineBoxes, decor, decorCells };
}
