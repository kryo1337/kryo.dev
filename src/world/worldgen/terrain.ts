import { BlockId, CODES, LIQUID_KIND } from '../map/blocks';
import { settleFluids } from '../map/fluids';
import { DecorSpot, PlantKind, SEA_LEVEL } from '../map/layout';
import { hash2, valueNoise } from '../map/noise';
import { columnIndex, SIZE_X, SIZE_Y, SIZE_Z, Voxels, X0, Y0, Z0 } from '../map/voxels';
import { MAX, MIN, STREAM_GATE, terrainHeight } from './arena/shape';
import { VEG_FREE } from './edits';
import { plantAt } from './plants';
import { growTree, OAK_GAP, shadesSun, SUN_BEARING, treeChance, treeGap, treePriority } from './trees';

const WORLD_MAX = X0 + SIZE_X - 1;
export const OPEN_SEA = 6;
const TERRAIN_CHUNK = 16;
const LAVA_BEARING = Math.atan2(28, -40);

const CHUNKS = SIZE_X / TERRAIN_CHUNK;
const TOP = Y0 + SIZE_Y - 1;
const BLEND = 14;
const NONE = -128;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function noise(x: number, z: number, scale: number, seed: number): number {
  const c = Math.cos(seed * 1.7);
  const s = Math.sin(seed * 1.7);
  return valueNoise(x * c - z * s + seed * 173, x * s + z * c - seed * 91, scale);
}

function fbm(x: number, z: number, scale: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, z, scale, seed + i * 7) * amp;
    norm += amp;
    amp *= 0.5;
    scale *= 0.5;
  }
  return sum / norm;
}

function angleDelta(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

function terrace(h: number, step: number): number {
  const f = h / step;
  const i = Math.floor(f);
  return (i + smooth(0.5, 1, f - i)) * step;
}

const RING = MAX - MIN + 1;
const EDGE = new Int8Array(RING * RING);
for (let x = MIN; x <= MAX; x++) {
  for (let z = MIN; z <= MAX; z++) EDGE[(x - MIN) * RING + z - MIN] = terrainHeight(x, z);
}

const ringEdge = (x: number, z: number) =>
  EDGE[(Math.min(MAX, Math.max(MIN, x)) - MIN) * RING + Math.min(MAX, Math.max(MIN, z)) - MIN];

function crest(x: number, z: number): number {
  let top = 0;
  for (let k = -4; k <= 4; k += 2) {
    top = Math.max(top, ringEdge(Math.abs(z) > MAX ? x + k : x, Math.abs(x) > MAX ? z + k : z));
  }
  return top;
}

const ringBlend = (x: number, z: number) => smooth(0, BLEND, Math.max(Math.abs(x), Math.abs(z)) - MAX);

const VOLCANO = { x: Math.round(100 * Math.cos(LAVA_BEARING)), z: Math.round(100 * Math.sin(LAVA_BEARING)), r: 48, h: 70 };

const MASSIFS = [{ x: -112, z: -92, r: 52 }];

let inland = 0;
let volcanic = 0;

function seaFloor(x: number, z: number, cheb: number, off: number): number {
  const deep = Math.max(smooth(0, 26, off), smooth(176, 199, cheb));
  let floor = -1 - 5 * deep + 1.6 * (noise(x, z, 9, 27) - 0.5);
  const edge = smooth(WORLD_MAX - OPEN_SEA - 10, WORLD_MAX - OPEN_SEA - 2, cheb);
  floor = floor * (1 - edge) + Math.min(floor, -4) * edge;
  if (off > 4 && off < 34 && cheb < 182) {
    const isle =
      (noise(x, z, 13, 31) - 0.7) * 60 * smooth(0.55, 0.7, noise(x, z, 70, 32)) * smooth(4, 10, off) * (1 - smooth(24, 34, off)) * (1 - smooth(172, 182, cheb)) - 3;
    if (isle > floor) floor = isle;
  }
  return floor;
}

function volcano(x: number, z: number): number {
  const d = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) * (0.86 + 0.28 * noise(x, z, 9, 41));
  if (d >= VOLCANO.r) return 0;
  const t = 1 - d / VOLCANO.r;
  let h = VOLCANO.h * Math.pow(t, 1.6);
  if (d < 6) h -= (6 - d) * 1.4;
  return terrace(h, 2);
}

function baseHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const cheb = Math.max(Math.abs(x), Math.abs(z));
  const delta = angleDelta(Math.atan2(z, x), SUN_BEARING);
  const bay = 1 - smooth(0.22, 0.62, delta);
  const calm = 1 - smooth(0.25, 0.5, delta);
  const open = 1 - calm;
  const coast = 166 + 52 * (fbm(x, z, 62, 21) - 0.5) + 16 * (noise(x, z, 19, 22) - 0.5) - 62 * bay;
  inland = Math.min(coast - (0.6 * r + 0.4 * cheb), 184 - cheb);
  volcanic = 0;
  if (inland < 0) return seaFloor(x, z, cheb, -inland);
  const land = 9 + (7 * smooth(0.3, 0.75, fbm(x, z, 64, 1)) + 4 * fbm(x, z, 26, 2, 2)) * (1 - 0.8 * calm);
  let range = smooth(0.4, 0.6, fbm(x, z, 105, 3, 2));
  for (const m of MASSIFS) range = Math.max(range, 1 - smooth(m.r * 0.4, m.r, Math.hypot(x - m.x, z - m.z)));
  const mask = range * smooth(50, 90, r) * open * smooth(12, 45, inland);
  let mountain = land;
  if (mask > 0) {
    const ridge = 1 - Math.abs(2 * fbm(x, z, 70, 4) - 1);
    const peak = mask * (6 + 50 * ridge * ridge + 14 * (fbm(x, z, 34, 5, 2) - 0.5));
    mountain += terrace(peak, 7) * smooth(0, 0.35, mask) + peak * (1 - smooth(0, 0.35, mask));
  }
  volcanic = volcano(x, z);
  mountain = Math.max(mountain, 6 + volcanic);
  const d = cheb - MAX;
  const hold = 1 - smooth(40 + 20 * open, 60 + 20 * open, d);
  const far = hold > 0 ? Math.max(mountain, (crest(x, z) - 1) * hold) : mountain;
  const edge = ringEdge(x, z);
  const inner = edge + (far - edge) * ringBlend(x, z);
  const beach = 2 + 4 * noise(x, z, 9, 25);
  const ramp = 16 + 30 * noise(x, z, 30, 26);
  return Math.min(TOP - 11, 1 + (inner - 1) * smooth(0, ramp, inland - beach));
}

export const BEACH = 1;
const SHORE = 2;
export const ROCK = 4;
const CHANNEL = 8;
const FLOW = 16;

const COLUMNS = SIZE_X * SIZE_Z;

export const SURFACE = new Int8Array(COLUMNS);
export const LIQUID = new Int8Array(COLUMNS).fill(NONE);
export const PLANTS: Record<PlantKind, DecorSpot[]> = { tufts: [], flowers: [], mushrooms: [], rocks: [] };

export const flags = new Uint8Array(COLUMNS);
const lava = new Uint8Array(COLUMNS);
const riverDist = new Float32Array(COLUMNS);
const riverLevel = new Int8Array(COLUMNS);
const riverWidth = new Float32Array(COLUMNS);
const riverFlow = new Int8Array(COLUMNS);

interface Lake {
  x: number;
  z: number;
  r: number;
  stretch: number;
  angle: number;
  level: number;
}

const LAKES: Lake[] = [
  { x: -128, z: 16, r: 15, stretch: 1.5, angle: 1.2, level: 0 },
  { x: 14, z: -104, r: 8, stretch: 1.3, angle: 0.3, level: 0 },
  { x: 92, z: 18, r: 10, stretch: 1.6, angle: 2.2, level: 0 },
  { x: 36, z: 84, r: 11, stretch: 1.8, angle: 0.4, level: 0 },
  { x: -72, z: -18, r: 4.5, stretch: 1.2, angle: 0.8, level: 0 },
  { x: 66, z: -44, r: 4, stretch: 1.3, angle: 2.5, level: 0 },
  { x: -96, z: -32, r: 6, stretch: 1.6, angle: 0.6, level: 0 },
];

const RIVERS: { lake?: number; drop?: number; floor?: number; width?: number; flow?: boolean; points: [number, number][] }[] = [
  { points: [[-86, -92], [-104, -70], [-126, -58], [-142, -36], [-160, -28], [-190, -18]] },
  { lake: 1, points: [[14, -104], [34, -112], [54, -102], [72, -92], [90, -84], [110, -82], [140, -84]] },
  { points: [[-6, 96], [6, 116], [-6, 136], [10, 152], [4, 172], [10, 196]] },
  { drop: 10, floor: STREAM_GATE.level, width: STREAM_GATE.width, flow: true, points: [[32, -81], [31, -70], [28, -60], [23, -50], [18, -43], [STREAM_GATE.x, STREAM_GATE.z]] },
];

const RIVER_REACH = 30;

const LAVA_PATHS: [number, number][][] = [
  [[-70, 55], [-64, 54], [-58, 52], [-52, 51], [-46, 49], [-40, 48]],
  [[-62, 54], [-57, 57], [-51, 56], [-45, 52], [-41, 49]],
];
const lavaDist = new Float32Array(COLUMNS);
const lavaFloor = new Int8Array(COLUMNS);

function planLava(points: [number, number][]) {
  const path = riverPath(points, 0);
  const start = columnIndex(Math.round(points[0][0]), Math.round(points[0][1]));
  let floor = lavaDist[start] < Infinity ? lavaFloor[start] : LAVA_SOURCE.y - 1;
  path.forEach(([px, pz], i) => {
    let ground = Infinity;
    for (const [ox, oz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      ground = Math.min(ground, Math.round(baseHeight(Math.round(px) + ox, Math.round(pz) + oz)));
    }
    if (i > 0) floor = Math.min(floor, ground - 2);
    for (let x = Math.floor(px - 3); x <= px + 3; x++) {
      for (let z = Math.floor(pz - 3); z <= pz + 3; z++) {
        const c = columnIndex(x, z);
        const d = Math.hypot(x - px, z - pz);
        if (d >= lavaDist[c] || (i === 0 && (x - px) * (path[1][0] - px) + (z - pz) * (path[1][1] - pz) < -0.5)) continue;
        lavaDist[c] = d;
        lavaFloor[c] = floor;
      }
    }
  });
}

const TRAILS: [number, number][][] = [
  [[4, -40], [10, -47], [5, -54], [9, -61]],
  [[40, -22], [50, -30], [61, -27], [71, -34], [84, -30], [96, -40]],
  [[-10, 40], [-19, 47], [-11, 55], [-21, 62], [-19, 69], [-25, 74], [-30, 77], [-32, 81], [-29, 86], [-21, 89], [-13, 91], [-8, 93]],
  [[-40, -2], [-48, -8], [-56, -4], [-63, -10], [-67, -14]],
  [[-32, 40], [-36, 43], [-37, 46]],
];
const TRAIL_REACH = 5;
const trailDist = new Float32Array(COLUMNS);

function planTrail(points: [number, number][], seed: number) {
  for (const [px, pz] of riverPath(points, seed)) {
    for (let x = Math.floor(px - TRAIL_REACH); x <= px + TRAIL_REACH; x++) {
      for (let z = Math.floor(pz - TRAIL_REACH); z <= pz + TRAIL_REACH; z++) {
        const c = columnIndex(x, z);
        trailDist[c] = Math.min(trailDist[c], Math.hypot(x - px, z - pz));
      }
    }
  }
}

function lakeShape(l: Lake, x: number, z: number): number {
  const c = Math.cos(l.angle);
  const s = Math.sin(l.angle);
  const u = ((x - l.x) * c + (z - l.z) * s) / Math.sqrt(l.stretch);
  const v = (-(x - l.x) * s + (z - l.z) * c) * Math.sqrt(l.stretch);
  return Math.hypot(u, v) / l.r + 0.55 * (fbm(x, z, 9, 60 + l.r, 2) - 0.5);
}

function planLake(l: Lake) {
  let rim = Infinity;
  const span = Math.ceil(l.r * 2.4);
  for (let x = Math.floor(l.x) - span; x <= l.x + span; x++) {
    for (let z = Math.floor(l.z) - span; z <= l.z + span; z++) {
      const d = lakeShape(l, x, z);
      if (d >= 1 && d < 1 + 2 / l.r) rim = Math.min(rim, Math.round(baseHeight(x, z)));
    }
  }
  l.level = rim - 1;
}

function riverPath(points: [number, number][], seed: number): [number, number][] {
  const dense: [number, number][] = [];
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  dense.push(points[points.length - 1]);
  const path: [number, number][] = [dense[0]];
  let carry = 0;
  for (let i = 1; i < dense.length; i++) {
    const [ax, az] = dense[i - 1];
    const [bx, bz] = dense[i];
    const len = Math.hypot(bx - ax, bz - az);
    let t = 1 - carry;
    while (t <= len) {
      path.push([ax + ((bx - ax) * t) / len, az + ((bz - az) * t) / len]);
      t += 1;
    }
    carry = len - (t - 1);
  }
  return path.map(([x, z], i) => {
    const [ax, az] = path[Math.max(0, i - 1)];
    const [bx, bz] = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const wiggle = 9 * (valueNoise(i, seed * 37, 22) - 0.5) * smooth(0, 12, i) * smooth(0, 12, path.length - 1 - i);
    return seed ? [x - ((bz - az) / len) * wiggle, z + ((bx - ax) / len) * wiggle] : [x, z];
  });
}

const riverSamples: number[] = [];
const flowSteps: [number, number][] = [];
const FLOW_RAMP = 4;

function planRiver(river: (typeof RIVERS)[number], index: number) {
  const path = riverPath(river.points, index + 1);
  let level = river.lake === undefined ? Infinity : LAKES[river.lake].level;
  const drop = river.drop ?? 3;
  const floor = river.floor ?? SEA_LEVEL;
  let first = NaN;
  let flow = Infinity;
  let since = 0;
  path.forEach(([px, pz], i) => {
    const width = river.width ?? 1.3 + (2.4 * i) / path.length;
    const [ax, az] = path[Math.max(0, i - 1)];
    const [bx, bz] = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = -(bz - az) / len;
    const nz = (bx - ax) / len;
    let ground = Infinity;
    for (const o of [0, width + 3, -width - 3]) ground = Math.min(ground, Math.round(baseHeight(Math.round(px + nx * o), Math.round(pz + nz * o))) - 1);
    level = Math.max(floor, Math.min(level, ground));
    if (Number.isNaN(first)) first = level;
    const q = level === first ? level : Math.max(floor, drop * Math.floor(level / drop));
    const flowing = river.flow && level !== first;
    if (flowing && q < flow) {
      flow = q;
      since = 0;
    } else if (flowing && ++since >= FLOW_RAMP) {
      flow--;
      since = 0;
    }
    riverSamples.push(px, pz, q, width, flowing ? flow : NONE);
    if (flowing) flowSteps.push([pz - px, flow]);
  });
}

function flowAt(u: number): number {
  let best = flowSteps[0];
  for (const s of flowSteps) if (Math.abs(s[0] - u) < Math.abs(best[0] - u)) best = s;
  return best[1];
}

function stampRivers(x0: number, z0: number) {
  const x1 = x0 + TERRAIN_CHUNK - 1;
  const z1 = z0 + TERRAIN_CHUNK - 1;
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) riverDist[columnIndex(x, z)] = Infinity;
  }
  for (let i = 0; i < riverSamples.length; i += 5) {
    const px = riverSamples[i];
    const pz = riverSamples[i + 1];
    for (let x = Math.max(x0, Math.floor(px - RIVER_REACH)); x <= Math.min(x1, px + RIVER_REACH); x++) {
      for (let z = Math.max(z0, Math.floor(pz - RIVER_REACH)); z <= Math.min(z1, pz + RIVER_REACH); z++) {
        const c = columnIndex(x, z);
        const d = Math.hypot(x - px, z - pz);
        if (d >= riverDist[c]) continue;
        riverDist[c] = d;
        riverLevel[c] = riverSamples[i + 2];
        riverWidth[c] = riverSamples[i + 3];
        riverFlow[c] = riverSamples[i + 4];
      }
    }
  }
}

const inArena = (x: number, z: number) => Math.abs(x) <= MAX && Math.abs(z) <= MAX;

export const ROW_ORDER: number[] = Array.from({ length: CHUNKS * CHUNKS }, (_, i) => i);

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export const LAVA_SOURCE = { x: -70, y: 47, z: 55 };

const LAVA_SPREAD = 3;
const LAVA_SEARCH = 2;

function pourLava() {
  const src = columnIndex(LAVA_SOURCE.x, LAVA_SOURCE.z);
  SURFACE[src] = LAVA_SOURCE.y - 1;
  const best = new Map<number, number>();
  const queue: [number, number, number, number][] = [[LAVA_SOURCE.x, LAVA_SOURCE.z, LAVA_SOURCE.y, LAVA_SPREAD + 1]];
  let low: [number, number, number] = [LAVA_SOURCE.x, LAVA_SOURCE.z, LAVA_SOURCE.y];
  const open = (x: number, z: number, y: number) => !inArena(x, z) && columnIndex(x, z) >= 0 && SURFACE[columnIndex(x, z)] < y;
  const dropDistance = (x: number, z: number, y: number, from: number) => {
    let ring: [number, number][] = [[x, z]];
    const seen = new Set([columnIndex(x, z), from]);
    for (let k = 0; k <= LAVA_SEARCH; k++) {
      const next: [number, number][] = [];
      for (const [px, pz] of ring) {
        if (SURFACE[columnIndex(px, pz)] < y - 1) return k;
        if (k === LAVA_SEARCH) continue;
        for (const [dx, dz] of NEIGHBOURS) {
          const n = columnIndex(px + dx, pz + dz);
          if (seen.has(n) || !open(px + dx, pz + dz, y)) continue;
          seen.add(n);
          next.push([px + dx, pz + dz]);
        }
      }
      ring = next;
    }
    return Infinity;
  };
  while (queue.length) {
    const [x, z, y, strength] = queue.shift()!;
    const c = columnIndex(x, z);
    const key = c * 128 + y;
    if ((best.get(key) ?? 0) >= strength) continue;
    best.set(key, strength);
    lava[c] = 1;
    LIQUID[c] = Math.max(LIQUID[c], y);
    if (y !== LAVA_SOURCE.y || SURFACE[c] !== y - 1) flags[c] |= FLOW;
    if (SURFACE[c] < y - 1) {
      queue.push([x, z, SURFACE[c] + 1, LAVA_SPREAD + 1]);
      continue;
    }
    if (y < low[2]) low = [x, z, y];
    const dirs = NEIGHBOURS.filter(([dx, dz]) => open(x + dx, z + dz, y)).map(
      ([dx, dz]) => [dx, dz, dropDistance(x + dx, z + dz, y, c)] as const
    );
    const nearest = Math.min(...dirs.map((d) => d[2]));
    for (const [dx, dz, dist] of dirs) {
      const next = flags[columnIndex(x + dx, z + dz)] & CHANNEL ? strength : strength - 1;
      if (dist <= nearest + 1 && next > 0) queue.push([x + dx, z + dz, y, next]);
    }
  }
  const [px, pz, py] = low;
  const pool = new Set<number>();
  for (let x = px - 4; x <= px + 4; x++) {
    for (let z = pz - 4; z <= pz + 4; z++) {
      const c = columnIndex(x, z);
      if (Math.hypot(x - px, z - pz) * (0.8 + 0.4 * noise(x, z, 3, 44)) > 3.2 || SURFACE[c] < py - 1) continue;
      SURFACE[c] = py - 2;
      LIQUID[c] = py;
      lava[c] = 1;
      flags[c] &= ~FLOW;
      pool.add(c);
    }
  }
  for (const p of pool) {
    for (const c of [p + SIZE_Z, p - SIZE_Z, p + 1, p - 1]) {
      if (pool.has(c) || !(flags[c] & FLOW) || LIQUID[c] <= py) continue;
      SURFACE[c] = py - 1;
      LIQUID[c] = py;
    }
  }
  const bed = new Set([...pool, ...[...best.keys()].map((k) => Math.floor(k / 128))]);
  for (const at of bed) {
    for (const c of [at + SIZE_Z, at - SIZE_Z, at + 1, at - 1]) {
      const sides = [c + SIZE_Z, c - SIZE_Z, c + 1, c - 1].filter((n) => lava[n]);
      if (lava[c] || !(sides.length >= 3 || (lava[c + SIZE_Z] && lava[c - SIZE_Z]) || (lava[c + 1] && lava[c - 1]))) continue;
      lava[c] = 1;
      LIQUID[c] = Math.min(...sides.map((n) => LIQUID[n]));
      SURFACE[c] = Math.min(SURFACE[c], LIQUID[c] - 1);
      flags[c] |= FLOW;
    }
  }
  const between = (c: number) => [SIZE_Z, 1].some((s) => [1, 2, 3, 4].some((k) => lava[c + k * s]) && [1, 2, 3, 4].some((k) => lava[c - k * s]));
  for (const at of bed) {
    const rim = LIQUID[at] + (pool.has(at) ? 1 : 0) + 2 * Math.max(0, LIQUID[at] - 16);
    for (let dx = -3; dx <= 3; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        const c = at + dx * SIZE_Z + dz;
        if (lava[c]) continue;
        if (!between(c)) SURFACE[c] = Math.min(SURFACE[c], rim + Math.max(Math.abs(dx), Math.abs(dz)));
        else if (lavaDist[c] < 2.5 + 0.8 * noise(Math.floor(c / SIZE_Z) + X0, (c % SIZE_Z) + Z0, 4, 45)) SURFACE[c] = Math.max(SURFACE[c], lavaFloor[c] + 1);
      }
    }
  }
}

const SETTLE_SLICE = SIZE_Z * 50;

function* settleLiquids(): Generator<TerrainStep, void> {
  const levels = LIQUID.slice();
  const steps = [SIZE_Z, -SIZE_Z, 1, -1];
  const inside = (c: number, k: number) => {
    const z = c % SIZE_Z;
    return k === 0 ? c < COLUMNS - SIZE_Z : k === 1 ? c >= SIZE_Z : k === 2 ? z < SIZE_Z - 1 : z > 0;
  };
  for (let c = 0; c < COLUMNS; c++) {
    if (c % SETTLE_SLICE === 0) yield { chunk: -1, stage: 'liquids' };
    if (levels[c] === NONE) continue;
    for (let k = 0; k < 4; k++) {
      const n = c + steps[k];
      if (inside(c, k) && levels[n] > LIQUID[c] && lava[n] === lava[c]) LIQUID[c] = levels[n];
    }
  }
  for (let c = 0; c < COLUMNS; c++) {
    if (c % SETTLE_SLICE === 0) yield { chunk: -1, stage: 'liquids' };
    if (LIQUID[c] === NONE) continue;
    const need = lava[c] && flags[c] & FLOW ? SURFACE[c] + 1 : LIQUID[c];
    for (let k = 0; k < 4; k++) {
      const n = c + steps[k];
      if (!inside(c, k) || LIQUID[n] !== NONE || SURFACE[n] >= need) continue;
      if (!inArena(Math.floor(n / SIZE_Z) + X0, (n % SIZE_Z) + Z0)) SURFACE[n] = need;
    }
  }
  for (let c = 0; c < COLUMNS; c++) {
    if (c % SETTLE_SLICE === 0) yield { chunk: -1, stage: 'liquids' };
    if (LIQUID[c] !== NONE || inArena(Math.floor(c / SIZE_Z) + X0, (c % SIZE_Z) + Z0)) continue;
    let level = NONE;
    for (let k = 0; k < 4; k++) if (inside(c, k) && (lava[c + steps[k]] || !(flags[c + steps[k]] & FLOW))) level = Math.max(level, LIQUID[c + steps[k]]);
    if (level !== NONE && SURFACE[c] === level + 1) SURFACE[c] = level;
  }
}

export interface TerrainStep {
  chunk: number;
  stage: 'plan' | 'surface' | 'liquids' | 'trees' | 'blocks' | 'streams' | 'plants';
}

function* settleStreams(voxels: Voxels): Generator<TerrainStep, void> {
  const codes = voxels.codes;
  const seeds = new Set<number>();
  const touched = new Set<number>();
  for (let c = 0; c < COLUMNS; c++) {
    if (!(flags[c] & FLOW)) continue;
    touched.add(c);
    for (const n of [c + SIZE_Z, c - SIZE_Z, c + 1, c - 1]) {
      if (flags[n] & FLOW) continue;
      for (let i = n * SIZE_Y; i < (n + 1) * SIZE_Y; i++) if (LIQUID_KIND[codes[i]]) seeds.add(i);
    }
  }
  yield { chunk: -1, stage: 'streams' };
  for (const kind of [1, 2]) {
    const edits = [...seeds].filter((i) => LIQUID_KIND[codes[i]] === kind).map((index) => ({ index, code: codes[index] }));
    for (const { index, code } of settleFluids(voxels, edits) ?? []) {
      codes[index] = code;
      touched.add((index - (index % SIZE_Y)) / SIZE_Y);
    }
    yield { chunk: -1, stage: 'streams' };
  }
  for (const c of touched) {
    if (inArena(Math.floor(c / SIZE_Z) + X0, (c % SIZE_Z) + Z0)) continue;
    let top = NONE;
    for (let y = SIZE_Y - 1; y >= 0 && top === NONE; y--) if (LIQUID_KIND[codes[c * SIZE_Y + y]]) top = y + Y0;
    LIQUID[c] = top;
  }
}

const soilDepth = (x: number, z: number) => 2 + (hash2(x * 3 + 11, z * 5 + 7) < 0.5 ? 1 : 0);

const forestDensity = (x: number, z: number) => smooth(0.27, 0.47, fbm(x, z, 52, 12, 2));

const TREE_SLICE = 3000;
const FALLS = { x0: 8, x1: 36, z0: -79, z1: -20, reach: 8 };
const BUSH_CHANCE = 0.008;

const C = CODES;
const LEAF_CODES = new Set([C.leaves, C.leavesOrange, C.leavesPine, C.leavesPink]);
const ARENA_GROUND = new Set([C.grass, C.grassFull, C.dirt, C.stone, C.snowCap]);

export function* terrainSteps(voxels: Voxels, order: readonly number[] = ROW_ORDER): Generator<TerrainStep, void> {
  const codes = voxels.codes;
  flags.fill(0);
  lava.fill(0);
  LIQUID.fill(NONE);
  lavaDist.fill(Infinity);
  riverSamples.length = 0;
  flowSteps.length = 0;
  for (const k of Object.keys(PLANTS) as PlantKind[]) PLANTS[k].length = 0;
  for (const l of LAKES) {
    planLake(l);
    yield { chunk: -1, stage: 'plan' };
  }
  for (let i = 0; i < RIVERS.length; i++) {
    planRiver(RIVERS[i], i);
    yield { chunk: -1, stage: 'plan' };
  }
  for (const points of LAVA_PATHS) {
    planLava(points);
    yield { chunk: -1, stage: 'plan' };
  }
  trailDist.fill(Infinity);
  for (let i = 0; i < TRAILS.length; i++) {
    planTrail(TRAILS[i], 11 + i);
    yield { chunk: -1, stage: 'plan' };
  }

  const arenaTop = (x: number, z: number) => {
    const base = columnIndex(x, z) * SIZE_Y - Y0;
    let y = 30;
    while (y > 0 && !ARENA_GROUND.has(codes[base + y])) y--;
    return y;
  };

  const chunkBounds = (chunk: number): [number, number] => [
    X0 + Math.floor(chunk / CHUNKS) * TERRAIN_CHUNK,
    Z0 + (chunk % CHUNKS) * TERRAIN_CHUNK,
  ];

  for (const chunk of order) {
    const [x0, z0] = chunkBounds(chunk);
    stampRivers(x0, z0);
    for (let x = x0; x < x0 + TERRAIN_CHUNK; x++) {
      for (let z = z0; z < z0 + TERRAIN_CHUNK; z++) {
        const c = columnIndex(x, z);
        if (inArena(x, z)) {
          SURFACE[c] = ringEdge(x, z);
          continue;
        }
        let h = Math.round(baseHeight(x, z));
        const coast = inland;
        if (volcanic > 18 + 6 * noise(x, z, 6, 42)) flags[c] |= ROCK;
        let liquid = NONE;
        for (const l of LAKES) {
          if (Math.abs(x - l.x) > l.r * 3 || Math.abs(z - l.z) > l.r * 3) continue;
          const d = lakeShape(l, x, z);
          if (d < 1) {
            h = Math.min(h, l.level - 1 - Math.floor(3 * smooth(1, 0.25, d) * Math.min(1, l.r / 8)));
            liquid = l.level;
          } else if (d < 1 + 12 / l.r) {
            const e = (d - 1) * l.r;
            const cap = l.level + 1 + e * 0.6 + 3 * (noise(x, z, 4, 64) - 0.5) * smooth(3, 6, e);
            const rise = Math.pow(smooth(3, 12, e), 0.4 + 1.8 * noise(x, z, 7, 63));
            h = Math.min(h, Math.floor(cap + Math.max(0, h - cap) * rise));
            if (d < 1 + 3 / l.r) flags[c] |= SHORE;
          }
        }
        const rd = riverDist[c];
        if (rd < RIVER_REACH) {
          const w = riverWidth[c];
          const q = riverLevel[c];
          const near = riverFlow[c];
          const bank = near === NONE ? 1.5 + 2 * noise(x, z, 5, 61) : 0.5;
          if (rd <= w && near !== NONE) {
            const along = flowAt(z - x);
            const f = Math.abs(along - near) <= 1 ? along : near;
            h = Math.min(h, f - 1);
            liquid = Math.max(liquid, f);
            flags[c] |= FLOW;
          } else if (rd <= w) {
            h = Math.min(h, q - 1 - Math.round(1.6 * (1 - rd / w)));
            liquid = Math.max(liquid, q);
          } else {
            const cap = (near === NONE ? q : near) + 1 + Math.max(0, rd - w - bank) * (near === NONE ? 0.8 + 0.6 * noise(x, z, 11, 62) : 1.1);
            const rise = Math.pow(smooth(2, 10, rd - w - bank), 0.4 + 1.8 * noise(x, z, 7, 65));
            h = Math.min(h, Math.floor(cap + Math.max(0, h - cap) * rise));
            if (rd <= w + bank + 1 && near === NONE) flags[c] |= SHORE;
          }
        }
        const lw = 0.9 + 0.8 * noise(x, z, 4, 45);
        if (lavaDist[c] < lw) {
          h = Math.min(h, lavaFloor[c]);
          flags[c] |= CHANNEL;
        }
        const ring = Math.max(Math.abs(x), Math.abs(z)) - MAX;
        if (ring <= 3 && liquid === NONE) {
          const edge = arenaTop(Math.min(MAX, Math.max(MIN, x)), Math.min(MAX, Math.max(MIN, z)));
          h = Math.min(edge + ring, Math.max(edge - ring, h));
        }
        if (h < SEA_LEVEL) liquid = Math.max(liquid, SEA_LEVEL);
        SURFACE[c] = h;
        LIQUID[c] = liquid;
        if (coast >= 0 && coast < 3 + 4 * noise(x, z, 9, 25) && h <= 3 && liquid === NONE) flags[c] |= BEACH;
      }
    }
    yield { chunk, stage: 'surface' };
  }

  pourLava();
  yield { chunk: -1, stage: 'liquids' };
  yield* settleLiquids();

  const topAt = (x: number, z: number) => {
    const c = columnIndex(x, z);
    return c < 0 ? 0 : Math.max(SURFACE[c], LIQUID[c]);
  };

  const treeCells = new Uint8Array(COLUMNS);
  const nearLava = new Uint8Array(COLUMNS);
  const clearance = new Int8Array(COLUMNS);
  const rocky = new Uint8Array(COLUMNS);
  for (let c = 0; c < COLUMNS; c++) {
    if (c % SETTLE_SLICE === 0) yield { chunk: -1, stage: 'liquids' };
    let top = Math.max(SURFACE[c], LIQUID[c]);
    for (const n of [c - SIZE_Z, c + SIZE_Z, c % SIZE_Z ? c - 1 : c, (c + 1) % SIZE_Z ? c + 1 : c]) {
      if (n >= 0 && n < COLUMNS) top = Math.max(top, SURFACE[n], LIQUID[n]);
    }
    clearance[c] = top + 3;
    const x = Math.floor(c / SIZE_Z) + X0;
    const z = (c % SIZE_Z) + Z0;
    if (LIQUID[c] === NONE) {
      let lo = SURFACE[c];
      let hi = SURFACE[c];
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const n = columnIndex(x + dx, z + dz);
          if (n < 0 || LIQUID[n] !== NONE) continue;
          lo = Math.min(lo, SURFACE[n]);
          hi = Math.max(hi, SURFACE[n]);
        }
      }
      if (hi - lo >= 9 || SURFACE[c] >= 44 + 8 * noise(x, z, 11, 10)) rocky[c] = 1;
    }
    if (!lava[c]) continue;
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        const n = columnIndex(x + dx, z + dz);
        if (n < 0) continue;
        nearLava[n] = 1;
        if (dx * dx + dz * dz <= 4) flags[n] |= ROCK;
      }
    }
  }
  yield { chunk: -1, stage: 'liquids' };
  const patch = (x: number, z: number, fits: (x: number, z: number) => boolean) => {
    if (!fits(x, z)) return false;
    for (let ax = x - 1; ax <= x + 1; ax++) {
      for (let az = z - 1; az <= z + 1; az++) {
        let core = true;
        for (let bx = ax - 1; bx <= ax + 1 && core; bx++) {
          for (let bz = az - 1; bz <= az + 1 && core; bz++) core = fits(bx, bz);
        }
        if (core) return true;
      }
    }
    return false;
  };
  const gravelBed = (x: number, z: number) => {
    const n = columnIndex(x, z);
    return n >= 0 && LIQUID[n] !== NONE && !lava[n] && LIQUID[n] - SURFACE[n] > 2 && noise(x, z, 6, 33) >= 0.55 && noise(x, z, 5, 34) < 0.5;
  };
  const gravelRock = (x: number, z: number) => {
    const n = columnIndex(x, z);
    return n >= 0 && (flags[n] & (ROCK | BEACH)) === ROCK && (LIQUID[n] === NONE || lava[n] === 1) && noise(x, z, 5, 43) > 0.62;
  };
  const steep = (x: number, z: number) => rocky[columnIndex(x, z)] === 1;
  const scorched = (x: number, z: number) => (flags[columnIndex(x, z)] & (ROCK | BEACH)) === ROCK;
  const shoreLevel = (x: number, z: number) => {
    let level = NONE;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const n = columnIndex(x + dx, z + dz);
        if (n >= 0 && !lava[n]) level = Math.max(level, LIQUID[n]);
      }
    }
    return level;
  };
  const sandy = (x: number, z: number) => {
    const n = columnIndex(x, z);
    if (n < 0 || lava[n]) return false;
    if (LIQUID[n] !== NONE) return LIQUID[n] - SURFACE[n] <= 2;
    const h = SURFACE[n];
    return (
      (flags[n] & (SHORE | ROCK)) === SHORE &&
      noise(x, z, 9, 35) < 0.5 &&
      h <= shoreLevel(x, z) + 1 &&
      NEIGHBOURS.every(([dx, dz]) => Math.abs(topAt(x + dx, z + dz) - h) <= 1)
    );
  };
  const surfaceBlock = (x: number, z: number, c: number, h: number): BlockId => {
    if (LIQUID[c] !== NONE && !lava[c]) {
      const depth = LIQUID[c] - h;
      return depth <= 2 || noise(x, z, 6, 33) < 0.55 ? 'sand' : patch(x, z, gravelBed) ? 'path' : 'dirt';
    }
    if (flags[c] & BEACH) return 'sand';
    if (lava[c] || patch(x, z, scorched)) return patch(x, z, gravelRock) ? 'path' : 'stone';
    if (h >= 64 + 6 * noise(x, z, 14, 9)) return 'snowCap';
    if (patch(x, z, steep)) return 'stone';
    if (flags[c] & SHORE && patch(x, z, sandy)) return 'sand';
    return 'grass';
  };

  const falls = (x: number, z: number) => x >= FALLS.x0 && x <= FALLS.x1 && z >= FALLS.z0 && z <= FALLS.z1 && riverDist[columnIndex(x, z)] < FALLS.reach;
  const candidates: number[][] = ROW_ORDER.map(() => []);
  const lifts = new Uint8Array(COLUMNS);
  for (const chunk of order) {
    const [x0, z0] = chunkBounds(chunk);
    for (let x = x0; x < x0 + TERRAIN_CHUNK; x++) {
      for (let z = z0; z < z0 + TERRAIN_CHUNK; z++) {
        const ring = Math.max(Math.abs(x), Math.abs(z));
        if (ring - MAX < 4 || ring > WORLD_MAX - 4) continue;
        const c = columnIndex(x, z);
        const base = SURFACE[c];
        if (base < 1 || base > 48 || LIQUID[c] !== NONE || flags[c] & (BEACH | ROCK) || nearLava[c] || trailDist[c] < 4 + noise(x, z, 5, 71)) continue;
        let slope = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const n = columnIndex(x + dx, z + dz);
            slope = Math.max(slope, LIQUID[n] !== NONE || flags[n] & BEACH ? 9 : Math.abs(SURFACE[n] - base));
          }
        }
        if (slope > 3) continue;
        const chance = treeChance(x, z, forestDensity(x, z)) * (slope > 1 ? 0.7 : 1);
        if (hash2(x + 13, z + 29) >= chance) continue;
        if (surfaceBlock(x, z, c, base) !== 'grass') continue;
        let lift = 0;
        let top = 0;
        let fits = true;
        growTree(x, z, base, 0, (px, py, pz, id) => {
          const n = columnIndex(px, pz);
          if (n < 0 || inArena(px, pz) || VEG_FREE.has(n) || falls(px, pz)) fits = false;
          else if (LEAF_CODES.has(C[id])) lift = Math.max(lift, clearance[n] - py);
          top = Math.max(top, py);
        });
        if (!fits || lift > 5) continue;
        lift = Math.min(lift, 3);
        if (shadesSun(x, z, top + lift, 30)) continue;
        lifts[c] = lift;
        candidates[chunk].push((2 ** 33 - Math.floor(treePriority(x, z) * 2 ** 32)) * 2 ** 18 + c);
      }
    }
    yield { chunk, stage: 'trees' };
  }
  const queue = Float64Array.from(candidates.flat()).sort();
  const trunks = new Uint8Array(COLUMNS);
  for (let i = 0; i < queue.length; i++) {
    if (i % TREE_SLICE === 0) yield { chunk: -1, stage: 'trees' };
    const c = queue[i] % 2 ** 18;
    const x = Math.floor(c / SIZE_Z) + X0;
    const z = (c % SIZE_Z) + Z0;
    const gap = treeGap(x, z);
    let free = true;
    for (let dx = 1 - OAK_GAP; dx < OAK_GAP && free; dx++) {
      for (let dz = 1 - OAK_GAP; dz < OAK_GAP && free; dz++) {
        const t = trunks[c + dx * SIZE_Z + dz];
        free = !t || Math.max(Math.abs(dx), Math.abs(dz)) >= Math.max(gap, t);
      }
    }
    if (!free) continue;
    trunks[c] = gap;
    treeCells[c] = 1 + lifts[c];
  }
  const put = (x: number, y: number, z: number, code: number) => {
    if (inArena(x, z) || y > TOP) return;
    const c = columnIndex(x, z);
    if (c < 0 || y <= topAt(x, z)) return;
    const leaf = LEAF_CODES.has(code);
    if (leaf && y < clearance[c]) return;
    const i = c * SIZE_Y + y - Y0;
    const old = codes[i];
    if (old !== 0) {
      if (leaf && !LEAF_CODES.has(old)) return;
      if (leaf === LEAF_CODES.has(old) && old <= code) return;
    }
    codes[i] = code;
  };

  for (const chunk of order) {
    const [x0, z0] = chunkBounds(chunk);
    for (let x = x0; x < x0 + TERRAIN_CHUNK; x++) {
      for (let z = z0; z < z0 + TERRAIN_CHUNK; z++) {
        const c = columnIndex(x, z);
        const base = c * SIZE_Y - Y0;
        if (inArena(x, z)) {
          const ground = codes[base];
          const soft = ground === C.grass || ground === C.dirt || ground === C.water || ground === C.planks;
          for (let y = Y0; y < 0; y++) {
            if (!codes[base + y]) codes[base + y] = soft && y >= -2 ? C.dirt : C.stone;
          }
          continue;
        }
        const h = SURFACE[c];
        const top = surfaceBlock(x, z, c, h);
        const under = top === 'sand' ? C.sand : top === 'stone' || top === 'snowCap' || top === 'path' ? C.stone : C.dirt;
        const soil = h - soilDepth(x, z);
        for (let y = Y0; y < h; y++) codes[base + y] = y >= soil ? under : C.stone;
        codes[base + h] = C[top];
        const liquid = flags[c] & FLOW ? NONE : LIQUID[c];
        for (let y = h + 1; y <= liquid; y++) codes[base + y] = lava[c] ? C.lava : C.water;
        if (treeCells[c]) growTree(x, z, h, treeCells[c] - 1, (px, py, pz, id) => put(px, py, pz, C[id]));
      }
    }
    yield { chunk, stage: 'blocks' };
  }

  yield* settleStreams(voxels);

  const bushAt = (x: number, z: number, h: number) => {
    const c = columnIndex(x, z);
    if (inArena(x, z) || SURFACE[c] !== h || nearLava[c] || VEG_FREE.has(c) || trailDist[c] < 3 || falls(x, z)) return false;
    const above = codes[c * SIZE_Y + h + 1 - Y0];
    if (codes[c * SIZE_Y + h - Y0] !== C.grass || (above && above !== C.leaves)) return false;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) if (LIQUID[columnIndex(x + dx, z + dz)] !== NONE) return false;
    }
    return true;
  };
  for (const chunk of order) {
    const [x0, z0] = chunkBounds(chunk);
    for (let x = x0; x < x0 + TERRAIN_CHUNK; x++) {
      for (let z = z0; z < z0 + TERRAIN_CHUNK; z++) {
        const c = columnIndex(x, z);
        if (hash2(x * 17 + 3, z * 13 + 5) >= BUSH_CHANCE || !bushAt(x, z, SURFACE[c])) continue;
        codes[c * SIZE_Y + SURFACE[c] + 1 - Y0] = C.leaves;
        if (hash2(x, z + 77) < 0.4 && bushAt(x + 1, z, SURFACE[c])) codes[(c + SIZE_Z) * SIZE_Y + SURFACE[c] + 1 - Y0] = C.leaves;
      }
    }
    yield { chunk, stage: 'plants' };
  }

  const plants: [PlantKind, DecorSpot][][] = ROW_ORDER.map(() => []);
  for (const chunk of order) {
    const [x0, z0] = chunkBounds(chunk);
    for (let x = x0; x < x0 + TERRAIN_CHUNK; x++) {
      for (let z = z0; z < z0 + TERRAIN_CHUNK; z++) {
        const c = columnIndex(x, z);
        const h = SURFACE[c];
        if (inArena(x, z) || LIQUID[c] !== NONE) continue;
        const base = c * SIZE_Y - Y0;
        const top = codes[base + h];
        if (top !== C.grass || codes[base + h + 1]) continue;
        let shade = false;
        for (let y = h + 2; y <= Math.min(TOP, h + 14) && !shade; y++) shade = LEAF_CODES.has(codes[base + y]);
        const plant = plantAt(x, z, shade);
        if (plant) plants[chunk].push([plant[0], { x, z, v: plant[1], y: h + 1 }]);
      }
    }
    yield { chunk, stage: 'plants' };
  }
  for (const list of plants) {
    for (const [kind, spot] of list) PLANTS[kind].push(spot);
  }
}
