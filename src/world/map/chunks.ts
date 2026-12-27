import { BLOCK_IDS, BlockId, columnIndex, hash2, LIQUID_IDS, LIQUID_KIND, SIZE_X, SIZE_Y, valueNoise, WORLD, X0, Y0 } from './index';

export const CHUNK = 16;
const ORIGIN = X0;
export const CHUNKS = SIZE_X / CHUNK;
export const SECTOR = 5;
export const PIXELS = 10;
export const MAP_SIZE = CHUNKS * PIXELS;

export const EMPTY = 0;
export const QUEUED = 1;
export const GENERATED = 2;
export const MESHED = 3;
export const DRAWN = 4;
export const DONE = 5;

const WEIGHTS = [0, 8, 30, 55, 85, 100];

export const chunkAt = (x: number, z: number) =>
  Math.floor((x - ORIGIN) / CHUNK) * CHUNKS + Math.floor((z - ORIGIN) / CHUNK);

const SPAWN_CHUNK = (CHUNKS - 1) / 2;

export const FRONTIER: number[] = [];
const rank = new Float32Array(CHUNKS * CHUNKS);
for (let cx = 0; cx < CHUNKS; cx++) {
  for (let cz = 0; cz < CHUNKS; cz++) {
    const i = cx * CHUNKS + cz;
    rank[i] = Math.hypot(cx - SPAWN_CHUNK, cz - SPAWN_CHUNK) + 2.6 * valueNoise(cx + 40, cz + 40, 3.5) + 0.9 * hash2(cx, cz);
    FRONTIER.push(i);
  }
}
FRONTIER.sort((a, b) => rank[a] - rank[b]);

const states = new Uint8Array(CHUNKS * CHUNKS);
const counts = new Int32Array(WEIGHTS.length);
let weight = 0;
const listeners = new Set<() => void>();

export const pixels = new Uint8ClampedArray(MAP_SIZE * MAP_SIZE * 4);
export const heights = new Float32Array(MAP_SIZE * MAP_SIZE);

export const chunkState = (chunk: number) => states[chunk];

export function subscribeChunks(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const loadPercent = () => Math.floor(weight / FRONTIER.length);

export const lowestState = () => counts.findIndex((n) => n > 0);

export function resetChunks() {
  states.fill(EMPTY);
  counts.fill(0);
  counts[EMPTY] = FRONTIER.length;
  weight = 0;
  listeners.forEach((listener) => listener());
}

export function advance(chunk: number, state: number) {
  const from = states[chunk];
  if (from >= state) return;
  states[chunk] = state;
  counts[from]--;
  counts[state]++;
  weight += WEIGHTS[state] - WEIGHTS[from];
  listeners.forEach((listener) => listener());
}

export function advanceFrontier(fraction: number, state: number) {
  const n = Math.round(Math.min(1, fraction) * FRONTIER.length);
  for (let i = 0; i < n; i++) advance(FRONTIER[i], state);
}

const color = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

const LEAVES = color('#4f8436');
const GLOW = color('#f2c46b');
const STONE = color('#a19c95');
const BLOCK_COLORS: Partial<Record<BlockId, [number, number, number]>> = {
  grass: color('#6f9a44'),
  grassFull: color('#6f9a44'),
  dirt: color('#87613f'),
  stone: color('#8e8a84'),
  planks: color('#a57d4c'),
  path: color('#958f84'),
  leaves: LEAVES,
  leavesPine: color('#3d6a3c'),
  hedge: LEAVES,
  log: color('#6e5236'),
  lamp: GLOW,
  glowstone: GLOW,
  lantern: GLOW,
  water: color('#3e6fa6'),
  ice: color('#a9cdea'),
  slime: color('#7cc46a'),
  sand: color('#c8864a'),
  sandstone: color('#b98a5c'),
  masonry: color('#a97c52'),
  ribbedStone: color('#a07650'),
  plasterSand: color('#c49a6c'),
  floorSlab: color('#96704c'),
  floorStar: color('#8a6442'),
  bronze: color('#7a5230'),
  rock: color('#7b4024'),
  rockDark: color('#5c2f1c'),
  clothRed: color('#7a2418'),
  lampGlow: GLOW,
  lampGlobe: GLOW,
  lampRing: GLOW,
  brazier: GLOW,
  lava: color('#f0742a'),
  cobble: color('#8d8a85'),
  cobbleMossy: color('#7f8a72'),
  brickMossy: color('#8f9a83'),
  brickCracked: color('#99948d'),
  smoothStone: color('#c0bebb'),
  darkStone: color('#56606c'),
  planksDark: color('#73492c'),
  barrel: color('#8c613b'),
  coarseDirt: color('#8f6e4e'),
  clothDark: color('#33201a'),
  strata: color('#b48a60'),
  splitStone: color('#8a6644'),
  glyphStone: color('#b08a60'),
  floorDark: color('#5f432e'),
  verdigris: color('#2f4640'),
  palmBark: color('#6e4c2e'),
  palmLeaf: color('#5d7a34'),
  leavesDry: color('#8a8a44'),
  shrub: color('#5f7a38'),
  agave: color('#6f8a50'),
  palmCrown: color('#5d7a34'),
  palmTrunk: color('#6e4c2e'),
  pillar: color('#c0bebb'),
};
const SHAPE_COLORS: [RegExp, BlockId][] = [
  [/^(slab|stair|fence)Wood/, 'planksDark'],
  [/^(slab|stair|fence)Cobble/, 'cobble'],
  [/^(slab|stair|fence)Smooth/, 'smoothStone'],
  [/^(slab|stair)Dark/, 'darkStone'],
  [/^(glassClay|banner)/, 'clothRed'],
  [/^ivy/, 'leaves'],
  [/^sandLayer/, 'sand'],
  [/^(slab|stair)Sand/, 'sandstone'],
  [/^(frieze|stoneTable|slope|steep|urn|pedestal)/, 'sandstone'],
  [/^(lattice|relief)/, 'bronze'],
  [/^(sunRing|triangles)/, 'plasterSand'],
  [/^monolith/, 'verdigris'],
  [/^carpet/, 'clothRed'],
];
const colorId = (id: BlockId, liquid: number) =>
  liquid ? LIQUID_IDS[liquid - 1] : SHAPE_COLORS.find(([shape]) => shape.test(id))?.[1] ?? id;
const CODE_COLORS = [STONE, ...BLOCK_IDS.map((id, i) => BLOCK_COLORS[colorId(id, LIQUID_KIND[i + 1])] ?? STONE)];

const MACHINE = color('#25212d');

function paint(px: number, pz: number, rgb: readonly [number, number, number], height: number) {
  const i = pz * MAP_SIZE + px;
  pixels.set(rgb, i * 4);
  pixels[i * 4 + 3] = 255;
  heights[i] = height;
}

const pixelCentre = (p: number) => Math.floor(ORIGIN + ((p + 0.5) * CHUNK) / PIXELS);

export function paintChunk(chunk: number) {
  const codes = WORLD.voxels.codes;
  const px0 = Math.floor(chunk / CHUNKS) * PIXELS;
  const pz0 = (chunk % CHUNKS) * PIXELS;
  for (let px = px0; px < px0 + PIXELS; px++) {
    for (let pz = pz0; pz < pz0 + PIXELS; pz++) {
      const base = columnIndex(pixelCentre(px), pixelCentre(pz)) * SIZE_Y;
      let y = SIZE_Y - 1;
      while (y > 0 && !codes[base + y]) y--;
      paint(px, pz, CODE_COLORS[codes[base + y]], y + Y0);
    }
  }
  for (const m of WORLD.machines) {
    if (chunkAt(m.x, m.z) === chunk) paint(Math.floor(((m.x - ORIGIN) * PIXELS) / CHUNK), Math.floor(((m.z - ORIGIN) * PIXELS) / CHUNK), MACHINE, 3);
  }
}

export function runSliced<T>(steps: Generator<void, T>, budget = 8): Promise<T> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const start = performance.now();
      try {
        for (;;) {
          const step = steps.next();
          if (step.done) {
            channel.port1.close();
            resolve(step.value);
            return;
          }
          if (performance.now() - start > budget) break;
        }
      } catch (error) {
        channel.port1.close();
        reject(error);
        return;
      }
      channel.port2.postMessage(null);
    };
    channel.port2.postMessage(null);
  });
}

export function drain<T>(steps: Generator<void, T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
