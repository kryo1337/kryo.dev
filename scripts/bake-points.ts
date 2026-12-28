import { readFile, writeFile } from 'node:fs/promises';
import { brotliCompressSync } from 'node:zlib';
import sharp from 'sharp';
import { FULL_SHADE, LEAF, packCloud, SIDE, SOLID, TABLE_FIELDS, TALL, TEXELS, UNIT, WATER } from '../src/home/sky/format';
import { BLOCK_DEFS, BLOCK_IDS, type BlockId, fillWorld, indexWorld, LIQUID_KIND, OPAQUE, WORLD, X0, Y0, Z0 } from '../src/world/map';
import { DIRS, lightWorld } from '../src/world/render/grid';
import { drawBoxes, type Box, FULL, WATER_TOP } from '../src/world/render/mesher';
import { isModel, modelAt } from '../src/world/render/models';
import { decodeWorld, WORLD_URL } from '../src/world/worldgen/bake';
import { bakeLight } from './points/light';
import { indexOf, inside, PLANE, type Placed, type Quad } from './points/quads';

const PUBLIC = new URL('../public', import.meta.url);
const OUT = new URL('../src/home/sky/points.bin', import.meta.url);

fillWorld(decodeWorld(new Uint8Array(await readFile(PUBLIC.pathname + WORLD_URL))));
for (const steps = indexWorld(); !steps.next().done; );
lightWorld();

const { codes } = WORLD.voxels;
const idAt = (x: number, y: number, z: number): BlockId | undefined => (inside(x, y, z) ? BLOCK_IDS[codes[indexOf(x, y, z)] - 1] : undefined);

const facesOf = (id: BlockId) => [BLOCK_DEFS[id].side, BLOCK_DEFS[id].top, BLOCK_DEFS[id].bottom];
const paths = [...new Set(BLOCK_IDS.flatMap(facesOf))];
const textureOf = (id: BlockId, dir: number) => paths.indexOf(facesOf(id)[dir === 2 ? 1 : dir === 3 ? 2 : 0]);

async function brightnessOf(path: string): Promise<Uint8Array> {
  const pixels = await sharp(PUBLIC.pathname + path)
    .toColourspace('srgb')
    .ensureAlpha()
    .resize(TEXELS, TEXELS, { fit: 'fill', kernel: 'mitchell' })
    .flip()
    .raw()
    .toBuffer();
  return Uint8Array.from({ length: TEXELS * TEXELS }, (_, i) => {
    const [r, g, b, a] = pixels.subarray(i * 4, i * 4 + 4);
    return (((0.3 * r + 0.6 * g + 0.1 * b) * a) / 255) & 0xf8;
  });
}

const open = new Uint8Array(codes.length);
const queue: number[] = [];
function reach(x: number, y: number, z: number) {
  if (!inside(x, y, z)) return;
  const i = indexOf(x, y, z);
  if (open[i] || OPAQUE[codes[i]]) return;
  open[i] = 1;
  queue.push(i);
}
for (let x = 0; x < SIDE; x++) for (let z = 0; z < SIDE; z++) reach(x, TALL - 1, z);
while (queue.length) {
  const i = queue.pop()!;
  const y = i % TALL;
  const column = (i - y) / TALL;
  const z = column % SIDE;
  const x = (column - z) / SIDE;
  for (const [dx, dy, dz] of DIRS) reach(x + dx, y + dy, z + dz);
}
const seen = (x: number, y: number, z: number) => (inside(x, y, z) ? open[indexOf(x, y, z)] === 1 : y >= TALL);

function quadOf(box: readonly number[], dir: number, id: BlockId, kind: number, offset: readonly number[] = [0, 0, 0], shade = 1): Quad | null {
  const axis = dir >> 1;
  const at = [box[0], box[1], box[2]];
  if (dir % 2 === 0) at[axis] = box[3 + axis];
  const [across, along] = PLANE[axis].map((k) => Math.round((box[3 + k] - box[k]) * UNIT));
  if (!across || !along) return null;
  return [...at.map((v, k) => Math.round((v + offset[k]) * UNIT)), dir, textureOf(id, dir), across, along, kind + 4 * Math.round(Math.min(1.2, shade) * FULL_SHADE)];
}

const sandLevel = Uint8Array.of(0, ...BLOCK_IDS.map((id) => (OPAQUE[BLOCK_IDS.indexOf(id) + 1] ? 8 : Number(/^sandLayer(\d)$/.exec(id)?.[1] ?? 0))));
const coversFloor = (id: BlockId | undefined) => !!id && /^(sandLayer|slab(?!.*Top)|stair)/.test(id);
const isWater = (id: BlockId | undefined) => !!id && /^water/.test(id);

function quadsAt(x: number, y: number, z: number): (Quad | null)[] {
  const code = codes[indexOf(x, y, z)];
  if (!code) return [];
  const id = BLOCK_IDS[code - 1];
  if (OPAQUE[code]) {
    return DIRS.map(([dx, dy, dz], dir) => {
      if (!seen(x + dx, y + dy, z + dz) || !inside(x + dx, 0, z + dz)) return null;
      return dir === 2 && coversFloor(idAt(x, y + 1, z)) ? null : quadOf(FULL[0], dir, id, SOLID);
    });
  }
  if (!open[indexOf(x, y, z)]) return [];
  if (LIQUID_KIND[code]) return isWater(id) && !isWater(idAt(x, y + 1, z)) ? [quadOf([0, 0, 0, 1, WATER_TOP, 1], 2, id, WATER)] : [];
  if (isModel(id)) {
    return modelAt(id, x + X0, y + Y0, z + Z0, true).flatMap(({ offset, quads }) =>
      quads.map(({ box, dir, material, shade }) => quadOf(box, dir, material, LEAF, offset, shade || 1))
    );
  }
  const level = sandLevel[code];
  return drawBoxes(id, x + X0, y + Y0, z + Z0).flatMap((box: Box) =>
    DIRS.map(([dx, dy, dz], dir) => {
      if (level && dir === 3) return null;
      if (level && dir >> 1 !== 1 && inside(x + dx, y, z + dz) && sandLevel[codes[indexOf(x + dx, y, z + dz)]] >= level) return null;
      const flush = dir % 2 === 0 ? box[3 + (dir >> 1)] === 1 : box[dir >> 1] === 0;
      return flush && !seen(x + dx, y + dy, z + dz) ? null : quadOf(box, dir, id, SOLID);
    })
  );
}

const shapes: number[][] = [];
const known = new Map<string, number>();
const uses: number[] = [];
const cellIds: number[] = [];
const counts = new Uint8Array(SIDE * SIDE);
const heights: number[] = [];
const placed: Placed[] = [];

for (let x = 0; x < SIDE; x++) {
  for (let z = 0; z < SIDE; z++) {
    let below = -1;
    for (let y = 0; y < TALL; y++) {
      const quads = quadsAt(x, y, z).filter((quad) => quad !== null);
      if (!quads.length) continue;
      const shape = quads.flat();
      const key = shape.join();
      let id = known.get(key);
      if (id === undefined) {
        known.set(key, (id = shapes.length));
        shapes.push(shape);
        uses.push(0);
      }
      uses[id]++;
      cellIds.push(id);
      counts[x * SIDE + z]++;
      heights.push(y - below);
      below = y;
      for (const quad of quads) placed.push([indexOf(x, y, z), quad]);
    }
  }
}

const tables = new Int16Array(WORLD.machines.length * TABLE_FIELDS);
for (const { projectIndex, x, y, z, rotationY } of WORLD.machines) {
  tables.set([x, y, z, Math.round(rotationY / (Math.PI / 2))], projectIndex * TABLE_FIELDS);
}

const order = shapes.map((_, i) => i).sort((a, b) => uses[b] - uses[a]);
const rank = new Uint16Array(shapes.length);
order.forEach((id, i) => (rank[id] = i));

const bytes = packCloud({
  shapes: order.map((id) => shapes[id]),
  counts,
  heights: Uint8Array.from(heights),
  ids: Uint16Array.from(cellIds, (id) => rank[id]),
  light: bakeLight(placed),
  textures: new Uint8Array(Buffer.concat(await Promise.all(paths.map(brightnessOf)))),
  tables,
});
await writeFile(OUT, bytes);
console.log(`src/home/sky/points.bin ${(brotliCompressSync(bytes).length / 1024).toFixed(0)} KB with brotli`);
