import { BLOCK_IDS, BlockId, CODES, Facing, FACINGS, FALLING, LIQUID_KIND, LIQUID_LEVEL, NON_OCCLUDING, OPAQUE, type ModelId, PANE_IDS, SAND_LAYER_IDS, SHAPE_MATERIALS, SOLID, WALL_POST_IDS } from '../map/blocks';
import { hash2, valueNoise } from '../map/noise';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';
import { blockAt, WORLD } from '../map/world-data';
import { DUNE_CELL, isDune, sandNormal, sandTone, sandTop, SANDY, slopeSand } from './dunes';
import { CORNERS, DIRS, LIGHT, SKY, SKY_FULL } from './grid';
import { DEAD, mergeFlat, simplify } from './merge';
import { isModel, modelAt, modelBoxes, type ModelCell } from './models';
import {
  BLOCK_NORMAL_UNITS,
  BYTES,
  COLOR_AT,
  FLOW_UNITS,
  GROWN_AT,
  LIGHT_AT,
  LIGHT_UNITS,
  POSITION_UNITS,
  SHADE_UNITS,
  SHORTS,
  SIDE_AT,
  SKY_UNITS,
  SURFACE_AT,
  TONE_FLOOR,
  TONE_STEPS,
  UV_UNITS,
  WATER_NORMAL_AT,
  WATER_NORMAL_UNITS,
  WATER_SHORTS,
  WATER_UV_AT,
} from './packing';
import { FACE_SURFACES, LEAVES_GROUP, SURFACE_GROUPS, WATER_GROUP } from './surfaces';
import { CHUNK, CHUNKS, SECTOR } from '../map/chunks';

export { WATER_GROUP };

export type Box = readonly [number, number, number, number, number, number];

export interface ChunkMesh {
  groups: Int32Array;
  slots: Int32Array;
  shorts: Int16Array;
  bytes: Int8Array;
  water: Int16Array;
  flips: Uint8Array;
}

export interface Range {
  start: number;
  count: number;
}

export interface Detail {
  near: Range;
  far: Range;
}

interface MeshGroup extends Range {
  material: number;
}

export interface MeshBuffers {
  shorts: Int16Array<ArrayBuffer>;
  bytes: Int8Array<ArrayBuffer> | null;
  indices: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
  groups: MeshGroup[];
  details: Detail[];
  center: [number, number, number];
  radius: number;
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
  ...Object.fromEntries(SAND_LAYER_IDS.map((id, i) => [id, [[0, 0, 0, 1, (i + 1) / 8, 1]]])),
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

function paneDrawBoxes(x: number, y: number, z: number): Box[] {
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

const fenceDrawBoxes = (x: number, y: number, z: number) => fenceShape(x, y, z, [0, 1], FENCE_RAILS, PANE_BAND);

const CHAIN_PLANES: Box[] = [
  [0.4375, 0, 0.5, 0.5625, 1, 0.5],
  [0.5, 0, 0.4375, 0.5, 1, 0.5625],
];

export function drawBoxes(id: BlockId, x: number, y: number, z: number): Box[] {
  if (id === 'hedge') return [[0, 0, 0, 1, 0.42 + hash2(x, z) * 0.3, 1]];
  if (PANES.has(id)) return paneDrawBoxes(x, y, z);
  if (id === 'fenceWood') return fenceDrawBoxes(x, y, z);
  if (id === 'chain') return CHAIN_PLANES;
  if (isModel(id)) return modelBoxes(id, x, y, z);
  return SHAPES[id] ?? FULL;
}

const AO_CURVE = [0.18, 0.33, 0.58, 1].map((brightness) => Math.round(brightness * SHADE_UNITS));

const WATER = LIQUID_KIND[CODES.water];
const LAVA = LIQUID_KIND[CODES.lava];
const WATER_SURFACE = FACE_SURFACES.water.top;
const LAVA_SURFACE = FACE_SURFACES.lava.top;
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

const LEAFY = Uint8Array.of(0, ...BLOCK_IDS.map((id, i) => (OPAQUE[i + 1] && SURFACE_GROUPS[FACE_SURFACES[id].side] === LEAVES_GROUP ? 1 : 0)));
const STILL = OPAQUE.map((opaque, code) => (LEAFY[code] ? 0 : opaque));

function blocksAt(x: number, y: number, z: number, sandy: boolean): number {
  const code = codeAt(x, y, z);
  return OPAQUE[code] && !(sandy && SANDY[code]) ? 1 : 0;
}

let lightSum = 0;
let skySum = 0;
let lightCount = 0;

function addLight(x: number, y: number, z: number) {
  const i = cellAt(x, y, z);
  if (i === OUTSIDE || (i >= 0 && OPAQUE[WORLD.voxels.codes[i]])) return;
  lightSum += i === ABOVE ? 0 : LIGHT[i];
  skySum += i === ABOVE ? SKY_FULL : SKY[i];
  lightCount++;
}

export const PARTS = { near: 0, far: 1, both: 2 };
const SPLIT_GROUPS = LEAVES_GROUP + 1;
const SPLIT_SLOTS = SPLIT_GROUPS * 2;
const SLOTS = SPLIT_SLOTS + WATER_GROUP - SPLIT_GROUPS;

let part = PARTS.both;
const packedLight = () =>
  lightCount ? Math.floor((lightSum * LIGHT_UNITS) / (lightCount * 15)) + SKY_UNITS * Math.floor((skySum * LIGHT_UNITS) / (lightCount * SKY_FULL)) : 0;

let quads = 0;
let waterQuads = 0;
let sShorts = new Int16Array(0);
let sBytes = new Int8Array(0);
let sFlips = new Uint8Array(0);
let sParts = new Uint8Array(0);
let sWater = new Int16Array(0);
let sWaterFlips = new Uint8Array(0);

function grown<T extends Int16Array | Int8Array | Uint8Array>(array: T, size: number): T {
  if (size <= array.length) return array;
  const larger = new (array.constructor as new (length: number) => T)(Math.max(size, array.length * 2));
  larger.set(array);
  return larger;
}

function addQuad(water: boolean): number {
  if (water) {
    sWater = grown(sWater, (waterQuads + 1) * 4 * WATER_SHORTS);
    sWaterFlips = grown(sWaterFlips, waterQuads + 1);
    return waterQuads++;
  }
  sShorts = grown(sShorts, (quads + 1) * 4 * SHORTS);
  sBytes = grown(sBytes, (quads + 1) * 4 * BYTES);
  sFlips = grown(sFlips, quads + 1);
  sParts = grown(sParts, quads + 1);
  sParts[quads] = part;
  return quads++;
}

const isWater = (surface: number) => SURFACE_GROUPS[surface] === WATER_GROUP;

const ao = [0, 0, 0, 0];
const p = [0, 0, 0];

function writeVertex(surface: number, v: number, x: number, y: number, z: number, d: number, nx: number, ny: number, nz: number) {
  const water = isWater(surface);
  const at = water ? sWater : sShorts;
  const i = v * (water ? WATER_SHORTS : SHORTS);
  at[i] = Math.round((x + p[0]) * POSITION_UNITS);
  at[i + 1] = Math.round((y + p[1]) * POSITION_UNITS);
  at[i + 2] = Math.round((z + p[2]) * POSITION_UNITS);
  if (water) {
    sWater[i + WATER_NORMAL_AT] = Math.round(nx * WATER_NORMAL_UNITS);
    sWater[i + WATER_NORMAL_AT + 1] = Math.round(ny * WATER_NORMAL_UNITS);
    sWater[i + WATER_NORMAL_AT + 2] = Math.round(nz * WATER_NORMAL_UNITS);
    sWater[i + WATER_UV_AT] = Math.round((d === 0 ? 1 - p[2] : d === 1 ? p[2] : d === 5 ? 1 - p[0] : p[0]) * UV_UNITS);
    sWater[i + WATER_UV_AT + 1] = Math.round((d === 2 ? 1 - p[2] : d === 3 ? p[2] : p[1]) * UV_UNITS);
    return;
  }
  const j = v * BYTES;
  sBytes[j] = Math.round(nx * BLOCK_NORMAL_UNITS);
  sBytes[j + 1] = Math.round(ny * BLOCK_NORMAL_UNITS);
  sBytes[j + 2] = Math.round(nz * BLOCK_NORMAL_UNITS);
  sBytes[j + SURFACE_AT] = surface;
  sBytes[j + SIDE_AT] = d;
  sBytes[j + GROWN_AT] = 0;
}

function emitFace(surface: number, x: number, y: number, z: number, b: Box, d: number, shaded: boolean, sandy = false) {
  const water = isWater(surface);
  const q = addQuad(water);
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
    if (sandy) {
      slopeSand(x + p[0], y + p[1], z + p[2], d);
      writeVertex(surface, v, x, y, z, d, sandNormal[0], sandNormal[1], sandNormal[2]);
    } else writeVertex(surface, v, x, y, z, d, n[0], n[1], n[2]);
    if (!shaded) continue;
    const s1 = side(p[t1]);
    const s2 = side(p[t2]);
    const ax = s1 * u1[0];
    const ay = s1 * u1[1];
    const az = s1 * u1[2];
    const cx = s2 * u2[0];
    const cy = s2 * u2[1];
    const cz = s2 * u2[2];
    const o1 = s1 ? blocksAt(bx + ax, by + ay, bz + az, sandy) : 0;
    const o2 = s2 ? blocksAt(bx + cx, by + cy, bz + cz, sandy) : 0;
    const o3 = s1 && s2 ? blocksAt(bx + ax + cx, by + ay + cy, bz + az + cz, sandy) : 0;
    const level = o1 && o2 ? 0 : 3 - (o1 + o2 + o3);
    ao[k] = level;
    sBytes[v * BYTES + COLOR_AT] = AO_CURVE[sandy && axis !== 1 ? 3 : level];
    sBytes[v * BYTES + COLOR_AT + 1] = deep || (wet && p[1] === b[1]) ? 0 : SHADE_UNITS;
    lightSum = skySum = lightCount = 0;
    addLight(bx, by, bz);
    if (s1) addLight(bx + ax, by + ay, bz + az);
    if (s2) addLight(bx + cx, by + cy, bz + cz);
    if (s1 && s2 && !(o1 && o2)) addLight(bx + ax + cx, by + ay + cy, bz + az + cz);
    sShorts[v * SHORTS + LIGHT_AT] = packedLight();
  }
  (water ? sWaterFlips : sFlips)[q] = shaded && ao[0] + ao[2] < ao[1] + ao[3] ? 1 : 0;
}

const toneByte = (tone: number) => SHADE_UNITS + 1 + Math.round(Math.min(1, Math.max(0, (tone - TONE_FLOOR) / (1 - TONE_FLOOR))) * TONE_STEPS);

function paintTone(tone: number) {
  const value = toneByte(tone);
  for (let k = 0; k < 4; k++) {
    const at = ((quads - 1) * 4 + k) * BYTES + COLOR_AT + 1;
    if (sBytes[at]) sBytes[at] = value;
  }
}

function meshModel(c: number, id: ModelId, x: number, y: number, z: number) {
  part = PARTS.near;
  meshModelCells(modelAt(id, x, y, z), c, id, x, y, z, false);
  part = PARTS.far;
  meshModelCells(modelAt(id, x, y, z, true), c, id, x, y, z, true);
  part = PARTS.both;
}

function meshModelCells(cells: ModelCell[], c: number, id: ModelId, x: number, y: number, z: number, coarse: boolean) {
  for (const { offset, quads: faces } of cells) {
    const cx = x + offset[0];
    const cy = y + offset[1];
    const cz = z + offset[2];
    if (opaqueAt(cx, cy, cz)) continue;
    for (const { box, dir, material, shade, joined } of faces) {
      if (onBoundary(box, dir)) {
        const [dx, dy, dz] = DIRS[dir];
        if (opaqueAt(cx + dx, cy + dy, cz + dz) && !LEAFY[codeAt(cx + dx, cy + dy, cz + dz)]) continue;
        if (codeAt(x + dx, y + dy, z + dz) === c && (joined || coveredAcross(modelBoxes(id, x + dx, y + dy, z + dz, coarse), box, dir))) continue;
      }
      const surfaces = FACE_SURFACES[material];
      const surface = dir === 2 ? surfaces.top : dir === 3 ? surfaces.bottom : surfaces.side;
      if (coarse && SURFACE_GROUPS[surface] > LEAVES_GROUP) continue;
      emitFace(surface, cx, cy, cz, box, dir, true);
      if (shade < 1) paintTone(shade);
    }
  }
}

function bondSurface(id: BlockId, x: number, y: number, z: number, d: number): number {
  const along = (d < 2 ? z : x) + (y & 1);
  const across = d < 2 ? x : z;
  const left = ((along & 1) === 0) === (d === 1 || d === 4);
  paintedTone = 0.8 + 0.2 * hash2((along >> 1) * 7 + across * 3, y * 13 + across);
  return left ? FACE_SURFACES[id].side : FACE_SURFACES[id].bond!;
}

let paintedTone = 1;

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
    const v = q * 4 + k;
    sBytes[v * BYTES + COLOR_AT] = Math.round(fx * FLOW_UNITS);
    sBytes[v * BYTES + COLOR_AT + 1] = Math.round(fz * FLOW_UNITS);
    sShorts[v * SHORTS + LIGHT_AT] = 0;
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

function emitFlow(surface: number, x: number, y: number, z: number, d: number, top: number[], bottom: number[]) {
  const water = isWater(surface);
  const q = addQuad(water);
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
    const corner = CORNERS[d][k];
    const m = corner[0] + 2 * corner[2];
    p[0] = corner[0];
    p[1] = corner[1] ? top[m] : bottom[m];
    p[2] = corner[2];
    writeVertex(surface, q * 4 + k, x, y, z, d, nx, ny, nz);
  }
  (water ? sWaterFlips : sFlips)[q] = d === 2 && Math.abs(top[3] - top[0]) < Math.abs(top[2] - top[1]) ? 1 : 0;
}

function meshFlow(kind: number, x: number, y: number, z: number) {
  const surface = kind === WATER ? WATER_SURFACE : LAVA_SURFACE;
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
    emitFlow(surface, x, y, z, d, cellTop, bottom);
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
  if (isModel(id)) {
    meshModel(c, id, x, y, z);
    return;
  }
  const sandy = SANDY[c] === 1;
  const patchy = id === 'rock' || id === 'rockDark';
  const patch = sandy ? sandTone(x, y, z) : patchy ? 0.8 + 0.2 * valueNoise(x + y * 3, z - y * 2, 5) : 1;
  const liquid = kind !== 0;
  const covered = liquid && kindAt(x, y + 1, z) === kind;
  const boxes = liquid ? (covered ? FULL : WATER_LOW) : drawBoxes(id, x, y, z);
  const faces = FACE_SURFACES[id];
  for (const b of boxes) {
    for (let d = 0; d < 6; d++) {
      if (boxes.length > 1 && coveredWithin(boxes, b, d)) continue;
      if (onBoundary(b, d)) {
        const [dx, dy, dz] = DIRS[d];
        const next = codeAt(x + dx, y + dy, z + dz);
        if (opaqueAt(x + dx, y + dy, z + dz) && (LEAFY[c] || !LEAFY[next])) continue;
        if (liquid && LIQUID_KIND[next] === kind) {
          if (!dy && covered && kindAt(x + dx, y + 1, z + dz) !== kind) {
            emitFace(faces.side, x, y, z, LIP, d, false);
            if (kind === LAVA) paintFlow(x, y, z);
          }
          continue;
        }
        if (!liquid && next === c && coveredAcross(drawBoxes(id, x + dx, y + dy, z + dz), b, d)) continue;
        if (sandy && SANDY[next] && coveredAcross(drawBoxes(BLOCK_IDS[next - 1], x + dx, y + dy, z + dz), b, d)) continue;
      }
      paintedTone = patch;
      const sideSurface = faces.bond !== undefined && d !== 2 && d !== 3 ? bondSurface(id, x, y, z, d) : faces.side;
      emitFace(d === 2 ? faces.top : d === 3 ? faces.bottom : sideSurface, x, y, z, b, d, !liquid, sandy && d !== 3);
      if (paintedTone < 1) paintTone(paintedTone);
      if (kind === LAVA) paintFlow(x, y, z);
    }
  }
}

function emitTops(x0: number, y: number, z0: number, outline: number[][]) {
  for (let i = 1; i < outline.length - 1; i += 2) {
    const q = addQuad(true);
    sWaterFlips[q] = 0;
    [outline[0], outline[i], outline[i + 1], outline[i + 2] ?? outline[i + 1]].forEach(([x, z], k) => {
      p[0] = x;
      p[1] = WATER_TOP;
      p[2] = z;
      writeVertex(WATER_SURFACE, q * 4 + k, x0, y, z0, 2, 0, 1, 0);
    });
  }
}

function emitTopRect(x0: number, y: number, z0: number, x: number, z: number, w: number, h: number) {
  const right = x + w;
  const far = z + h;
  if (w === 1 || h === 1) {
    for (let i = 0; i < w * h; i++) {
      const a = w > 1 ? x + i : x;
      const b = w > 1 ? z : z + i;
      emitTops(x0, y, z0, [[a, b + 1], [a + 1, b + 1], [a + 1, b], [a, b]]);
    }
    return;
  }
  const edge = Array.from({ length: h + 1 }, (_, i) => i);
  emitTops(x0, y, z0, [[x + 1, z], ...edge.map((i) => [x, z + i]), [x + 1, far]]);
  for (let i = x + 1; i < right - 1; i++) emitTops(x0, y, z0, [[i, far], [i + 1, far], [i + 1, z], [i, z]]);
  emitTops(x0, y, z0, [[right - 1, far], ...edge.map((i) => [right, far - i]), [right - 1, z]]);
}

function mergeStillTops(x0: number, z0: number) {
  const level = sWater[1];
  const open = new Uint8Array(CHUNK * CHUNK);
  for (let v = 0; v < waterQuads * 4; v++) {
    const i = v * WATER_SHORTS;
    if (sWater[i + 1] !== level || sWater[i + WATER_NORMAL_AT + 1] !== WATER_NORMAL_UNITS) return;
    if (v % 4 === 3) open[(sWater[i] / POSITION_UNITS - x0) * CHUNK + sWater[i + 2] / POSITION_UNITS - z0] = 1;
  }
  waterQuads = 0;
  for (let x = 0; x < CHUNK; x++) {
    for (let z = 0; z < CHUNK; z++) {
      if (!open[x * CHUNK + z]) continue;
      let h = 1;
      while (z + h < CHUNK && open[x * CHUNK + z + h]) h++;
      let w = 1;
      while (x + w < CHUNK && open.subarray((x + w) * CHUNK + z, (x + w) * CHUNK + z + h).every(Boolean)) w++;
      for (let i = x; i < x + w; i++) open.fill(0, i * CHUNK + z, i * CHUNK + z + h);
      emitTopRect(x0, level / POSITION_UNITS - WATER_TOP, z0, x, z, w, h);
    }
  }
}

const DUNE_SURFACE = FACE_SURFACES.sand.top;
const SKIRT = 1.5;
const SIDES = [0, 1, 4, 5];
const SECTOR_BLOCKS = SECTOR * CHUNK;

function duneVertex(v: number, x: number, z: number, drop: number, d: number): number {
  let height = 0;
  let tone = 0;
  let count = 0;
  lightSum = skySum = lightCount = 0;
  for (let k = 0; k < 4; k++) {
    const cx = x - (k & 1);
    const cz = z - (k >> 1);
    if (cellAt(cx, Y0, cz) === OUTSIDE) continue;
    const top = sandTop(cx, cz);
    height += top;
    tone += sandTone(cx, Math.ceil(top) - 1, cz);
    addLight(cx, Math.floor(top), cz);
    count++;
  }
  height /= count;
  slopeSand(x, height, z, 2);
  p[0] = p[1] = p[2] = 0;
  writeVertex(DUNE_SURFACE, v, x, height - drop, z, d, sandNormal[0], sandNormal[1], sandNormal[2]);
  sBytes[v * BYTES + COLOR_AT] = SHADE_UNITS;
  sBytes[v * BYTES + COLOR_AT + 1] = toneByte(tone / count);
  sShorts[v * SHORTS + LIGHT_AT] = packedLight();
  return height;
}

function emitDune(cx: number, cz: number) {
  const x = cx + X0;
  const z = cz + Z0;
  const q = addQuad(false);
  const [h0, h1, h2, h3] = CORNERS[2].map((corner, k) => duneVertex(q * 4 + k, x + corner[0] * DUNE_CELL, z + corner[2] * DUNE_CELL, 0, 2));
  sFlips[q] = Math.abs(h0 - h2) > Math.abs(h1 - h3) ? 1 : 0;
  for (const d of SIDES) {
    const [dx, , dz] = DIRS[d];
    const nx = cx + dx * DUNE_CELL;
    const nz = cz + dz * DUNE_CELL;
    if (nx < 0 || nz < 0 || nx >= SIZE_X || nz >= SIZE_Z) continue;
    const border = Math.floor(nx / SECTOR_BLOCKS) !== Math.floor(cx / SECTOR_BLOCKS) || Math.floor(nz / SECTOR_BLOCKS) !== Math.floor(cz / SECTOR_BLOCKS);
    if (!border && isDune(nx, nz)) continue;
    const s = addQuad(false);
    CORNERS[d].forEach((corner, k) => duneVertex(s * 4 + k, x + corner[0] * DUNE_CELL, z + corner[2] * DUNE_CELL, corner[1] ? 0 : SKIRT, d));
    sFlips[s] = 0;
  }
}

function emitDuneBank(cx: number, cz: number) {
  const x = cx + X0;
  const z = cz + Z0;
  for (const d of SIDES) {
    const [dx, , dz] = DIRS[d];
    if (!isDune(cx + dx, cz + dz)) continue;
    const top = Math.min(sandTop(x, z), sandTop(x + dx, z + dz));
    const q = addQuad(false);
    sFlips[q] = 0;
    CORNERS[d].forEach((corner, k) => {
      const v = q * 4 + k;
      duneVertex(v, x + corner[0], z + corner[2], 0, d);
      sShorts[v * SHORTS + 1] = Math.round((top - (corner[1] ? 0 : SKIRT)) * POSITION_UNITS);
    });
  }
}

function splitDetail() {
  const count = quads;
  for (let q = 0; q < count; q++) {
    if (sParts[q] !== PARTS.both || SURFACE_GROUPS[sBytes[q * 4 * BYTES + SURFACE_AT]] > LEAVES_GROUP) continue;
    sParts[q] = PARTS.near;
    part = PARTS.far;
    const copy = addQuad(false);
    sShorts.copyWithin(copy * 4 * SHORTS, q * 4 * SHORTS, (q + 1) * 4 * SHORTS);
    sBytes.copyWithin(copy * 4 * BYTES, q * 4 * BYTES, (q + 1) * 4 * BYTES);
    sFlips[copy] = simplify({ shorts: sShorts, bytes: sBytes, parts: sParts }, copy) ? 0 : sFlips[q];
  }
  part = PARTS.both;
}

function pack(): ChunkMesh {
  const slotOf = (q: number) => {
    const group = SURFACE_GROUPS[sBytes[q * 4 * BYTES + SURFACE_AT]];
    return group < SPLIT_GROUPS ? group * 2 + sParts[q] : SPLIT_SLOTS + group - SPLIT_GROUPS;
  };
  const starts = new Int32Array(SLOTS + 1);
  for (let q = 0; q < quads; q++) if (sParts[q] !== DEAD) starts[slotOf(q) + 1]++;
  for (let g = 1; g <= SLOTS; g++) starts[g] += starts[g - 1];
  const total = starts[SLOTS];
  const next = starts.slice();
  const mesh: ChunkMesh = {
    groups: Int32Array.of(0, starts[2], ...starts.subarray(SPLIT_SLOTS), total + waterQuads),
    slots: Int32Array.of(...starts, total + waterQuads),
    shorts: new Int16Array(total * 4 * SHORTS),
    bytes: new Int8Array(total * 4 * BYTES),
    water: sWater.slice(0, waterQuads * 4 * WATER_SHORTS),
    flips: new Uint8Array(total + waterQuads),
  };
  for (let q = 0; q < quads; q++) {
    if (sParts[q] === DEAD) continue;
    const t = next[slotOf(q)]++;
    for (let k = 0; k < 4 * SHORTS; k++) mesh.shorts[t * 4 * SHORTS + k] = sShorts[q * 4 * SHORTS + k];
    for (let k = 0; k < 4 * BYTES; k++) mesh.bytes[t * 4 * BYTES + k] = sBytes[q * 4 * BYTES + k];
    mesh.flips[t] = sFlips[q];
  }
  mesh.flips.set(sWaterFlips.subarray(0, waterQuads), total);
  return mesh;
}

export function meshChunk(chunk: number, merged = true): ChunkMesh | null {
  const codes = WORLD.voxels.codes;
  const x0 = Math.floor(chunk / CHUNKS) * CHUNK;
  const z0 = (chunk % CHUNKS) * CHUNK;
  quads = 0;
  waterQuads = 0;
  for (let sx = x0; sx < x0 + CHUNK; sx++) {
    for (let sz = z0; sz < z0 + CHUNK; sz++) {
      const base = (sx * SIZE_Z + sz) * SIZE_Y;
      let lo = 0;
      while (lo < SIZE_Y && !codes[base + lo]) lo++;
      if (lo === SIZE_Y) continue;
      let hi = SIZE_Y - 1;
      while (!codes[base + hi]) hi--;
      const dune = isDune(sx, sz);
      part = PARTS.far;
      if (!dune) emitDuneBank(sx, sz);
      else if (sx % DUNE_CELL === 0 && sz % DUNE_CELL === 0) emitDune(sx, sz);
      part = dune ? PARTS.near : PARTS.both;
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
  if (waterQuads) mergeStillTops(x0 + X0, z0 + Z0);
  splitDetail();
  if (merged) mergeFlat({ shorts: sShorts, bytes: sBytes, parts: sParts }, quads);
  part = PARTS.both;
  return quads || waterQuads ? pack() : null;
}

export function packChunks(meshes: readonly (ChunkMesh | null)[], chunks: readonly number[], water: boolean): MeshBuffers | null {
  const from = water ? SLOTS : 0;
  const to = water ? SLOTS + 1 : SLOTS;
  let total = 0;
  for (const chunk of chunks) {
    const mesh = meshes[chunk];
    if (mesh) total += mesh.slots[to] - mesh.slots[from];
  }
  if (!total) return null;
  const size = 4 * (water ? WATER_SHORTS : SHORTS);
  const shorts = new Int16Array(total * size);
  const bytes = water ? null : new Int8Array(total * 4 * BYTES);
  const indices = total * 4 < 65536 ? new Uint16Array(total * 6) : new Uint32Array(total * 6);
  const starts: number[] = [];
  let q = 0;
  for (let slot = from; slot < to; slot++) {
    starts.push(q);
    for (const chunk of chunks) {
      const mesh = meshes[chunk];
      if (!mesh) continue;
      const a = mesh.slots[slot];
      const b = mesh.slots[slot + 1];
      if (a === b) continue;
      const first = mesh.slots[from];
      shorts.set((water ? mesh.water : mesh.shorts).subarray((a - first) * size, (b - first) * size), q * size);
      bytes?.set(mesh.bytes.subarray(a * 4 * BYTES, b * 4 * BYTES), q * 4 * BYTES);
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
  }
  starts.push(q);
  const range = (a: number, b: number): Range => ({ start: starts[a] * 6, count: (starts[b] - starts[a]) * 6 });
  const details: Detail[] = [];
  const groups: MeshGroup[] = [];
  if (water) groups.push({ ...range(0, 1), material: 0 });
  for (let g = 0; !water && g < SPLIT_GROUPS; g++) {
    const [near, far] = [range(g * 2, g * 2 + 1), range(g * 2 + 1, g * 2 + 2)];
    if (!near.count && !far.count) continue;
    details.push({ near, far });
    groups.push({ ...near, material: g });
  }
  for (let slot = SPLIT_SLOTS; !water && slot < SLOTS; slot++) {
    const { start, count } = range(slot, slot + 1);
    if (count) groups.push({ start, count, material: slot - SPLIT_SLOTS + SPLIT_GROUPS });
  }
  const xs = chunks.map((chunk) => X0 + Math.floor(chunk / CHUNKS) * CHUNK);
  const zs = chunks.map((chunk) => Z0 + (chunk % CHUNKS) * CHUNK);
  const min = [Math.min(...xs), Y0, Math.min(...zs)];
  const max = [Math.max(...xs) + CHUNK, Y0 + SIZE_Y, Math.max(...zs) + CHUNK];
  const middle = (a: number) => ((min[a] + max[a]) / 2) * POSITION_UNITS;
  return {
    shorts,
    bytes,
    indices,
    groups,
    details,
    center: [middle(0), middle(1), middle(2)],
    radius: (Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2) * POSITION_UNITS,
  };
}
