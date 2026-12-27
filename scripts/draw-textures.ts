import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

type Rgb = [number, number, number];
type Paint = (x: number, y: number) => Rgb;

const SIZE = 64;
const OUT = fileURLToPath(new URL('../public/textures/', import.meta.url));

const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
const scale = (c: Rgb, k: number): Rgb => c.map((v) => v * k) as Rgb;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t))) as Rgb;
const wrap = (v: number, n = SIZE) => ((v % n) + n) % n;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, cellX: number, cellY: number, seed: number): number {
  const nx = Math.round(SIZE / cellX);
  const ny = Math.round(SIZE / cellY);
  const gx = Math.floor(x / cellX);
  const gy = Math.floor(y / cellY);
  const fx = x / cellX - gx;
  const fy = y / cellY - gy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number) => hash(wrap(gx + i, nx), wrap(gy + j, ny), seed);
  return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
}

const grain = (x: number, y: number, seed: number, amount: number) => 1 + (hash(x, y, seed) - 0.5) * amount;
const cloudy = (x: number, y: number, seed: number, amount: number) =>
  1 + (noise(x, y, 16, 16, seed) * 0.6 + noise(x, y, 8, 8, seed + 1) * 0.4 - 0.5) * amount;

const SAND = hex('#d08a48');
const STONE = hex('#c9a67a');
const DARK_STONE = hex('#9a7650');
const PLASTER = hex('#d2b088');
const ROCK = hex('#a3673f');
const BRONZE = hex('#a8792f');
const WOOD = hex('#4a2c1a');

const sand: Paint = (x, y) => {
  const bend = Math.sin((x / SIZE) * Math.PI * 2) * 2.4 + noise(x, y, 16, 16, 3) * 5;
  const ripple = Math.sin(((y + bend) / 8) * Math.PI * 2);
  return scale(SAND, (1 + ripple * 0.045) * grain(x, y, 1, 0.1) * cloudy(x, y, 5, 0.1));
};

function boards(x: number, y: number, seed: number): number {
  const board = Math.floor(y / 32);
  const seam = y % 32 === 0 ? 0.84 : y % 32 === 1 ? 1.05 : 1;
  const streak = noise(x, y + board * 13, 32, 4, seed + board) * 0.1;
  return seam * (0.93 + streak + hash(board, 0, seed) * 0.05);
}

const sandstone: Paint = (x, y) => scale(STONE, boards(x, y, 11) * grain(x, y, 12, 0.06) * cloudy(x, y, 13, 0.1));

const masonry =
  (right: boolean, seed: number): Paint =>
  (x, y) => {
    const rough = noise(x, y, 8, 8, seed) * 0.5 + noise(x, y, 4, 4, seed + 1) * 0.3 + hash(x, y, seed + 2) * 0.2;
    const inset = right ? SIZE - 1 - x : x;
    const edge = noise(x, y, 8, 8, seed + 5) * 1.3;
    const joint = y < 0.7 + edge || inset < 0.5 + edge;
    const lip = !joint && (y < 4 + edge || inset < 3.4 + edge);
    const top = y > SIZE - 3 - edge;
    return scale(STONE, joint ? 0.6 : (0.78 + rough * 0.36) * (lip ? 0.88 : top ? 1.1 : 1));
  };

const ribbed: Paint = (x, y) => {
  const phase = x % 8;
  const rib = [0.5, 0.82, 1.06, 1.1, 1.04, 0.95, 0.8, 0.56][phase];
  const chip = noise(x, y, 8, 4, 21) > 0.8 && phase > 1 && phase < 6 ? 0.84 : 1;
  return scale(DARK_STONE, rib * chip * grain(x, y, 22, 0.1) * cloudy(x, y, 23, 0.16));
};

const plaster: Paint = (x, y) => scale(PLASTER, cloudy(x, y, 31, 0.16) * grain(x, y, 33, 0.05));

const slab: Paint = (x, y) => {
  const joint = x === 0 || y === 0;
  const lip = x === 1 || y === 1;
  return scale(mix(STONE, DARK_STONE, 0.35), (joint ? 0.62 : lip ? 1.05 : 1) * cloudy(x, y, 41, 0.14) * grain(x, y, 43, 0.07));
};

const star: Paint = (x, y) => {
  const px = Math.abs(x - 31.5);
  const py = Math.abs(y - 31.5);
  const square = Math.max(px, py);
  const diamond = (px + py) * Math.SQRT1_2;
  const inside = Math.min(square, diamond) < 17 && Math.max(square, diamond) < 24;
  const line = Math.abs(Math.max(Math.min(square, diamond) - 17, Math.max(square, diamond) - 24)) < 1.1;
  const cross = Math.min(px, py) < 1 && !inside;
  const core = Math.max(square, diamond) < 7;
  const base = core ? hex('#8a5a34') : inside ? hex('#b48a5e') : mix(STONE, DARK_STONE, 0.25);
  return scale(base, (line || cross ? 0.58 : 1) * cloudy(x, y, 51, 0.12) * grain(x, y, 53, 0.07));
};

const bronze: Paint = (x, y) => {
  const wear = noise(x, y, 8, 8, 61);
  const patina = noise(x, y, 16, 16, 62) > 0.78 ? 0.2 : 0;
  return scale(mix(mix(hex('#5c3d18'), BRONZE, 0.5 + wear * 0.4), hex('#5f6a4c'), patina * wear), grain(x, y, 63, 0.08));
};

const strata =
  (base: Rgb, seed: number): Paint =>
  (x, y) => {
    const wave = noise(x, y, 16, 16, seed) * 7;
    const band = noise(x, y + wave, 32, 16, seed + 1) * 0.7 + noise(x, y + wave, 64, 4, seed + 4) * 0.3;
    const crack = noise(x, y, 4, 16, seed + 2) > 0.87 ? 0.66 : 1;
    return scale(base, (0.8 + band * 0.36) * crack * grain(x, y, seed + 3, 0.12));
  };

const carved: Paint = (x, y) => {
  const cell = 16;
  const px = Math.abs((x % cell) - 7.5);
  const py = Math.abs((y % cell) - 7.5);
  const ring = Math.abs(px + py - 6.5) < 1;
  const frame = x % cell === 0 || y % cell === 0;
  const knot = px + py < 2.5;
  return scale(WOOD, (frame ? 0.45 : ring ? 1.5 : knot ? 1.35 : 0.9) * (0.88 + noise(x, y, 4, 32, 71) * 0.24) * grain(x, y, 72, 0.12));
};

const cloth =
  (base: Rgb, seed: number): Paint =>
  (x, y) =>
    scale(base, ((x + y) % 2 ? 0.93 : 1.04) * (y % 4 === 0 ? 0.9 : 1) * cloudy(x, y, seed, 0.12) * grain(x, y, seed + 2, 0.1));

const ledges: Paint = (x, y) => {
  const wave = Math.round(noise(x, y, 32, 32, 101) * 2);
  const rows = [0, 6, 10, 17, 21, 28, 32, 39, 45, 49, 56, 60];
  const row = wrap(y + wave);
  const level = rows.filter((start) => start <= row).length - 1;
  const into = row - rows[level];
  const tall = (rows[level + 1] ?? SIZE) - rows[level];
  const tone = 0.82 + hash(level, 3, 102) * 0.24;
  return scale(PLASTER, tone * (into === 0 ? 0.5 : into === 1 ? 0.78 : into === tall - 1 ? 1.14 : 1) * grain(x, y, 103, 0.07) * cloudy(x, y, 104, 0.12));
};

const split: Paint = (x, y) => {
  const column = Math.floor(x / 5.4);
  const shift = Math.floor(hash(column, 0, 111) * SIZE);
  const piece = Math.floor(wrap(y + shift) / 21.4);
  const tone = 0.62 + hash(column, piece, 112) * 0.5;
  const gap = x - column * 5.4 < 1 || wrap(y + shift) % 21 === 0;
  return scale(DARK_STONE, (gap ? 0.4 : tone) * grain(x, y, 113, 0.14) * cloudy(x, y, 114, 0.14));
};

const glyphs: Paint = (x, y) => {
  const cx = Math.floor(x / 8);
  const cy = Math.floor(y / 8);
  const kind = hash(cx, cy, 121);
  const px = x % 8;
  const py = y % 8;
  const bar = kind > 0.72 ? px > 1 && px < 7 && (py === 2 || py === 5) : kind > 0.5 ? py > 1 && py < 7 && (px === 2 || px === 5) : kind > 0.36 ? px > 1 && px < 6 && py > 2 && py < 6 : false;
  return scale(STONE, (bar ? 0.52 : 0.96) * (y % 32 === 0 ? 0.72 : 1) * grain(x, y, 122, 0.1) * cloudy(x, y, 123, 0.16));
};

const darkFloor: Paint = (x, y) => scale(hex('#6b4a32'), (x === 0 || y === 0 ? 0.6 : 1) * cloudy(x, y, 131, 0.18) * grain(x, y, 133, 0.09));

const verdigris: Paint = (x, y) => {
  const row = Math.floor(y / 4);
  const px = wrap(x + (row % 2) * 4) % 8;
  const scaleEdge = y % 4 === 0 || (px === 0 && y % 4 < 3);
  const wear = noise(x, y, 8, 16, 141);
  return scale(mix(hex('#23403c'), hex('#6a5a34'), wear > 0.72 ? 0.55 : wear * 0.2), (scaleEdge ? 0.6 : 1.06) * grain(x, y, 142, 0.1));
};

const bark: Paint = (x, y) => {
  const row = Math.floor(y / 8);
  const px = wrap(x + (row % 2) * 8) % 16;
  const tip = Math.abs(px - 7.5) * 0.7 + (y % 8);
  return scale(hex('#8a6240'), (tip < 2.4 ? 0.5 : tip < 5 ? 0.9 : 1.12) * grain(x, y, 151, 0.16));
};

const frond: Paint = (x, y) => scale(mix(hex('#6f9a34'), hex('#a8b84e'), noise(x, y, 4, 32, 161)), (x % 4 === 0 ? 0.7 : 1) * grain(x, y, 162, 0.16));

const dryLeaves: Paint = (x, y) => {
  const leaf = hash(x >> 2, y >> 2, 171);
  return scale(mix(hex('#7c8a36'), hex('#c0a84a'), leaf), (leaf < 0.2 ? 0.55 : 0.8 + leaf * 0.35) * grain(x, y, 172, 0.2));
};

const glow: Paint = (x, y) => scale(hex('#ffd9a0'), 0.92 + noise(x, y, 8, 8, 81) * 0.08);

const TEXTURES: Record<string, Paint> = {
  dune_sand: sand,
  sandstone,
  masonry_left: masonry(false, 14),
  masonry_right: masonry(true, 15),
  ribbed_stone: ribbed,
  plaster_sand: plaster,
  floor_slab: slab,
  floor_star: star,
  bronze,
  desert_rock: strata(ROCK, 65),
  desert_rock_dark: strata(scale(ROCK, 0.76), 75),
  wood_carved: carved,
  cloth_red: cloth(hex('#6b2a1c'), 91),
  cloth_sand: cloth(hex('#c39a68'), 94),
  cloth_dark: cloth(hex('#2c1712'), 97),
  lamp_glow: glow,
  strata: ledges,
  split_stone: split,
  glyph_stone: glyphs,
  floor_dark: darkFloor,
  verdigris,
  palm_bark: bark,
  palm_leaf: frond,
  leaves_dry: dryLeaves,
};

for (const [name, paint] of Object.entries(TEXTURES)) {
  const data = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const color = paint(x, SIZE - 1 - y);
      for (let c = 0; c < 3; c++) data[(y * SIZE + x) * 3 + c] = Math.min(255, Math.max(0, Math.round(color[c])));
    }
  }
  await sharp(data, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png({ palette: true, colours: 64, compressionLevel: 9 }).toFile(`${OUT}${name}.png`);
}
console.log(`${Object.keys(TEXTURES).length} textures drawn`);
