import { BLOCK_DEFS, BlockDef, BlockId } from '../map/blocks';
import { PLANT_TEXTURES } from './layers';

const SOLID_GROUP = 0;
const LEAVES_GROUP = 1;
const BLEND_GROUP = 2;
export const LAVA_GROUP = 3;
export const CUTOUT_GROUP = 4;
const GLASS_GROUP = 5;
export const WATER_GROUP = 6;

type Grade = [saturation: number, tint: string, gain: number];
type Glow = [tint: string, gain: number];

interface Surface {
  path: string;
  grade: Grade;
  tint?: string;
  glow?: Glow;
  sway?: number;
  group: number;
}

const PLAIN: Grade = [1, '#ffffff', 1];

const GRADES: Record<string, Grade> = {
  '/textures/grass_top.png': [0.74, '#e4f0cc', 0.68],
  '/textures/dirt_grass.png': [0.5, '#e8e8dc', 0.72],
  '/textures/leaves.png': [0.62, '#e8eed0', 0.66],
  '/textures/leaves_orange.png': [0.72, '#ffffff', 0.85],
  '/textures/leaves_pink.png': [0.95, '#ffffff', 0.95],
  '/textures/dirt.png': [0.5, '#e8e8dc', 0.72],
  '/textures/stone.png': [0.14, '#e0e6ee', 0.9],
  '/textures/brick_grey.png': [0.14, '#e4e8ee', 1],
  '/textures/chiseled_brick.png': [0.2, '#ece8e2', 0.95],
  '/textures/gravel_stone.png': [0.16, '#e4e8ee', 0.95],
  '/textures/stone_snow.png': [0.14, '#e0e6ee', 0.9],
  '/textures/sand.png': [0.85, '#fff6ea', 0.86],
  '/textures/cobble.png': [0.14, '#e4e8ee', 0.95],
  '/textures/cobble_mossy.png': [0.55, '#e4e8ee', 0.95],
  '/textures/brick_mossy.png': [0.55, '#e4e8ee', 1],
  '/textures/brick_cracked.png': [0.14, '#e4e8ee', 1],
  '/textures/smooth_stone.png': [0.14, '#e8eaee', 1],
  '/textures/dark_stone.png': [0.9, '#e4e8ee', 0.95],
  '/textures/plaster_white.png': [0.8, '#ffffff', 0.95],
  '/textures/plaster_red.png': [0.75, '#ffffff', 0.8],
  '/textures/planks_dark.png': [0.75, '#ffffff', 0.9],
  '/textures/fence_wood.png': [0.75, '#ffffff', 0.9],
  '/textures/coarse_dirt.png': [0.5, '#e8e8dc', 0.72],
  '/textures/red_clay.png': [1, '#ffffff', 0.86],
  '/textures/red_clay_tile.png': [1, '#ffffff', 0.86],
  '/textures/red_banner.png': [1, '#ffffff', 0.86],
  '/textures/pillar_side.png': [0.14, '#e8eaee', 1],
  '/textures/pillar_top.png': [0.14, '#e8eaee', 1],
  '/textures/ivy.png': [0.62, '#e8eed0', 0.66],
};

const LEAF_TEXTURES = new Set(['/textures/leaves.png', '/textures/leaves_orange.png', '/textures/leaves_pink.png']);
const ALPHA_GROUPS = { cutout: CUTOUT_GROUP, blend: BLEND_GROUP, coverage: GLASS_GROUP };
const BLOCK_GLOW: Glow = ['#ffd29a', 2.6];

function groupOf(path: string, alpha: BlockDef['alpha']) {
  if (path === BLOCK_DEFS.water.top) return WATER_GROUP;
  if (path === BLOCK_DEFS.lava.top) return LAVA_GROUP;
  if (alpha) return ALPHA_GROUPS[alpha];
  return LEAF_TEXTURES.has(path) ? LEAVES_GROUP : SOLID_GROUP;
}

export const SURFACES: Surface[] = [];

export const FACE_SURFACES = {} as Record<BlockId, { top: number; side: number; bottom: number; bond?: number }>;

for (const id of Object.keys(BLOCK_DEFS) as BlockId[]) {
  const def = BLOCK_DEFS[id];
  const indexOf = (path: string) => {
    const group = groupOf(path, def.alpha);
    const glow = def.emissive ? BLOCK_GLOW : undefined;
    const found = SURFACES.findIndex((s) => s.path === path && s.tint === def.tint && s.glow === glow && s.group === group);
    return found >= 0 ? found : SURFACES.push({ path, grade: GRADES[path] ?? PLAIN, tint: def.tint, glow, group }) - 1;
  };
  FACE_SURFACES[id] = { top: indexOf(def.top), side: indexOf(def.side), bottom: indexOf(def.bottom), ...(def.bond && { bond: indexOf(def.bond) }) };
}

export const surfaceOf = (path: string) => SURFACES.findIndex((s) => s.path === path);

export const SURFACE_GROUPS = Uint8Array.from(SURFACES, (s) => s.group);

const plants = (kind: keyof typeof PLANT_TEXTURES, sway: number, grade = PLAIN) =>
  PLANT_TEXTURES[kind].map((path) => SURFACES.push({ path, grade, sway, group: CUTOUT_GROUP }) - 1);

export const PLANT_SURFACES = {
  tufts: plants('tufts', 0.16, [0.5, '#f2e7a2', 0.8]),
  mushrooms: plants('mushrooms', 0.03),
  rocks: plants('rocks', 0),
  flowers: plants('flowers', 0.13, [0.85, '#ffffff', 1]),
};

export const LANTERN_SURFACE =
  SURFACES.push({ path: BLOCK_DEFS.lantern.side, grade: PLAIN, glow: ['#ffce7a', 3.8], group: SOLID_GROUP }) - 1;
