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

const HEADER = 5;
const FIELDS = 8;
const SHAPE_BYTES = 11;

export interface Cloud {
  quads: Uint8Array<ArrayBuffer>;
  count: number;
  starts: Uint32Array;
  spans: Int16Array;
  tops: Uint8Array;
  textures: Uint8Array;
}

export interface Encoded {
  shapes: number[][];
  counts: Uint8Array;
  heights: Uint8Array;
  ids: Uint16Array;
  light: Uint8Array;
  textures: Uint8Array;
}

const split = (values: Uint16Array) => [Uint8Array.from(values, (v) => v & 255), Uint8Array.from(values, (v) => v >> 8)];

export function packCloud({ shapes, counts, heights, ids, light, textures }: Encoded): Uint8Array<ArrayBuffer> {
  const sizes = Uint32Array.of(shapes.length, shapes.reduce((sum, shape) => sum + shape.length / FIELDS, 0), ids.length, light.length, textures.length);
  const quads = shapes.flatMap((shape) => Array.from({ length: shape.length / FIELDS }, (_, i) => shape.slice(i * FIELDS, (i + 1) * FIELDS)));
  const planes = new Uint8Array(quads.length * SHAPE_BYTES);
  quads.forEach(([x, y, z, ...rest], i) => {
    const bytes = [x & 255, y & 255, z & 255, (x >> 8) & 255, (y >> 8) & 255, (z >> 8) & 255, ...rest];
    bytes.forEach((byte, plane) => (planes[plane * quads.length + i] = byte));
  });
  const lengths = Uint16Array.from(shapes, (shape) => shape.length / FIELDS);
  const parts = [new Uint8Array(sizes.buffer), ...split(lengths), planes, counts, heights, ...split(ids), light, textures];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export function unpackCloud(bytes: Uint8Array<ArrayBuffer>): Cloud {
  const [shapeCount, shapeQuads, cells, count, texels] = new Uint32Array(bytes.buffer, bytes.byteOffset, HEADER);
  let at = HEADER * 4;
  const take = (length: number) => bytes.subarray(at, (at += length));
  const joined = (length: number) => {
    const [low, high] = [take(length), take(length)];
    return Uint16Array.from(low, (v, i) => v | (high[i] << 8));
  };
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
  return { quads, count, starts, spans, tops, textures };
}
