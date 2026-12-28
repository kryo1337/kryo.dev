export const SIDE = 400;
export const TALL = 96;
export const ORIGIN = [200, 8, 200] as const;
export const UNIT = 16;
export const CHUNK = 16;
export const CHUNKS = SIDE / CHUNK;
export const FACES = 6;
export const RUNS = CHUNKS * CHUNKS * FACES;
export const QUAD_BYTES = 12;

export const TEXELS = 16;
export const PLAIN_LIGHT = 10;
export const FULL_SHADE = 40;

export const SOLID = 0;
export const WATER = 1;
export const LEAF = 2;

export const TABLE_FIELDS = 4;

const HEADER = 6;
const FIELDS = 8;
const SHAPE_BYTES = 11;

export interface Cloud {
  quads: Uint8Array<ArrayBuffer>;
  count: number;
  starts: Uint32Array;
  spans: Int16Array;
  tops: Uint8Array;
  textures: Uint8Array;
  tables: Int16Array;
  filled: Uint8Array;
}

export interface Encoded {
  shapes: number[][];
  counts: Uint8Array;
  heights: Uint8Array;
  ids: Uint16Array;
  light: Uint8Array;
  textures: Uint8Array;
  tables: Int16Array<ArrayBuffer>;
}

const split = (values: Uint16Array) => [Uint8Array.from(values, (v) => v & 255), Uint8Array.from(values, (v) => v >> 8)];

export function packCloud({ shapes, counts, heights, ids, light, textures, tables }: Encoded): Uint8Array<ArrayBuffer> {
  const sizes = Uint32Array.of(shapes.length, shapes.reduce((sum, shape) => sum + shape.length / FIELDS, 0), ids.length, light.length, textures.length, tables.byteLength);
  const quads = shapes.flatMap((shape) => Array.from({ length: shape.length / FIELDS }, (_, i) => shape.slice(i * FIELDS, (i + 1) * FIELDS)));
  const planes = new Uint8Array(quads.length * SHAPE_BYTES);
  quads.forEach(([x, y, z, ...rest], i) => {
    const bytes = [x & 255, y & 255, z & 255, (x >> 8) & 255, (y >> 8) & 255, (z >> 8) & 255, ...rest];
    bytes.forEach((byte, plane) => (planes[plane * quads.length + i] = byte));
  });
  const lengths = Uint16Array.from(shapes, (shape) => shape.length / FIELDS);
  const parts = [new Uint8Array(sizes.buffer), new Uint8Array(tables.buffer), ...split(lengths), planes, counts, heights, ...split(ids), light, textures];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function unpackCloud(bytes: Uint8Array<ArrayBuffer>): Cloud {
  const [shapeCount, shapeQuads, cells, count, texels, tableBytes] = new Uint32Array(bytes.buffer, bytes.byteOffset, HEADER);
  let at = HEADER * 4;
  const take = (length: number) => bytes.subarray(at, (at += length));
  const joined = (length: number) => {
    const [low, high] = [take(length), take(length)];
    return Uint16Array.from(low, (v, i) => v | (high[i] << 8));
  };
  const tables = new Int16Array(take(tableBytes).slice().buffer);
  const lengths = joined(shapeCount);
  const planes = take(shapeQuads * SHAPE_BYTES);
  const counts = take(SIDE * SIDE);
  const heights = take(cells);
  const ids = joined(cells);
  const light = take(count);
  const textures = take(texels);

  const plane = (index: number, i: number) => planes[index * shapeQuads + i];
  const offset = (axis: number, i: number) => ((plane(axis, i) | (plane(axis + 3, i) << 8)) << 16) >> 16;
  const firsts = new Uint32Array(shapeCount + 1);
  for (let i = 0; i < shapeCount; i++) firsts[i + 1] = firsts[i] + lengths[i];

  const shape = new Int16Array(shapeQuads * 3);
  for (let i = 0; i < shapeQuads; i++) for (let axis = 0; axis < 3; axis++) shape[i * 3 + axis] = offset(axis, i);

  const places = new Uint16Array(count * 3);
  const sources = new Uint32Array(count);
  const runs = new Uint16Array(count);
  const starts = new Uint32Array(RUNS + 1);
  const tops = new Uint8Array(SIDE * SIDE);
  const chunkAt = (v: number) => Math.min(CHUNKS - 1, Math.floor(v / UNIT / CHUNK));
  let cell = 0;
  let quad = 0;
  for (let column = 0; column < SIDE * SIDE; column++) {
    const z = column % SIDE;
    const x = (column - z) / SIDE;
    let y = -1;
    for (const end = cell + counts[column]; cell < end; cell++) {
      y += heights[cell];
      tops[column] = y;
      const id = ids[cell];
      for (let i = firsts[id]; i < firsts[id + 1]; i++, quad++) {
        const px = Math.max(0, x * UNIT + shape[i * 3]);
        const pz = Math.max(0, z * UNIT + shape[i * 3 + 2]);
        places[quad * 3] = px;
        places[quad * 3 + 1] = Math.max(0, y * UNIT + shape[i * 3 + 1]);
        places[quad * 3 + 2] = pz;
        sources[quad] = i;
        starts[(runs[quad] = (chunkAt(px) * CHUNKS + chunkAt(pz)) * FACES + plane(6, i)) + 1]++;
      }
    }
  }
  for (let i = 0; i < RUNS; i++) starts[i + 1] += starts[i];

  const next = starts.slice();
  const quads = new Uint8Array(count * QUAD_BYTES);
  const words = new Uint16Array(quads.buffer);
  const spans = new Int16Array(CHUNKS * CHUNKS * 2);
  for (let i = 0; i < spans.length; i += 2) spans[i] = TALL * UNIT;
  for (let i = 0; i < count; i++) {
    const to = next[runs[i]]++;
    const y = places[i * 3 + 1];
    for (let axis = 0; axis < 3; axis++) words[to * 6 + axis] = places[i * 3 + axis];
    for (let k = 6; k < 11; k++) quads[to * QUAD_BYTES + k] = plane(k, sources[i]);
    quads[to * QUAD_BYTES + 11] = light[i];
    const chunk = Math.floor(runs[i] / FACES) * 2;
    spans[chunk] = Math.min(spans[chunk], y);
    spans[chunk + 1] = Math.max(spans[chunk + 1], y);
  }
  const filled = fillCells(words, quads, count);
  markEdges(words, quads, count);
  return { quads, count, starts, spans, tops, textures, tables, filled };
}

const cellAt = (x: number, y: number, z: number) => (x * SIDE + z) * TALL + y;

export function isFilled(filled: Uint8Array, x: number, y: number, z: number) {
  if (x < 0 || y < 0 || z < 0 || x >= SIDE || y >= TALL || z >= SIDE) return false;
  const cell = cellAt(x, y, z);
  return (filled[cell >> 3] & (1 << (cell & 7))) !== 0;
}

function fillCells(words: Uint16Array, quads: Uint8Array, count: number) {
  const filled = new Uint8Array((SIDE * SIDE * TALL) / 8);
  for (let i = 0; i < count; i++) {
    if ((quads[i * QUAD_BYTES + 10] & 3) === WATER) continue;
    const dir = quads[i * QUAD_BYTES + 6];
    const [x, y, z] = [0, 1, 2].map((axis) => (words[i * 6 + axis] - Number(dir === axis * 2)) >> 4);
    const cell = cellAt(x, y, z);
    filled[cell >> 3] |= 1 << (cell & 7);
  }
  return filled;
}

const IN_PLANE = [[2, 1], [0, 2], [0, 1]] as const;
const SLOTS = 1 << 21;

function markEdges(words: Uint16Array, quads: Uint8Array, count: number) {
  const known = new Float64Array(SLOTS).fill(-1);
  const keyOf = (dir: number, level: number, u: number, v: number) => (((dir * SIDE * UNIT + level) * SIDE + u) * SIDE) + v;
  const slotOf = (key: number) => {
    let slot = (Math.imul(key % 4294967296, 0x9e3779b1) ^ (key / 4096)) & (SLOTS - 1);
    while (known[slot] !== -1 && known[slot] !== key) slot = (slot + 1) & (SLOTS - 1);
    return slot;
  };
  const visit = (each: (i: number, key: (du: number, dv: number) => number, start: number[]) => void) => {
    for (let i = 0; i < count; i++) {
      const dir = quads[i * QUAD_BYTES + 6];
      const [a, b] = IN_PLANE[dir >> 1];
      const [u, v] = [words[i * 6 + a], words[i * 6 + b]];
      each(i, (du, dv) => keyOf(dir, words[i * 6 + (dir >> 1)], (u >> 4) + du, (v >> 4) + dv), [u & 15, v & 15]);
    }
  };
  visit((_, key) => {
    const own = key(0, 0);
    known[slotOf(own)] = own;
  });
  visit((i, key, [u, v]) => {
    const at = i * QUAD_BYTES;
    const alone = (du: number, dv: number) => known[slotOf(key(du, dv))] === -1;
    const edges = [
      u > 0 || alone(-1, 0),
      u + quads[at + 8] < UNIT || alone(1, 0),
      v > 0 || alone(0, -1),
      v + quads[at + 9] < UNIT || alone(0, 1),
    ];
    edges.forEach((edge, bit) => (quads[at + 6] |= Number(edge) << (bit + 3)));
  });
}
