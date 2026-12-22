import { Box3, BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import { BLOCK_IDS, BlockId, CODES, Facing, FACINGS, FALLING, LIQUID_KIND, LIQUID_LEVEL, NON_OCCLUDING, OPAQUE, PANE_IDS, SHAPE_MATERIALS, SOLID, WALL_POST_IDS } from '../blocks';
import { hash2 } from '../noise';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../voxels';
import { blockAt, WORLD } from '../world-data';
import { DIRS, LIGHT } from './grid';
import { FACE_MATERIALS, MATERIAL_SPECS } from './materials';
import { CHUNK, CHUNKS } from '../ui/chunks';

export type Box = readonly [number, number, number, number, number, number];

export interface ChunkMesh {
  groups: Int32Array;
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  lights: Float32Array;
  flips: Uint8Array;
}

export const FULL: Box[] = [[0, 0, 0, 1, 1, 1]];

function stairBoxes(axis: 0 | 2, positive: boolean, inverted: boolean): Box[] {
  const slab: [number, number] = inverted ? [0.5, 1] : [0, 0.5];
  const step: [number, number] = inverted ? [0, 0.5] : [0.5, 1];
  const back: [number, number] = positive ? [0.5, 1] : [0, 0.5];
  const front: [number, number] = positive ? [0, 0.5] : [0.5, 1];
  const box = (h: [number, number], [y0, y1]: [number, number]): Box =>
    axis === 0 ? [h[0], y0, 0, h[1], y1, 1] : [0, y0, h[0], 1, y1, h[1]];
  return [box(front, slab), box(back, slab), box(back, step)];
}

const LADDER: Record<Facing, Box> = {
  N: [0, 0, 0.875, 1, 1, 1],
  S: [0, 0, 0, 1, 1, 0.125],
  W: [0.875, 0, 0, 1, 1, 1],
  E: [0, 0, 0, 0.125, 1, 1],
};

const TRAPDOOR_OPEN: Record<Facing, Box> = {
  N: [0, 0, 0.8125, 1, 1, 1],
  S: [0, 0, 0, 1, 1, 0.1875],
  W: [0.8125, 0, 0, 1, 1, 1],
  E: [0, 0, 0, 0.1875, 1, 1],
};

const IVY: Record<Facing, Box> = {
  N: [0, 0, 0.9375, 1, 1, 1],
  S: [0, 0, 0, 1, 1, 0.0625],
  W: [0.9375, 0, 0, 1, 1, 1],
  E: [0, 0, 0, 0.0625, 1, 1],
};

const BANNER: Record<Facing, Box> = {
  N: [0.125, 0, 0.9375, 0.875, 1, 1],
  S: [0.125, 0, 0, 0.875, 1, 0.0625],
  W: [0.9375, 0, 0.125, 1, 1, 0.875],
  E: [0, 0, 0.125, 0.0625, 1, 0.875],
};

const STAIR_AXIS: Record<Facing, readonly [axis: 0 | 2, positive: boolean]> = {
  N: [2, false],
  S: [2, true],
  E: [0, true],
  W: [0, false],
};

const WALL_POST: Box[] = [[0.25, 0, 0.25, 0.75, 1, 0.75]];

const PLATE: Box[] = [[0.0625, 0, 0.0625, 0.9375, 0.0625, 0.9375]];

export const SHAPES: Partial<Record<BlockId, Box[]>> = {
  ...Object.fromEntries(
    FACINGS.flatMap((f) => [
      [`ladder${f}`, [LADDER[f]]],
      [`ivy${f}`, [IVY[f]]],
      [`banner${f}`, [BANNER[f]]],
      [`trapdoor${f}`, [[0, 0, 0, 1, 0.1875, 1]]],
      [`trapdoor${f}T`, [[0, 0.8125, 0, 1, 1, 1]]],
      [`trapdoor${f}O`, [TRAPDOOR_OPEN[f]]],
      [`trapdoor${f}TO`, [TRAPDOOR_OPEN[f]]],
    ])
  ),
  ...Object.fromEntries(
    SHAPE_MATERIALS.flatMap((m) => [
      [`slab${m}`, [[0, 0, 0, 1, 0.5, 1]]],
      [`slab${m}Top`, [[0, 0.5, 0, 1, 1, 1]]],
      ...FACINGS.flatMap((f) => [
        [`stair${m}${f}`, stairBoxes(...STAIR_AXIS[f], false)],
        [`stair${m}${f}I`, stairBoxes(...STAIR_AXIS[f], true)],
      ]),
    ])
  ),
  plateStart: PLATE,
  plateFinish: PLATE,
  ...Object.fromEntries(WALL_POST_IDS.map((id) => [id, WALL_POST])),
  chain: [[0.4375, 0, 0.4375, 0.5625, 1, 0.5625]],
};

type Span = [number, number];

const PANE_BAND: Span = [0.4375, 0.5625];
const PANES = new Set<BlockId>(PANE_IDS);

const joinsPane = (id: BlockId | undefined) => id !== undefined && (PANES.has(id) || id === 'lamp' || id === 'glassClay' || !NON_OCCLUDING.has(id));

function paneArms(x: number, y: number, z: number): [Span | null, Span | null] {
  const n = joinsPane(blockAt(x, y, z - 1));
  const s = joinsPane(blockAt(x, y, z + 1));
  const w = joinsPane(blockAt(x - 1, y, z));
  const e = joinsPane(blockAt(x + 1, y, z));
  const lone = !n && !s && !w && !e;
  const arm = (lo: boolean, hi: boolean): Span | null => ((lo && hi) || lone ? [0, 1] : lo ? [0, 0.5] : hi ? [0.5, 1] : null);
  return [arm(w, e), arm(n, s)];
}

const xArm = ([x0, x1]: Span, [z0, z1]: Span = PANE_BAND): Box => [x0, 0, z0, x1, 1, z1];
const zArm = ([z0, z1]: Span, [x0, x1]: Span = PANE_BAND): Box => [x0, 0, z0, x1, 1, z1];

export function paneBoxes(x: number, y: number, z: number): Box[] {
  const [xs, zs] = paneArms(x, y, z);
  return [...(xs ? [xArm(xs)] : []), ...(zs ? [zArm(zs)] : [])];
}

const minus = ([a0, a1]: Span, [b0, b1]: Span): Span[] =>
  ([[a0, Math.min(a1, b0)], [Math.max(a0, b1), a1]] as Span[]).filter(([lo, hi]) => lo < hi);

export function paneDrawBoxes(x: number, y: number, z: number): Box[] {
  const [xs, zs] = paneArms(x, y, z);
  const out: Box[] = xs ? [xArm(xs)] : [];
  if (!zs) return out;
  for (const part of minus(zs, PANE_BAND)) out.push(zArm(part));
  const mid: Span = [Math.max(zs[0], PANE_BAND[0]), Math.min(zs[1], PANE_BAND[1])];
  if (mid[0] < mid[1]) for (const part of xs ? minus(PANE_BAND, xs) : [PANE_BAND]) out.push(zArm(mid, part));
  return out;
}

const FENCE_POST: Span = [0.375, 0.625];
const FENCE_RAILS: Span[] = [[0.375, 0.5625], [0.75, 0.9375]];

const joinsFence = (id: BlockId | undefined) => id !== undefined && (id === 'fenceWood' || !NON_OCCLUDING.has(id));

function fenceShape(x: number, y: number, z: number, [y0, y1]: Span, arms: Span[], [a0, a1]: Span): Box[] {
  const [p0, p1] = FENCE_POST;
  const out: Box[] = [[p0, y0, p0, p1, y1, p1]];
  for (const [b0, b1] of arms) {
    if (joinsFence(blockAt(x, y, z - 1))) out.push([a0, b0, 0, a1, b1, p0]);
    if (joinsFence(blockAt(x, y, z + 1))) out.push([a0, b0, p1, a1, b1, 1]);
    if (joinsFence(blockAt(x - 1, y, z))) out.push([0, b0, a0, p0, b1, a1]);
    if (joinsFence(blockAt(x + 1, y, z))) out.push([p1, b0, a0, 1, b1, a1]);
  }
  return out;
}

const FENCE_HEIGHT: Span = [0, 1.5];

export const fenceBoxes = (x: number, y: number, z: number) => fenceShape(x, y, z, FENCE_HEIGHT, [FENCE_HEIGHT], FENCE_POST);

export const fenceDrawBoxes = (x: number, y: number, z: number) => fenceShape(x, y, z, [0, 1], FENCE_RAILS, PANE_BAND);

const CHAIN_PLANES: Box[] = [
  [0.4375, 0, 0.5, 0.5625, 1, 0.5],
  [0.5, 0, 0.4375, 0.5, 1, 0.5625],
];

export function drawBoxes(id: BlockId, x: number, y: number, z: number): Box[] {
  if (id === 'hedge') return [[0, 0, 0, 1, 0.42 + hash2(x, z) * 0.3, 1]];
  if (PANES.has(id)) return paneDrawBoxes(x, y, z);
  if (id === 'fenceWood') return fenceDrawBoxes(x, y, z);
  if (id === 'chain') return CHAIN_PLANES;
  return SHAPES[id] ?? FULL;
}

const CORNERS = [
  [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
  [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
  [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
] as const;

const AO_CURVE = [0.18, 0.33, 0.58, 1];

export const WATER_GROUP = MATERIAL_SPECS.length;

const WATER = LIQUID_KIND[CODES.water];
const LAVA = LIQUID_KIND[CODES.lava];
const LAVA_GROUP = FACE_MATERIALS.lava.top;
const LANTERN = CODES.lantern;
const ROW = SIZE_Y * SIZE_Z;
export const WATER_TOP = 0.85;
const LIP: Box = [0, WATER_TOP, 0, 1, 1, 1];
const WATER_LOW: Box[] = [[0, 0, 0, 1, WATER_TOP, 1]];

function coveredWithin(boxes: Box[], b: Box, d: number): boolean {
  const axis = d >> 1;
  const positive = (d & 1) === 0;
  return boxes.some((c) => {
    if (c === b) return false;
    if (positive ? c[axis] !== b[3 + axis] : c[3 + axis] !== b[axis]) return false;
    for (let a = 0; a < 3; a++) {
      if (a !== axis && (c[a] > b[a] || c[3 + a] < b[3 + a])) return false;
    }
    return true;
  });
}

function coveredAcross(boxes: Box[], b: Box, d: number): boolean {
  const axis = d >> 1;
  const positive = (d & 1) === 0;
  return boxes.some((c) => {
    if (positive ? c[axis] !== 0 : c[3 + axis] !== 1) return false;
    for (let a = 0; a < 3; a++) {
      if (a !== axis && (c[a] > b[a] || c[3 + a] < b[3 + a])) return false;
    }
    return true;
  });
}

function onBoundary(b: Box, d: number): boolean {
  const axis = d >> 1;
  return (d & 1) === 0 ? b[3 + axis] === 1 : b[axis] === 0;
}

const side = (p: number) => (p <= 0.25 ? -1 : p >= 0.75 ? 1 : 0);

const UNIT = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
] as const;

const OUTSIDE = -1;
const ABOVE = -2;

function cellAt(x: number, y: number, z: number): number {
  const cx = x - X0;
  const cz = z - Z0;
  if (cx < 0 || cz < 0 || cx >= SIZE_X || cz >= SIZE_Z) return OUTSIDE;
  const cy = y - Y0;
  if (cy < 0) return OUTSIDE;
  if (cy >= SIZE_Y) return ABOVE;
  return (cx * SIZE_Z + cz) * SIZE_Y + cy;
}

function codeAt(x: number, y: number, z: number): number {
  const i = cellAt(x, y, z);
  return i >= 0 ? WORLD.voxels.codes[i] : 0;
}

function kindAt(x: number, y: number, z: number): number {
  return LIQUID_KIND[codeAt(x, y, z)];
}

function opaqueAt(x: number, y: number, z: number): number {
  const i = cellAt(x, y, z);
  return i >= 0 ? OPAQUE[WORLD.voxels.codes[i]] : i === OUTSIDE ? 1 : 0;
}

const LEAFY = Uint8Array.of(0, ...BLOCK_IDS.map((id) => (id.startsWith('leaves') ? 1 : 0)));
const STILL = OPAQUE.map((opaque, code) => (LEAFY[code] ? 0 : opaque));

function lightAt(x: number, y: number, z: number): number {
  const i = cellAt(x, y, z);
  if (i === ABOVE) return 0;
  if (i === OUTSIDE || OPAQUE[WORLD.voxels.codes[i]]) return -1;
  return LIGHT[i];
}

let capacity = 0;
let quads = 0;
let sPositions = new Float32Array(0);
let sNormals = new Float32Array(0);
let sUvs = new Float32Array(0);
let sColors = new Float32Array(0);
let sLights = new Float32Array(0);
let sFlips = new Uint8Array(0);
let sGroups = new Uint16Array(0);

function reserve() {
  if (quads < capacity) return;
  capacity = Math.max(4096, capacity * 2);
  const grown = (a: Float32Array, n: number) => {
    const b = new Float32Array(capacity * n);
    b.set(a);
    return b;
  };
  sPositions = grown(sPositions, 12);
  sNormals = grown(sNormals, 12);
  sUvs = grown(sUvs, 8);
  sColors = grown(sColors, 12);
  sLights = grown(sLights, 4);
  const flips = new Uint8Array(capacity);
  flips.set(sFlips);
  sFlips = flips;
  const groups = new Uint16Array(capacity);
  groups.set(sGroups);
  sGroups = groups;
}

const ao = [0, 0, 0, 0];
const p = [0, 0, 0];

function emitFace(group: number, x: number, y: number, z: number, b: Box, d: number, shaded: boolean) {
  reserve();
  const q = quads++;
  sGroups[q] = group;
  const axis = d >> 1;
  const n = DIRS[d];
  const boundary = onBoundary(b, d);
  const bx = x + (boundary ? n[0] : 0);
  const by = y + (boundary ? n[1] : 0);
  const bz = z + (boundary ? n[2] : 0);
  const t1 = (axis + 1) % 3;
  const t2 = (axis + 2) % 3;
  const u1 = UNIT[t1];
  const u2 = UNIT[t2];
  const wet = shaded && kindAt(bx, by, bz) === WATER;
  const deep = wet && (axis === 1 || kindAt(bx, by + 1, bz) === WATER);
  for (let k = 0; k < 4; k++) {
    const v = q * 4 + k;
    const corner = CORNERS[d][k];
    p[0] = corner[0] ? b[3] : b[0];
    p[1] = corner[1] ? b[4] : b[1];
    p[2] = corner[2] ? b[5] : b[2];
    sPositions[v * 3] = x + p[0];
    sPositions[v * 3 + 1] = y + p[1];
    sPositions[v * 3 + 2] = z + p[2];
    sNormals[v * 3] = n[0];
    sNormals[v * 3 + 1] = n[1];
    sNormals[v * 3 + 2] = n[2];
    sUvs[v * 2] = d === 0 ? 1 - p[2] : d === 1 ? p[2] : d === 5 ? 1 - p[0] : p[0];
    sUvs[v * 2 + 1] = d === 2 ? 1 - p[2] : d === 3 ? p[2] : p[1];
    if (!shaded) continue;
    const s1 = side(p[t1]);
    const s2 = side(p[t2]);
    const ax = s1 * u1[0];
    const ay = s1 * u1[1];
    const az = s1 * u1[2];
    const cx = s2 * u2[0];
    const cy = s2 * u2[1];
    const cz = s2 * u2[2];
    const o1 = s1 ? opaqueAt(bx + ax, by + ay, bz + az) : 0;
    const o2 = s2 ? opaqueAt(bx + cx, by + cy, bz + cz) : 0;
    const o3 = s1 && s2 ? opaqueAt(bx + ax + cx, by + ay + cy, bz + az + cz) : 0;
    const level = o1 && o2 ? 0 : 3 - (o1 + o2 + o3);
    ao[k] = level;
    const brightness = AO_CURVE[level];
    sColors[v * 3] = brightness;
    sColors[v * 3 + 1] = deep || (wet && p[1] === b[1]) ? 0 : 1;
    sColors[v * 3 + 2] = brightness;
    let sum = 0;
    let count = 0;
    let l = lightAt(bx, by, bz);
    if (l >= 0) {
      sum += l;
      count++;
    }
    if (s1) {
      l = lightAt(bx + ax, by + ay, bz + az);
      if (l >= 0) {
        sum += l;
        count++;
      }
    }
    if (s2) {
      l = lightAt(bx + cx, by + cy, bz + cz);
      if (l >= 0) {
        sum += l;
        count++;
      }
    }
    if (s1 && s2 && !(o1 && o2)) {
      l = lightAt(bx + ax + cx, by + ay + cy, bz + az + cz);
      if (l >= 0) {
        sum += l;
        count++;
      }
    }
    sLights[v] = count ? sum / count / 15 : 0;
  }
  sFlips[q] = shaded && ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
}

function lavaTop(x: number, y: number, z: number): number {
  for (let k = y + 1; k >= y - 4; k--) if (kindAt(x, k, z) === LAVA) return k;
  return NaN;
}

function paintFlow(x: number, y: number, z: number) {
  const here = lavaTop(x, y, z);
  let fx = 0;
  let fz = 0;
  for (let d = 0; d < 6; d++) {
    const [dx, dy, dz] = DIRS[d];
    if (dy) continue;
    const drop = here - lavaTop(x + dx, y, z + dz);
    if (drop > 0) {
      fx += dx * drop;
      fz += dz * drop;
    }
  }
  const len = Math.hypot(fx, fz);
  const scale = len > 1 ? 1 / len : 1;
  paintLava(fx * scale, fz * scale);
}

function paintLava(fx: number, fz: number) {
  const q = quads - 1;
  for (let k = 0; k < 4; k++) {
    const v = (q * 4 + k) * 3;
    sColors[v] = 0.5 + 0.5 * fx;
    sColors[v + 1] = 0.5 + 0.5 * fz;
    sColors[v + 2] = 1;
    sLights[q * 4 + k] = 0;
  }
}

const liquidHeight = (level: number) => (level === 0 || level === FALLING ? WATER_TOP : (WATER_TOP * (8 - level)) / 8);

function flowsIn(kind: number, x0: number, x1: number, y: number, z0: number, z1: number): boolean {
  for (let x = x0; x <= x1; x++) {
    for (let z = z0; z <= z1; z++) {
      const c = codeAt(x, y, z);
      if (LIQUID_KIND[c] === kind && LIQUID_LEVEL[c]) return true;
    }
  }
  return false;
}

const AROUND = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => dx * ROW + dz * SIZE_Y));

function flowsAround(kind: number, i: number, x: number, y: number, z: number): boolean {
  if (x - X0 < 1 || z - Z0 < 1 || x - X0 > SIZE_X - 2 || z - Z0 > SIZE_Z - 2) return flowsIn(kind, x - 1, x + 1, y, z - 1, z + 1);
  const codes = WORLD.voxels.codes;
  for (const o of AROUND) if (LIQUID_LEVEL[codes[i + o]] && LIQUID_KIND[codes[i + o]] === kind) return true;
  return false;
}

function cornerHeight(kind: number, cx: number, y: number, cz: number): number {
  if (!flowsIn(kind, cx - 1, cx, y, cz - 1, cz)) return NaN;
  let sum = 0;
  let weight = 0;
  for (let k = 0; k < 4; k++) {
    const x = cx - (k & 1);
    const z = cz - (k >> 1);
    if (kindAt(x, y + 1, z) === kind) return 1;
    const c = codeAt(x, y, z);
    if (LIQUID_KIND[c] === kind) {
      const w = LIQUID_LEVEL[c] === 0 || LIQUID_LEVEL[c] === FALLING ? 11 : 1;
      sum += w * liquidHeight(LIQUID_LEVEL[c]);
      weight += w;
    } else if (!SOLID[c]) weight++;
  }
  return sum / weight;
}

function topHeights(kind: number, x: number, y: number, z: number, out: number[]): boolean {
  if (kindAt(x, y + 1, z) === kind) {
    out.fill(1);
    return true;
  }
  for (let k = 0; k < 4; k++) {
    const h = cornerHeight(kind, x + (k & 1), y, z + (k >> 1));
    out[k] = Number.isNaN(h) ? WATER_TOP : h;
  }
  return false;
}

const ZERO = [0, 0, 0, 0];
const cellTop = [0, 0, 0, 0];
const nextTop = [0, 0, 0, 0];
const stripBase = [0, 0, 0, 0];

function emitFlow(group: number, x: number, y: number, z: number, d: number, top: number[], bottom: number[]) {
  reserve();
  const q = quads++;
  sGroups[q] = group;
  let nx = DIRS[d][0];
  let ny = DIRS[d][1];
  let nz = DIRS[d][2];
  if (d === 2) {
    const gx = (top[1] + top[3] - top[0] - top[2]) / 2;
    const gz = (top[2] + top[3] - top[0] - top[1]) / 2;
    const len = Math.hypot(gx, 1, gz);
    nx = -gx / len;
    ny = 1 / len;
    nz = -gz / len;
  }
  for (let k = 0; k < 4; k++) {
    const v = q * 4 + k;
    const corner = CORNERS[d][k];
    const m = corner[0] + 2 * corner[2];
    p[0] = corner[0];
    p[1] = corner[1] ? top[m] : bottom[m];
    p[2] = corner[2];
    sPositions[v * 3] = x + p[0];
    sPositions[v * 3 + 1] = y + p[1];
    sPositions[v * 3 + 2] = z + p[2];
    sNormals[v * 3] = nx;
    sNormals[v * 3 + 1] = ny;
    sNormals[v * 3 + 2] = nz;
    sUvs[v * 2] = d === 0 ? 1 - p[2] : d === 1 ? p[2] : d === 5 ? 1 - p[0] : p[0];
    sUvs[v * 2 + 1] = d === 2 ? 1 - p[2] : d === 3 ? p[2] : p[1];
  }
  sFlips[q] = d === 2 && Math.abs(top[3] - top[0]) < Math.abs(top[2] - top[1]) ? 1 : 0;
}

function meshFlow(kind: number, x: number, y: number, z: number) {
  const group = kind === WATER ? WATER_GROUP : LAVA_GROUP;
  const covered = topHeights(kind, x, y, z, cellTop);
  let fx = 0;
  let fz = 0;
  if (kind === LAVA) {
    fx = (cellTop[0] + cellTop[2] - cellTop[1] - cellTop[3]) / 2;
    fz = (cellTop[0] + cellTop[1] - cellTop[2] - cellTop[3]) / 2;
    const len = Math.hypot(fx, fz);
    fx = len > 1e-4 ? fx / len : 0;
    fz = len > 1e-4 ? fz / len : 0;
  }
  const emit = (d: number, bottom: number[]) => {
    emitFlow(group, x, y, z, d, cellTop, bottom);
    if (kind === LAVA) paintLava(fx, fz);
  };
  if (!covered && !(opaqueAt(x, y + 1, z) && cellTop.every((h) => h === 1))) emit(2, ZERO);
  if (!opaqueAt(x, y - 1, z) && kindAt(x, y - 1, z) !== kind) emit(3, ZERO);
  for (const d of [0, 1, 4, 5]) {
    const [dx, , dz] = DIRS[d];
    if (opaqueAt(x + dx, y, z + dz)) continue;
    if (kindAt(x + dx, y, z + dz) !== kind) {
      emit(d, ZERO);
      continue;
    }
    topHeights(kind, x + dx, y, z + dz, nextTop);
    let visible = false;
    for (let k = 0; k < 4; k++) {
      const ox = (k & 1) - dx;
      const oz = (k >> 1) - dz;
      const shared = ox >= 0 && ox <= 1 && oz >= 0 && oz <= 1;
      stripBase[k] = shared ? Math.min(cellTop[k], nextTop[ox + 2 * oz]) : 0;
      if (shared && cellTop[k] > stripBase[k]) visible = true;
    }
    if (visible) emit(d, stripBase);
  }
}

function meshCell(c: number, i: number, x: number, y: number, z: number) {
  const id = BLOCK_IDS[c - 1];
  const kind = LIQUID_KIND[c];
  if (kind && flowsAround(kind, i, x, y, z)) {
    meshFlow(kind, x, y, z);
    return;
  }
  const liquid = kind !== 0;
  const group = kind === WATER ? WATER_GROUP : LAVA_GROUP;
  const covered = liquid && kindAt(x, y + 1, z) === kind;
  const boxes = liquid ? (covered ? FULL : WATER_LOW) : drawBoxes(id, x, y, z);
  const mats = FACE_MATERIALS[id];
  for (const b of boxes) {
    for (let d = 0; d < 6; d++) {
      if (boxes.length > 1 && coveredWithin(boxes, b, d)) continue;
      if (onBoundary(b, d)) {
        const [dx, dy, dz] = DIRS[d];
        const next = codeAt(x + dx, y + dy, z + dz);
        if (opaqueAt(x + dx, y + dy, z + dz) && (LEAFY[c] || !LEAFY[next])) continue;
        if (liquid && LIQUID_KIND[next] === kind) {
          if (!dy && covered && kindAt(x + dx, y + 1, z + dz) !== kind) {
            emitFace(group, x, y, z, LIP, d, false);
            if (kind === LAVA) paintFlow(x, y, z);
          }
          continue;
        }
        if (!liquid && next === c && coveredAcross(drawBoxes(id, x + dx, y + dy, z + dz), b, d)) continue;
      }
      emitFace(liquid ? group : d === 2 ? mats.top : d === 3 ? mats.bottom : mats.side, x, y, z, b, d, !liquid);
      if (kind === LAVA) paintFlow(x, y, z);
    }
  }
}

function pack(): ChunkMesh {
  const groups = new Int32Array(WATER_GROUP + 2);
  for (let q = 0; q < quads; q++) groups[sGroups[q] + 1]++;
  for (let g = 1; g < groups.length; g++) groups[g] += groups[g - 1];
  const next = groups.slice(0, WATER_GROUP + 1);
  const mesh: ChunkMesh = {
    groups,
    positions: new Float32Array(quads * 12),
    normals: new Float32Array(quads * 12),
    uvs: new Float32Array(quads * 8),
    colors: new Float32Array(quads * 12),
    lights: new Float32Array(quads * 4),
    flips: new Uint8Array(quads),
  };
  for (let q = 0; q < quads; q++) {
    const t = next[sGroups[q]]++;
    for (let k = 0; k < 12; k++) {
      mesh.positions[t * 12 + k] = sPositions[q * 12 + k];
      mesh.normals[t * 12 + k] = sNormals[q * 12 + k];
    }
    for (let k = 0; k < 8; k++) mesh.uvs[t * 8 + k] = sUvs[q * 8 + k];
    mesh.flips[t] = sFlips[q];
    if (sGroups[q] === WATER_GROUP) continue;
    for (let k = 0; k < 12; k++) mesh.colors[t * 12 + k] = sColors[q * 12 + k];
    for (let k = 0; k < 4; k++) mesh.lights[t * 4 + k] = sLights[q * 4 + k];
  }
  return mesh;
}

export function meshChunk(chunk: number): ChunkMesh | null {
  const codes = WORLD.voxels.codes;
  const x0 = Math.floor(chunk / CHUNKS) * CHUNK;
  const z0 = (chunk % CHUNKS) * CHUNK;
  quads = 0;
  for (let sx = x0; sx < x0 + CHUNK; sx++) {
    for (let sz = z0; sz < z0 + CHUNK; sz++) {
      const base = (sx * SIZE_Z + sz) * SIZE_Y;
      let lo = 0;
      while (lo < SIZE_Y && !codes[base + lo]) lo++;
      if (lo === SIZE_Y) continue;
      let hi = SIZE_Y - 1;
      while (!codes[base + hi]) hi--;
      const inner = sx > 0 && sx < SIZE_X - 1 && sz > 0 && sz < SIZE_Z - 1;
      for (let sy = lo; sy <= hi; sy++) {
        const i = base + sy;
        const c = codes[i];
        if (!c || c === LANTERN) continue;
        const hides = LEAFY[c] ? OPAQUE : STILL;
        if (
          OPAQUE[c] &&
          inner &&
          sy > 0 &&
          sy < SIZE_Y - 1 &&
          hides[codes[i + 1]] &&
          hides[codes[i - 1]] &&
          hides[codes[i + SIZE_Y]] &&
          hides[codes[i - SIZE_Y]] &&
          hides[codes[i + ROW]] &&
          hides[codes[i - ROW]]
        ) {
          continue;
        }
        meshCell(c, i, sx + X0, sy + Y0, sz + Z0);
      }
    }
  }
  return quads ? pack() : null;
}

export function sectorGeometry(
  meshes: readonly (ChunkMesh | null)[],
  chunks: readonly number[],
  from: number,
  to: number,
  shaded: boolean
): BufferGeometry | null {
  let total = 0;
  for (const chunk of chunks) {
    const mesh = meshes[chunk];
    if (mesh) total += mesh.groups[to] - mesh.groups[from];
  }
  if (!total) return null;
  const positions = new Float32Array(total * 12);
  const normals = new Float32Array(total * 12);
  const uvs = new Float32Array(total * 8);
  const colors = new Float32Array(shaded ? total * 12 : 0);
  const lights = new Float32Array(shaded ? total * 4 : 0);
  const indices = new Uint32Array(total * 6);
  const geometry = new BufferGeometry();
  let q = 0;
  for (let g = from; g < to; g++) {
    const start = q;
    for (const chunk of chunks) {
      const mesh = meshes[chunk];
      if (!mesh) continue;
      const a = mesh.groups[g];
      const b = mesh.groups[g + 1];
      if (a === b) continue;
      positions.set(mesh.positions.subarray(a * 12, b * 12), q * 12);
      normals.set(mesh.normals.subarray(a * 12, b * 12), q * 12);
      uvs.set(mesh.uvs.subarray(a * 8, b * 8), q * 8);
      if (shaded) {
        colors.set(mesh.colors.subarray(a * 12, b * 12), q * 12);
        lights.set(mesh.lights.subarray(a * 4, b * 4), q * 4);
      }
      for (let k = a; k < b; k++, q++) {
        const v = q * 4;
        const i = q * 6;
        if (mesh.flips[k]) {
          indices[i] = v + 1;
          indices[i + 1] = v + 2;
          indices[i + 2] = v + 3;
          indices[i + 3] = v + 1;
          indices[i + 4] = v + 3;
          indices[i + 5] = v;
        } else {
          indices[i] = v;
          indices[i + 1] = v + 1;
          indices[i + 2] = v + 2;
          indices[i + 3] = v;
          indices[i + 4] = v + 2;
          indices[i + 5] = v + 3;
        }
      }
    }
    if (q > start) geometry.addGroup(start * 6, (q - start) * 6, g - from);
  }
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  if (shaded) {
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('blockLight', new BufferAttribute(lights, 1));
  }
  geometry.setIndex(new BufferAttribute(indices, 1));
  const box = new Box3();
  for (const chunk of chunks) {
    const x = X0 + Math.floor(chunk / CHUNKS) * CHUNK;
    const z = Z0 + (chunk % CHUNKS) * CHUNK;
    box.expandByPoint(new Vector3(x, Y0, z)).expandByPoint(new Vector3(x + CHUNK, Y0 + SIZE_Y, z + CHUNK));
  }
  geometry.boundingSphere = box.getBoundingSphere(new Sphere());
  return geometry;
}
