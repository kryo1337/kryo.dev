import { CORNERS, DIRS } from './grid';
import { BLOCK_NORMAL_UNITS, BYTES, COLOR_AT, GROWN_AT, LIGHT_AT, SHADE_UNITS, SHORTS, SIDE_AT, SKY_UNITS, SURFACE_AT, TONE_STEPS } from './packing';
import { LEAVES_GROUP, SURFACE_GROUPS } from './surfaces';

export const DEAD = 255;

export interface QuadList {
  shorts: Int16Array;
  bytes: Int8Array;
  parts: Uint8Array;
}

type Rect = [quad: number, a0: number, a1: number, b0: number, b1: number, merged: number];

const ALONG_A = 1;
const ALONG_B = 2;
const AO_LEVELS = 8;
const PARTS = 3;
const NEAR = 0;
const PLANE = 65536;
const LIGHTS = 32768;
const SHADES = 128;
const LOOKS = AO_LEVELS * SHADES * LIGHTS;

const looks = new Map<number, number>();
const corner = [0, 0, 0, 0];

function lookOf({ shorts, bytes }: QuadList, v: number): number {
  const color = v * BYTES + COLOR_AT;
  return ((bytes[color] >> 4) * SHADES + bytes[color + 1]) * LIGHTS + shorts[v * SHORTS + LIGHT_AT];
}

function flatKey(list: QuadList, q: number): number {
  const { shorts, bytes, parts } = list;
  const j = q * 4 * BYTES;
  const surface = bytes[j + SURFACE_AT];
  const group = SURFACE_GROUPS[surface];
  if (group > LEAVES_GROUP || (group === LEAVES_GROUP && parts[q] === NEAR)) return -1;
  const d = bytes[j + SIDE_AT];
  const axis = d >> 1;
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  for (let k = 0; k < 4; k++) {
    for (let n = 0; n < 3; n++) if (bytes[j + k * BYTES + n] !== DIRS[d][n] * BLOCK_NORMAL_UNITS) return -1;
    corner[CORNERS[d][k][a] * 2 + CORNERS[d][k][b]] = lookOf(list, q * 4 + k);
  }
  const alongA = corner[0] === corner[2] && corner[1] === corner[3];
  const alongB = corner[0] === corner[1] && corner[2] === corner[3];
  if (!alongA && !alongB) return -1;
  const pair = corner[0] * LOOKS + corner[3];
  let look = looks.get(pair);
  if (look === undefined) looks.set(pair, (look = looks.size));
  const ways = (alongA ? ALONG_A : 0) + (alongB ? ALONG_B : 0);
  return (((look * SHADES + surface) * 6 + d) * PARTS + parts[q]) * PLANE * 4 + (shorts[q * 4 * SHORTS + axis] + PLANE / 2) * 4 + ways;
}

function fuse(rects: Rect[], from: 1 | 3, parts: Uint8Array): Rect[] {
  const across = 4 - from;
  rects.sort((r, s) => r[across] - s[across] || r[across + 1] - s[across + 1] || r[from] - s[from]);
  const out: Rect[] = [];
  let last: Rect | undefined;
  for (const rect of rects) {
    if (last && last[across] === rect[across] && last[across + 1] === rect[across + 1] && last[from + 1] === rect[from]) {
      last[from + 1] = rect[from + 1];
      last[5] = 1;
      parts[rect[0]] = DEAD;
    } else out.push((last = rect));
  }
  return out;
}

function writeRect({ shorts, bytes }: QuadList, [q, a0, a1, b0, b1]: Rect) {
  const d = bytes[q * 4 * BYTES + SIDE_AT];
  const axis = d >> 1;
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  for (let k = 0; k < 4; k++) {
    const at = CORNERS[d][k];
    const i = (q * 4 + k) * SHORTS;
    shorts[i + a] = at[a] ? a1 + 1 : a0 - 1;
    shorts[i + b] = at[b] ? b1 + 1 : b0 - 1;
    bytes[(q * 4 + k) * BYTES + GROWN_AT] = 1;
  }
}

export function mergeFlat(list: QuadList, quads: number) {
  looks.clear();
  const planes = new Map<number, Rect[]>();
  for (let q = 0; q < quads; q++) {
    const key = flatKey(list, q);
    if (key < 0) continue;
    const axis = list.bytes[q * 4 * BYTES + SIDE_AT] >> 1;
    const first = q * 4 * SHORTS;
    const third = first + 2 * SHORTS;
    const a = (axis + 1) % 3;
    const b = (axis + 2) % 3;
    const { shorts } = list;
    const rect: Rect = [
      q,
      Math.min(shorts[first + a], shorts[third + a]),
      Math.max(shorts[first + a], shorts[third + a]),
      Math.min(shorts[first + b], shorts[third + b]),
      Math.max(shorts[first + b], shorts[third + b]),
      0,
    ];
    const plane = planes.get(key);
    if (plane) plane.push(rect);
    else planes.set(key, [rect]);
  }
  for (const [key, plane] of planes) {
    const ways = key % 4;
    let rects = plane;
    for (let before = Infinity; rects.length > 1 && rects.length < before; ) {
      before = rects.length;
      if (ways & ALONG_A) rects = fuse(rects, 1, list.parts);
      if (ways & ALONG_B) rects = fuse(rects, 3, list.parts);
    }
    for (const rect of rects) if (rect[5]) writeRect(list, rect);
  }
}

const LIGHT_STEP = 30;
const TONE_STEP = 4;
const BRIGHTEST_TONE = SHADE_UNITS + 1 + TONE_STEPS;
const PAIRS = [
  [0, 1, 3, 2],
  [0, 3, 1, 2],
] as const;

const rounded = (light: number) => Math.round(light / LIGHT_STEP) * LIGHT_STEP;

export function simplify({ shorts, bytes }: QuadList, q: number): boolean {
  const colorAt = (k: number) => (q * 4 + k) * BYTES + COLOR_AT;
  const lightAt = (k: number) => (q * 4 + k) * SHORTS + LIGHT_AT;
  let sky = 0;
  let lamp = 0;
  for (let k = 0; k < 4; k++) {
    const packed = shorts[lightAt(k)];
    sky += Math.floor(packed / SKY_UNITS) / 4;
    lamp += (packed % SKY_UNITS) / 4;
  }
  const light = rounded(lamp) + rounded(sky) * SKY_UNITS;
  for (let k = 0; k < 4; k++) {
    shorts[lightAt(k)] = light;
    if (!light) bytes[colorAt(k)] = SHADE_UNITS;
    const tone = bytes[colorAt(k) + 1];
    if (tone > SHADE_UNITS) bytes[colorAt(k) + 1] = BRIGHTEST_TONE - Math.round((BRIGHTEST_TONE - tone) / TONE_STEP) * TONE_STEP;
  }
  const step = (a: number, b: number) => Math.abs(bytes[colorAt(a)] - bytes[colorAt(b)]);
  const [across, up] = PAIRS.map(([a, b, c, d]) => step(a, b) + step(c, d));
  if (!across || !up) return !across && !up;
  const [a, b, c, d] = PAIRS[across <= up ? 0 : 1];
  bytes[colorAt(a)] = bytes[colorAt(b)] = Math.max(bytes[colorAt(a)], bytes[colorAt(b)]);
  bytes[colorAt(c)] = bytes[colorAt(d)] = Math.max(bytes[colorAt(c)], bytes[colorAt(d)]);
  return false;
}
