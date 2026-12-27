import { AXES, AXIS_MODELS, type BlockId, FACING_MODELS, FACINGS, MODEL_IDS, type ModelId, PLAIN_MODELS, WIDE_MODEL_IDS } from '../map/blocks';
import type { Box } from './mesher';

export const CUBES = 8;
const CELL = CUBES ** 3;

export type Fill = (x: number, y: number, z: number) => BlockId | null;

interface Design {
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  fill: Fill;
  shade?: (x: number, y: number, z: number) => number;
  height?: number;
  open?: boolean;
  coarse?: readonly [step: number, share: number];
}

export interface ModelQuad {
  box: Box;
  dir: number;
  material: BlockId;
  shade: number;
  joined: boolean;
}

export interface ModelCell {
  offset: readonly [number, number, number];
  quads: ModelQuad[];
  boxes: Box[];
}

const wrap = (v: number, n: number) => ((v % n) + n) % n;

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

const TILE = 48;

function gridPattern(u: number, v: number): boolean {
  if (u % 6 < 1 || v % 24 < 1) return true;
  const bay = Math.floor(u / 6);
  const row = Math.floor(v / 4);
  if (v % 4 < 1 && hash(bay, row) > 0.42) return true;
  const block = hash(bay + 31, row + 7);
  if (block > 0.8) return true;
  if (block > 0.7) return u % 6 < 4;
  for (const [cu, cv, r] of [[12, 14, 8], [36, 34, 9.5], [33, 9, 5.5], [9, 38, 6]]) {
    const d = Math.hypot(u + 0.5 - cu, v + 0.5 - cv);
    if (Math.abs(d - r) < 0.9) return true;
    if (d < r && hash(cu, cv) > 0.5 && d < r * 0.45) return true;
  }
  return false;
}

function starPattern(u: number, v: number): boolean {
  const x = Math.abs((u % 16) - 7.5);
  const y = Math.abs((v % 16) - 7.5);
  const square = Math.max(x, y);
  const diamond = (x + y) * Math.SQRT1_2;
  const outline = Math.max(Math.min(square, diamond) - 4.6, Math.max(square, diamond) - 6.6);
  if (Math.abs(outline) < 0.75) return true;
  if (Math.max(square, diamond) < 1.6) return true;
  return Math.min(x, y) < 1 && square > 5;
}

const lattice = (pattern: (u: number, v: number) => boolean): Design[] =>
  Array.from({ length: (TILE / CUBES) ** 2 }, (_, i) => {
    const cu = Math.floor(i / (TILE / CUBES)) * CUBES;
    const cv = (i % (TILE / CUBES)) * CUBES;
    return {
      from: [0, 0, 3],
      to: [8, 8, 5],
      fill: (x, y) => (pattern(cu + x, cv + y) ? 'bronze' : null),
      open: true,
    };
  });

function carpetColor(u: number, v: number): BlockId {
  const edge = Math.min(v, 39 - v);
  if (edge < 1) return 'clothDark';
  if (edge < 2) return 'clothSand';
  if (edge < 6) return (wrap(u, 8) + (edge - 2)) % 8 < 3 ? 'clothSand' : 'clothDark';
  if (edge < 7) return 'clothSand';
  const x = Math.abs(wrap(u, 48) - 23.5);
  const y = Math.abs(v - 19.5);
  const box = Math.max(x * 0.62, y);
  const line = (r: number) => Math.abs(box - r) < 0.55;
  if (line(10.5) || line(8.5)) return 'clothSand';
  if (Math.abs(x + y - 6.5) < 1) return 'clothSand';
  if (x + y < 3) return 'clothDark';
  if (box > 9 && box < 10) return 'clothDark';
  if (x > 17 && Math.min(wrap(x, 6), y) < 1) return 'clothSand';
  return 'clothRed';
}

const RELIEF = { width: 112, height: 64 };

function reliefDepth(u: number, v: number): number {
  const { width, height } = RELIEF;
  const edge = Math.min(u, v, width - 1 - u, height - 1 - v);
  if (edge < 2) return 3;
  const sx = u - 30;
  const sy = v - 44;
  const r = Math.hypot(sx, sy);
  if (r < 5) return 4;
  if (r < 6.4) return 1;
  if (r < 8) return 3;
  const angle = Math.atan2(sy, sx);
  const ray = Math.abs(Math.sin(angle * 14 + Math.sin(r * 0.12) * 0.7));
  const reach = 24 + 7 * Math.abs(Math.sin(angle * 3 + 1));
  let depth = r < reach && ray > 0.62 ? 2 : 1;
  for (let k = 0; k < 5; k++) {
    const start = 28 + k * 5;
    const flow = start + 26 * Math.sin((height - v) * 0.052 + 0.35) + 6 * Math.sin((height - v) * 0.16 + k * 0.4);
    if (Math.abs(u - flow) < 1.5) depth = 4;
    else if (Math.abs(u - flow) < 2.6 && depth < 4) depth = 2;
  }
  for (const [cu, cv, a, b, lean] of [[84, 33, 9, 17, 0.35], [97, 40, 6, 13, 0.2], [70, 17, 6, 9, -0.3]]) {
    const du = u - cu - (v - cv) * lean;
    const e = Math.hypot(du / a, (v - cv) / b);
    if (e < 1.08) depth = e > 0.86 ? 4 : e > 0.7 ? 1 : e > 0.52 ? 3 : e > 0.36 ? 1 : 3;
  }
  return depth;
}

const RING = { inner: 52, outer: 84, slot: 12, depth: 12 };

function ringDepth(u: number, v: number): number {
  const slot = v > 0 && Math.abs(u) < RING.slot + 22;
  const r = Math.hypot(u, v);
  const inSlot = v > 0 && Math.abs(u) < RING.slot;
  const d = slot && r > RING.inner ? Math.min(r - RING.inner, Math.abs(u) - RING.slot) : r - RING.inner;
  if (inSlot || d < 0 || r > RING.outer) return 0;
  const step = Math.floor(d / 4);
  const groove = d % 4 < 1 ? 2 : 0;
  return Math.max(1, Math.min(RING.depth, 3 + step * 1.5) - groove - (r > RING.outer - 3 ? 5 : 0));
}

const PANEL = { half: 28, height: 48, depth: 5 };

function triangleDepth(u: number, v: number): number {
  const inside = Math.min(v, (PANEL.height - 1 - v) * 0.5 - (Math.abs(u) - 1) * 0.86);
  if (inside < 0) return 0;
  const ring = Math.floor(inside / 2.4);
  if (ring >= 5) return 2;
  return PANEL.depth - ring + (inside % 2.4 < 0.8 ? -1 : 0);
}

function monolithAt(x: number, y: number, z: number): BlockId | null {
  const u = Math.abs(x - 3.5);
  const w = Math.abs(z - 3.5);
  if (y < 9) return u < 17 + y * 0.8 && w < 6 + y * 0.35 ? (y === 8 || y === 0 ? 'bronze' : 'verdigris') : null;
  const half = 11 - (y - 9) * 0.085;
  if (u > half || w > 5.6 - (y - 9) * 0.03) return null;
  if (y < 40 && u < 4.4 - (y - 9) * 0.1) return w < 1 && y < 38 ? 'bronze' : null;
  if (z > 7 && Math.abs(u - half + 2.6) < 0.6) return null;
  return y > 74 ? 'bronze' : 'verdigris';
}

const CROWN = { reach: 32, drop: 18, rise: 12, fronds: 9 };

const crown = new Map<string, number>();
for (let k = 0; k < CROWN.fronds; k++) {
  const angle = ((k + hash(k, 7) * 0.5) / CROWN.fronds) * Math.PI * 2;
  const length = 23 + hash(k, 3) * 6;
  const lift = 14 + hash(k, 5) * 12;
  for (let t = 0; t <= 1; t += 0.02) {
    const along = 1 + length * t;
    const height = lift * t - (lift + 13) * t * t;
    const width = Math.min(3.4, 1 + t * 9, (1.05 - t) * 7);
    for (let s = -width; s <= width; s += 0.5) {
      if (Math.floor(along) % 6 < 2 && Math.abs(s) > 1.6) continue;
      const x = Math.floor((4 + Math.cos(angle) * along - Math.sin(angle) * s) / 2);
      const z = Math.floor((4 + Math.sin(angle) * along + Math.cos(angle) * s) / 2);
      const y = Math.round((height - Math.abs(s) * 0.7) / 2) * 2;
      crown.set(`${x},${z}`, Math.max(y, crown.get(`${x},${z}`) ?? -99));
    }
  }
}

function crownAt(x: number, y: number, z: number): boolean {
  const top = crown.get(`${x},${z}`);
  if (top === undefined || y > top) return false;
  const around = [`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`].map((key) => crown.get(key) ?? top);
  return y >= Math.min(top, Math.min(...around) + 1);
}

const SPIKES = Array.from({ length: 15 }, (_, k) => {
  const angle = k * 2.4;
  const lean = 0.35 + (k / 15) * 0.95;
  return [Math.cos(angle) * Math.sin(lean), Math.cos(lean), Math.sin(angle) * Math.sin(lean)] as const;
});

function agaveAt(x: number, y: number, z: number): BlockId | null {
  const p = [x - 3.5, y, z - 3.5];
  for (const spike of SPIKES) {
    const along = p[0] * spike[0] + p[1] * spike[1] + p[2] * spike[2];
    if (along < 0 || along > 10) continue;
    const off = Math.hypot(p[0] - spike[0] * along, p[1] - spike[1] * along, p[2] - spike[2] * along);
    if (off < 1.05 - along * 0.05) return along > 8 ? 'leavesDry' : 'palmLeaf';
  }
  return null;
}

const RADIUS = 14;
const WEDGE = [4, 0.35] as const;

const DESIGNS: Record<(typeof AXIS_MODELS)[number] | (typeof FACING_MODELS)[number] | (typeof PLAIN_MODELS)[number], Design[]> = {
  latticeGrid: lattice(gridPattern),
  latticeStar: lattice(starPattern),
  carpet: [{ from: [0, 0, -16], to: [48, 1, 24], fill: (x, _, z) => carpetColor(x, z + 16), height: 0.5 }],
  reliefSun: [
    {
      from: [-56, 0, 0],
      to: [56, 64, 5],
      fill: (x, y, z) => (z < reliefDepth(x + 56, y) ? 'bronze' : null),
      shade: (x, y, z) => 0.52 + (z / 3) * 0.48,
    },
  ],
  frieze: [
    {
      from: [0, 0, 0],
      to: [8, 8, 3],
      fill: (x, y, z) => {
        const triangle = Math.abs(x - 3.5) * 1.6 + y;
        const depth = y < 1 || y > 6 ? 3 : triangle < 6.4 && triangle > 4.6 ? 3 : triangle <= 3 ? 2 : 1;
        return z < depth ? 'sandstone' : null;
      },
      shade: (_, __, z) => 0.62 + z * 0.19,
    },
  ],
  sunRing: [
    {
      from: [4 - RING.outer, 4 - RING.outer, 0],
      to: [4 + RING.outer, 4 + RING.outer, RING.depth],
      fill: (x, y, z) => (z < ringDepth(x - 3.5, y - 3.5) ? 'plasterSand' : null),
      shade: (x, y, z) => 0.7 + (z / RING.depth) * 0.3,
    },
  ],
  stoneTable: [
    {
      from: [-10, 0, -4],
      to: [18, 8, 12],
      fill: (x, y, z) => {
        const u = Math.abs(x - 3.5);
        const w = Math.abs(z - 3.5);
        if (y < 1) return u < 9 && w < 5 ? 'sandstone' : null;
        if (y < 2) return u < 8 && w < 4 ? 'masonry' : null;
        if (y < 7) return u < 8.5 + (y - 2) && w < 4 + (y - 2) * 0.7 ? (y === 4 ? 'bronze' : 'sandstone') : null;
        const rim = u > 12 || w > 6;
        const disc = Math.hypot(u, w);
        if (disc < 3.6) return disc < 2.2 ? 'lampGlow' : 'bronze';
        return rim ? 'sandstone' : disc < 5 ? null : 'sandstone';
      },
    },
  ],
  slope: [{ from: [0, 0, 0], to: [8, 8, 8], fill: (_, y, z) => (y <= z ? 'sandstone' : null), coarse: WEDGE }],
  slopeTop: [{ from: [0, 0, 0], to: [8, 8, 8], fill: (_, y, z) => (7 - y <= z ? 'sandstone' : null), coarse: WEDGE }],
  steep: [{ from: [0, 0, 0], to: [8, 16, 8], fill: (_, y, z) => (y >> 1 <= z ? 'sandstone' : null), coarse: WEDGE }],
  steepTop: [{ from: [0, 0, 0], to: [8, 16, 8], fill: (_, y, z) => ((15 - y) >> 1 <= z ? 'sandstone' : null), coarse: WEDGE }],
  triangles: [
    {
      from: [4 - PANEL.half, 0, 0],
      to: [4 + PANEL.half, PANEL.height, PANEL.depth],
      fill: (x, y, z) => (z < triangleDepth(x - 3.5, y) ? 'plasterSand' : null),
      shade: (_, __, z) => 0.7 + z * 0.075,
    },
  ],
  monolith: [{ from: [-24, 0, -8], to: [32, 80, 16], fill: monolithAt }],
  palmTrunk: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => (Math.max(Math.abs(x - 3.5), Math.abs(z - 3.5)) < (y === 7 ? 3 : 2) ? 'palmBark' : null),
    },
  ],
  palmCrown: [
    {
      from: [-CROWN.reach, -CROWN.drop, -CROWN.reach],
      to: [CROWN.reach + 8, CROWN.rise, CROWN.reach + 8],
      fill: (x, y, z) => (crownAt(x >> 1, y, z >> 1) ? 'palmLeaf' : null),
      shade: (x, y) => 0.8 + ((y + CROWN.drop) / (CROWN.drop + CROWN.rise)) * 0.2,
      coarse: [4, 0.2],
    },
  ],
  shrub: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => {
        const [i, j, k] = [x >> 1, y >> 1, z >> 1];
        const far = Math.hypot(i - 1.5, j - 1, k - 1.5);
        if (far > 2.2 || hash(i * 3 + k, j * 5 + k * 7) < (far > 1.5 ? 0.4 : 0.05)) return null;
        return hash(i + 9, j * 4 + k) > 0.62 ? 'palmLeaf' : 'leaves';
      },
      shade: (_, y) => 0.6 + y * 0.057,
      coarse: [4, 0.45],
    },
  ],
  agave: [{ from: [-8, 0, -8], to: [16, 10, 16], fill: agaveAt, coarse: [2, 0.3] }],
  urn: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => {
        const r = Math.hypot(x - 3.5, z - 3.5);
        const wall = [2.7, 2.2, 3, 3.6, 4.2, 4.4, 4.4, 4.8][y];
        if (r > wall) return null;
        return y > 5 && r < 3.3 ? (y === 6 ? 'coarseDirt' : null) : 'plasterSand';
      },
    },
  ],
  pedestal: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => {
        const square = Math.max(Math.abs(x - 3.5), Math.abs(z - 3.5));
        if (y < 5) return square < 3.4 - y * 0.6 ? 'plasterSand' : null;
        const r = Math.hypot(x - 3.5, z - 3.5);
        return r < 2.4 + (y - 5) * 1.1 && (y < 7 || r > 3) ? 'plasterSand' : null;
      },
    },
  ],
  lampRing: [
    {
      from: [-RADIUS, 0, -RADIUS],
      to: [RADIUS + 8, 8, RADIUS + 8],
      fill: (x, y, z) => {
        const u = x - 3.5;
        const w = z - 3.5;
        const r = Math.hypot(u, w);
        const spoke = y > 3 && Math.min(Math.abs(u), Math.abs(w)) < 0.8 && r < RADIUS;
        if (y === 7 && r < 2) return 'bronze';
        if (Math.abs(r - RADIUS) < 1.2 && y < 3) return y === 0 ? 'lampGlow' : 'bronze';
        if (Math.abs(r - RADIUS + 1.6) < 0.9 && y === 1) return 'lampGlow';
        return spoke && Math.abs(y - (4 + ((RADIUS - r) / RADIUS) * 3)) < 0.8 ? 'bronze' : null;
      },
    },
  ],
  lampGlobe: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => {
        const r = Math.hypot(x - 3.5, y - 3.5, z - 3.5);
        if (r > 3.7) return null;
        return y === 3 || y === 4 ? (Math.hypot(x - 3.5, z - 3.5) > 2.9 ? 'bronze' : 'lampGlow') : 'lampGlow';
      },
    },
  ],
  brazier: [
    {
      from: [0, 0, 0],
      to: [8, 8, 8],
      fill: (x, y, z) => {
        const r = Math.max(Math.abs(x - 3.5), Math.abs(z - 3.5));
        if (y < 5) return r < 2.6 - y * 0.35 ? 'sandstone' : null;
        if (y < 7) return r < 2 + (y - 5) * 1.5 ? 'bronze' : null;
        return r > 2.6 ? 'bronze' : r < 2 ? 'lampGlow' : 'rockDark';
      },
    },
  ],
};

const COARSE = [2, 0.5] as const;
const even = (n: number) => n % 2 === 0;

function keepsThinBar(fill: Fill, x: number, y: number, z: number): boolean {
  const [a, b, c, d] = [fill(x, y, z), fill(x + 1, y, z), fill(x, y + 1, z), fill(x + 1, y + 1, z)].map(Boolean);
  const column = x >> 1;
  const row = y >> 1;
  if (a === c && b === d) return even(Math.floor(column / 2));
  if (a === b && c === d) return even(Math.floor(row / 2));
  return even(column + row);
}

function coarsen({ from, to, fill, shade, height, open, coarse: [step, share] = COARSE }: Design): Design {
  const cubes = new Map<number, { material: BlockId | null; shade: number }>();
  const width = to[0] - from[0];
  const depth = to[2] - from[2];
  const cubeAround = (x: number, y: number, z: number) => {
    const [x0, y0, z0] = [x, y, z].map((v, a) => v - ((v - from[a]) % step));
    const key = ((y0 - from[1]) * depth + z0 - from[2]) * width + x0 - from[0];
    let cube = cubes.get(key);
    if (cube) return cube;
    const counts = new Map<BlockId, number>();
    let filled = 0;
    let total = 0;
    let shades = 0;
    for (let i = x0; i < Math.min(to[0], x0 + step); i++) {
      for (let j = y0; j < Math.min(to[1], y0 + step); j++) {
        for (let k = z0; k < Math.min(to[2], z0 + step); k++) {
          total++;
          const material = fill(i, j, k);
          if (!material) continue;
          filled++;
          shades += shade ? shade(i, j, k) : 1;
          counts.set(material, (counts.get(material) ?? 0) + 1);
        }
      }
    }
    const [material] = [...counts].reduce<[BlockId | null, number]>((most, entry) => (entry[1] > most[1] ? entry : most), [null, 0]);
    const kept = filled * 2 === total && open ? keepsThinBar(fill, x0, y0, z0) : filled >= total * share;
    cubes.set(key, (cube = { material: kept ? material : null, shade: shades / Math.max(1, filled) }));
    return cube;
  };
  return { from, to, height, fill: (x, y, z) => cubeAround(x, y, z).material, shade: (x, y, z) => cubeAround(x, y, z).shade };
}

const TURNS = { S: 0, E: 1, N: 2, W: 3, X: 0, Z: 3 };

function turned(x: number, z: number, turns: number): [number, number] {
  if (turns === 1) return [z, CUBES - 1 - x];
  if (turns === 2) return [CUBES - 1 - x, CUBES - 1 - z];
  if (turns === 3) return [CUBES - 1 - z, x];
  return [x, z];
}

const NORMALS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

const at = (x: number, y: number, z: number) => (x * CUBES + y) * CUBES + z;
const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;

interface Cubes {
  materials: BlockId[];
  cells: Map<string, { offset: [number, number, number]; codes: Uint8Array; shades: Float32Array }>;
}

function carve({ from, to, fill, shade }: Design, turns: number): Cubes {
  const cubes: Cubes = { materials: [], cells: new Map() };
  for (let x = from[0]; x < to[0]; x++) {
    for (let y = from[1]; y < to[1]; y++) {
      for (let z = from[2]; z < to[2]; z++) {
        const material = fill(x, y, z);
        if (!material) continue;
        let code = cubes.materials.indexOf(material) + 1;
        if (!code) code = cubes.materials.push(material);
        const [rx, rz] = turned(x, z, turns);
        const offset: [number, number, number] = [Math.floor(rx / CUBES), Math.floor(y / CUBES), Math.floor(rz / CUBES)];
        const key = keyOf(...offset);
        let cell = cubes.cells.get(key);
        if (!cell) cubes.cells.set(key, (cell = { offset, codes: new Uint8Array(CELL), shades: new Float32Array(CELL) }));
        const i = at(wrap(rx, CUBES), wrap(y, CUBES), wrap(rz, CUBES));
        cell.codes[i] = code;
        cell.shades[i] = shade ? shade(x, y, z) : 1;
      }
    }
  }
  return cubes;
}

function cubeAt({ cells }: Cubes, [ox, oy, oz]: readonly number[], x: number, y: number, z: number): number {
  const cell = cells.get(keyOf(ox + Math.floor(x / CUBES), oy + Math.floor(y / CUBES), oz + Math.floor(z / CUBES)));
  return cell ? cell.codes[at(wrap(x, CUBES), wrap(y, CUBES), wrap(z, CUBES))] : 0;
}

function quadsOf(cubes: Cubes, offset: readonly [number, number, number], codes: Uint8Array, shades: Float32Array, height: number, repeats: boolean): ModelQuad[] {
  const quads: ModelQuad[] = [];
  const mask = new Int32Array(CUBES * CUBES);
  const p = [0, 0, 0];
  for (let dir = 0; dir < 6; dir++) {
    const axis = dir >> 1;
    const a = (axis + 1) % 3;
    const b = (axis + 2) % 3;
    const n = NORMALS[dir];
    const border = dir % 2 ? 0 : CUBES - 1;
    const filledAcross = (i: number, j: number) => {
      p[axis] = CUBES - 1 - border;
      p[a] = i;
      p[b] = j;
      return codes[at(p[0], p[1], p[2])] > 0;
    };
    for (let layer = 0; layer < CUBES; layer++) {
      for (let i = 0; i < CUBES; i++) {
        for (let j = 0; j < CUBES; j++) {
          p[axis] = layer;
          p[a] = i;
          p[b] = j;
          const k = at(p[0], p[1], p[2]);
          const open = codes[k] && !cubeAt(cubes, offset, p[0] + n[0], p[1] + n[1], p[2] + n[2]);
          mask[i * CUBES + j] = open ? codes[k] * 1000 + Math.round(shades[k] * 100) : 0;
        }
      }
      for (let i = 0; i < CUBES; i++) {
        for (let j = 0; j < CUBES; j++) {
          const value = mask[i * CUBES + j];
          if (!value) continue;
          let w = 1;
          while (j + w < CUBES && mask[i * CUBES + j + w] === value) w++;
          let h = 1;
          while (i + h < CUBES && mask.subarray((i + h) * CUBES + j, (i + h) * CUBES + j + w).every((other) => other === value)) h++;
          let joined = repeats && layer === border;
          for (let k = i; k < i + h; k++) {
            mask.fill(0, k * CUBES + j, k * CUBES + j + w);
            for (let m = j; joined && m < j + w; m++) joined = filledAcross(k, m);
          }
          const box = [0, 0, 0, 0, 0, 0];
          box[axis] = layer / CUBES;
          box[axis + 3] = (layer + 1) / CUBES;
          box[a] = i / CUBES;
          box[a + 3] = (i + h) / CUBES;
          box[b] = j / CUBES;
          box[b + 3] = (j + w) / CUBES;
          box[1] *= height;
          box[4] *= height;
          quads.push({ box: box as unknown as Box, dir, material: cubes.materials[Math.floor(value / 1000) - 1], shade: (value % 1000) / 100, joined });
        }
      }
    }
  }
  return quads;
}

function boxesOf(codes: Uint8Array): Box[] {
  const left = codes.slice();
  const boxes: Box[] = [];
  const filled = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) if (!left[at(x, y, z)]) return false;
    return true;
  };
  for (let x = 0; x < CUBES; x++) {
    for (let y = 0; y < CUBES; y++) {
      for (let z = 0; z < CUBES; z++) {
        if (!left[at(x, y, z)]) continue;
        let y1 = y + 1;
        while (y1 < CUBES && left[at(x, y1, z)]) y1++;
        let z1 = z + 1;
        while (z1 < CUBES && filled(x, x + 1, y, y1, z1, z1 + 1)) z1++;
        let x1 = x + 1;
        while (x1 < CUBES && filled(x1, x1 + 1, y, y1, z, z1)) x1++;
        for (let i = x; i < x1; i++) for (let j = y; j < y1; j++) left.fill(0, at(i, j, z), at(i, j, z1 - 1) + 1);
        boxes.push([x / CUBES, y / CUBES, z / CUBES, x1 / CUBES, y1 / CUBES, z1 / CUBES]);
      }
    }
  }
  return boxes;
}

function buildModel(design: Design, turns: number, repeats: boolean): ModelCell[] {
  const cubes = carve(design, turns);
  return [...cubes.cells.values()].map(({ offset, codes, shades }) => ({
    offset,
    quads: quadsOf(cubes, offset, codes, shades, design.height ?? 1, repeats),
    boxes: boxesOf(codes),
  }));
}

const SOURCES = new Map<BlockId, { designs: Design[]; turns: number }>([
  ...AXIS_MODELS.flatMap((id) => AXES.map((axis) => [`${id}${axis}`, { designs: DESIGNS[id], turns: TURNS[axis] }] as const)),
  ...FACING_MODELS.flatMap((id) => FACINGS.map((facing) => [`${id}${facing}`, { designs: DESIGNS[id], turns: TURNS[facing] }] as const)),
  ...PLAIN_MODELS.map((id) => [id, { designs: DESIGNS[id], turns: 0 }] as const),
]);

const MODELS = new Set<BlockId>(MODEL_IDS);
const built = new Map<string, ModelCell[]>();

export const isModel = (id: BlockId): id is ModelId => MODELS.has(id);

export function modelAt(id: ModelId, x: number, y: number, z: number, coarse = false): ModelCell[] {
  const { designs, turns } = SOURCES.get(id)!;
  const side = TILE / CUBES;
  const along = turns === 3 ? z : x;
  const variant = designs.length > 1 ? wrap(along, side) * side + wrap(y, side) : 0;
  const key = `${id}${variant}${coarse ? 'c' : ''}`;
  let model = built.get(key);
  if (!model) built.set(key, (model = buildModel(coarse ? coarsen(designs[variant]) : designs[variant], turns, designs.length === 1)));
  return model;
}

const WIDE = new Set<BlockId>(WIDE_MODEL_IDS);

export const modelBoxes = (id: ModelId, x: number, y: number, z: number, coarse = false): Box[] =>
  WIDE.has(id) ? [] : (modelAt(id, x, y, z, coarse)[0]?.boxes ?? []);
