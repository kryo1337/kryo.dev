export const FACINGS = ['N', 'S', 'E', 'W'] as const;

export type Facing = (typeof FACINGS)[number];

export const LADDER_IDS = FACINGS.map((f) => `ladder${f}` as const);

export const IVY_IDS = FACINGS.map((f) => `ivy${f}` as const);

export const BANNER_IDS = FACINGS.map((f) => `banner${f}` as const);

export const TRAPDOOR_IDS = FACINGS.flatMap((f) => [`trapdoor${f}`, `trapdoor${f}T`, `trapdoor${f}O`, `trapdoor${f}TO`] as const);

export const PANE_IDS = ['glassPane', 'ironBars', 'glassClayPane'] as const;

export const WALL_POST_IDS = ['fenceBrick', 'fenceCobble', 'fenceSmooth', 'fenceClay'] as const;

export const PLATE_IDS = ['plateStart', 'plateFinish'] as const;

export const LIQUID_IDS = ['water', 'lava'] as const;

export const FALLING = 8;

export const FLOW_IDS = LIQUID_IDS.flatMap((l) => [...([1, 2, 3, 4, 5, 6, 7] as const).map((n) => `${l}${n}` as const), `${l}Fall` as const]);

export const SHAPE_MATERIALS = ['Brick', 'Wood', 'Cobble', 'Smooth', 'Dark', 'Clay', 'White', 'Sand'] as const;

export const SAND_LAYER_IDS = ([1, 2, 3, 4, 5, 6, 7] as const).map((n) => `sandLayer${n}` as const);

export const AXES = ['X', 'Z'] as const;

export const AXIS_MODELS = ['latticeGrid', 'latticeStar', 'carpet'] as const;

export const FACING_MODELS = ['reliefSun', 'frieze', 'sunRing', 'stoneTable'] as const;

export const PLAIN_MODELS = ['lampRing', 'lampGlobe', 'brazier'] as const;

export const MODEL_IDS = [
  ...AXIS_MODELS.flatMap((id) => AXES.map((axis) => `${id}${axis}` as const)),
  ...FACING_MODELS.flatMap((id) => FACINGS.map((facing) => `${id}${facing}` as const)),
  ...PLAIN_MODELS,
];

export type ModelId = (typeof MODEL_IDS)[number];

export const WIDE_MODEL_IDS = MODEL_IDS.filter((id) => /^(relief|sunRing|stoneTable|carpet|lampRing)/.test(id));

export type ShapeMaterial = (typeof SHAPE_MATERIALS)[number];

type SlabId = `slab${ShapeMaterial}` | `slab${ShapeMaterial}Top`;
type StairId = `stair${ShapeMaterial}` | `stair${ShapeMaterial}${Facing}` | `stair${ShapeMaterial}${Facing}I`;

const slabIds = <M extends ShapeMaterial>(m: M) => [`slab${m}`, `slab${m}Top`] as const;

const stairVariants = <M extends ShapeMaterial>(m: M) =>
  [...FACINGS.map((f) => `stair${m}${f}` as const), ...FACINGS.map((f) => `stair${m}${f}I` as const)];

const familyIds = <M extends ShapeMaterial>(m: M) => [...slabIds(m), `stair${m}` as const, ...stairVariants(m)];

export type BlockId =
  | 'grass'
  | 'grassFull'
  | 'dirt'
  | 'stone'
  | 'brick'
  | 'planks'
  | 'path'
  | 'leaves'
  | 'leavesOrange'
  | 'leavesPine'
  | 'hedge'
  | 'log'
  | 'logBirch'
  | 'lamp'
  | 'glowstone'
  | 'chiseled'
  | SlabId
  | 'fenceBrick'
  | StairId
  | 'water'
  | 'snowCap'
  | 'lantern'
  | 'ice'
  | 'slime'
  | 'ladder'
  | (typeof LADDER_IDS)[number]
  | 'trapdoor'
  | (typeof TRAPDOOR_IDS)[number]
  | (typeof PANE_IDS)[number]
  | (typeof PLATE_IDS)[number]
  | 'sand'
  | 'lava'
  | (typeof FLOW_IDS)[number]
  | 'leavesPink'
  | 'cobble'
  | 'cobbleMossy'
  | 'brickMossy'
  | 'brickCracked'
  | 'smoothStone'
  | 'darkStone'
  | 'plasterWhite'
  | 'plasterRed'
  | 'planksDark'
  | 'barrel'
  | 'coarseDirt'
  | 'fenceCobble'
  | 'fenceWood'
  | 'ivy'
  | (typeof IVY_IDS)[number]
  | 'chain'
  | 'clay'
  | 'clayTile'
  | 'glassClay'
  | 'pillar'
  | 'fenceSmooth'
  | 'fenceClay'
  | 'banner'
  | (typeof BANNER_IDS)[number]
  | (typeof SAND_LAYER_IDS)[number]
  | 'sandstone'
  | 'masonry'
  | 'ribbedStone'
  | 'plasterSand'
  | 'floorSlab'
  | 'floorStar'
  | 'bronze'
  | 'rock'
  | 'rockDark'
  | 'woodCarved'
  | 'clothRed'
  | 'clothSand'
  | 'clothDark'
  | 'lampGlow'
  | (typeof AXIS_MODELS)[number]
  | (typeof FACING_MODELS)[number]
  | ModelId;

export interface BlockDef {
  top: string;
  side: string;
  bottom: string;
  emissive?: boolean;
  tint?: string;
  alpha?: 'cutout' | 'blend' | 'coverage';
  bond?: string;
}

const uniform = (path: string): BlockDef => ({ top: path, side: path, bottom: path });

const defsOf = <I extends BlockId>(ids: readonly I[], def: BlockDef) => Object.fromEntries(ids.map((id) => [id, def])) as Record<I, BlockDef>;

const BRICK_DEF = uniform('/textures/brick_grey.png');
const COBBLE_DEF = uniform('/textures/cobble.png');
const SMOOTH_DEF = uniform('/textures/smooth_stone.png');
const DARK_DEF = uniform('/textures/dark_stone.png');
const PLANKS_DARK_DEF = uniform('/textures/planks_dark.png');
const CLAY_DEF = uniform('/textures/red_clay.png');
const WHITE_DEF = uniform('/textures/plaster_white.png');
const BANNER_DEF = uniform('/textures/red_banner.png');
const IVY_DEF: BlockDef = { ...uniform('/textures/ivy.png'), alpha: 'cutout' };
const LADDER_DEF: BlockDef = { top: '/textures/ladder.png', side: '/textures/ladder.png', bottom: '/textures/ladder.png', alpha: 'cutout' };
const TRAPDOOR_DEF: BlockDef = { top: '/textures/trapdoor.png', side: '/textures/trapdoor.png', bottom: '/textures/trapdoor.png' };
const SAND_DEF = uniform('/textures/dune_sand.png');
const SANDSTONE_DEF = uniform('/textures/sandstone.png');
const BRONZE_DEF = uniform('/textures/bronze.png');
const WATER_DEF: BlockDef = { top: '/textures/water.png', side: '/textures/water.png', bottom: '/textures/water.png' };
const LAVA_DEF: BlockDef = { top: '/textures/lava.png', side: '/textures/lava.png', bottom: '/textures/lava.png', emissive: true };

export const BLOCK_DEFS: Record<BlockId, BlockDef> = {
  grass: { top: '/textures/grass_top.png', side: '/textures/dirt_grass.png', bottom: '/textures/dirt.png' },
  grassFull: { top: '/textures/grass_top.png', side: '/textures/grass_top.png', bottom: '/textures/dirt.png' },
  dirt: { top: '/textures/dirt.png', side: '/textures/dirt.png', bottom: '/textures/dirt.png' },
  stone: { top: '/textures/stone.png', side: '/textures/stone.png', bottom: '/textures/stone.png' },
  brick: { top: '/textures/brick_grey.png', side: '/textures/brick_grey.png', bottom: '/textures/brick_grey.png' },
  planks: { top: '/textures/wood.png', side: '/textures/wood.png', bottom: '/textures/wood.png' },
  path: { top: '/textures/gravel_stone.png', side: '/textures/gravel_stone.png', bottom: '/textures/gravel_stone.png' },
  leaves: { top: '/textures/leaves.png', side: '/textures/leaves.png', bottom: '/textures/leaves.png' },
  leavesOrange: { top: '/textures/leaves_orange.png', side: '/textures/leaves_orange.png', bottom: '/textures/leaves_orange.png' },
  leavesPine: { top: '/textures/leaves.png', side: '/textures/leaves.png', bottom: '/textures/leaves.png', tint: '#6fa055' },
  hedge: { top: '/textures/leaves.png', side: '/textures/leaves.png', bottom: '/textures/leaves.png' },
  log: { top: '/textures/trunk_top.png', side: '/textures/trunk_side.png', bottom: '/textures/trunk_top.png' },
  logBirch: { top: '/textures/trunk_white_top.png', side: '/textures/trunk_white_side.png', bottom: '/textures/trunk_white_top.png' },
  lamp: { top: '/textures/glass_frame.png', side: '/textures/glass_frame.png', bottom: '/textures/glass_frame.png', emissive: true },
  glowstone: { top: '/textures/glowstone.png', side: '/textures/glowstone.png', bottom: '/textures/glowstone.png', emissive: true },
  chiseled: { top: '/textures/chiseled_brick.png', side: '/textures/chiseled_brick.png', bottom: '/textures/chiseled_brick.png' },
  ...defsOf(slabIds('Brick'), BRICK_DEF),
  fenceBrick: BRICK_DEF,
  ...defsOf(['stairBrick', ...stairVariants('Brick')], BRICK_DEF),
  water: WATER_DEF,
  snowCap: { top: '/textures/snow.png', side: '/textures/stone_snow.png', bottom: '/textures/stone.png' },
  lantern: { top: '/textures/glowstone.png', side: '/textures/glowstone.png', bottom: '/textures/glowstone.png', emissive: true },
  ice: { top: '/textures/ice.png', side: '/textures/ice.png', bottom: '/textures/ice.png', alpha: 'blend' },
  slime: { top: '/textures/slime.png', side: '/textures/slime.png', bottom: '/textures/slime.png', alpha: 'blend' },
  ladder: LADDER_DEF,
  ...(Object.fromEntries(LADDER_IDS.map((id) => [id, LADDER_DEF])) as Record<(typeof LADDER_IDS)[number], BlockDef>),
  trapdoor: TRAPDOOR_DEF,
  ...(Object.fromEntries(TRAPDOOR_IDS.map((id) => [id, TRAPDOOR_DEF])) as Record<(typeof TRAPDOOR_IDS)[number], BlockDef>),
  glassPane: { top: '/textures/glass_pane_top.png', side: '/textures/glass_pane.png', bottom: '/textures/glass_pane_top.png', alpha: 'cutout' },
  ironBars: { top: '/textures/iron_bars.png', side: '/textures/iron_bars.png', bottom: '/textures/iron_bars.png', alpha: 'cutout' },
  plateStart: { top: '/textures/plate_start.png', side: '/textures/plate_start.png', bottom: '/textures/plate_start.png' },
  plateFinish: { top: '/textures/plate_finish.png', side: '/textures/plate_finish.png', bottom: '/textures/plate_finish.png' },
  sand: SAND_DEF,
  lava: LAVA_DEF,
  ...(Object.fromEntries(FLOW_IDS.map((id) => [id, id.startsWith('water') ? WATER_DEF : LAVA_DEF])) as Record<(typeof FLOW_IDS)[number], BlockDef>),
  leavesPink: { top: '/textures/leaves_pink.png', side: '/textures/leaves_pink.png', bottom: '/textures/leaves_pink.png' },
  cobble: COBBLE_DEF,
  cobbleMossy: uniform('/textures/cobble_mossy.png'),
  brickMossy: uniform('/textures/brick_mossy.png'),
  brickCracked: uniform('/textures/brick_cracked.png'),
  smoothStone: SMOOTH_DEF,
  darkStone: DARK_DEF,
  plasterWhite: WHITE_DEF,
  plasterRed: uniform('/textures/plaster_red.png'),
  planksDark: PLANKS_DARK_DEF,
  barrel: { top: '/textures/barrel_top.png', side: '/textures/barrel_side.png', bottom: '/textures/barrel_top.png' },
  coarseDirt: uniform('/textures/coarse_dirt.png'),
  ...defsOf(familyIds('Wood'), PLANKS_DARK_DEF),
  ...defsOf(familyIds('Cobble'), COBBLE_DEF),
  ...defsOf(familyIds('Smooth'), SMOOTH_DEF),
  ...defsOf(familyIds('Dark'), DARK_DEF),
  fenceCobble: COBBLE_DEF,
  fenceWood: uniform('/textures/fence_wood.png'),
  ivy: IVY_DEF,
  ...defsOf(IVY_IDS, IVY_DEF),
  chain: { ...uniform('/textures/chain.png'), alpha: 'cutout' },
  clay: CLAY_DEF,
  clayTile: uniform('/textures/red_clay_tile.png'),
  ...defsOf(familyIds('Clay'), CLAY_DEF),
  ...defsOf(familyIds('White'), WHITE_DEF),
  glassClay: { ...uniform('/textures/red_glass.png'), alpha: 'coverage' },
  glassClayPane: { top: '/textures/glass_clay_top.png', side: '/textures/red_glass.png', bottom: '/textures/glass_clay_top.png', alpha: 'coverage' },
  pillar: { top: '/textures/pillar_top.png', side: '/textures/pillar_side.png', bottom: '/textures/pillar_top.png' },
  fenceSmooth: SMOOTH_DEF,
  fenceClay: CLAY_DEF,
  banner: BANNER_DEF,
  ...defsOf(BANNER_IDS, BANNER_DEF),
  ...defsOf(SAND_LAYER_IDS, SAND_DEF),
  sandstone: SANDSTONE_DEF,
  ...defsOf(familyIds('Sand'), SANDSTONE_DEF),
  masonry: { ...uniform('/textures/masonry_left.png'), top: '/textures/floor_slab.png', bond: '/textures/masonry_right.png' },
  ribbedStone: { ...uniform('/textures/ribbed_stone.png'), top: '/textures/floor_slab.png', bottom: '/textures/sandstone.png' },
  plasterSand: uniform('/textures/plaster_sand.png'),
  floorSlab: uniform('/textures/floor_slab.png'),
  floorStar: { ...uniform('/textures/floor_slab.png'), top: '/textures/floor_star.png' },
  bronze: BRONZE_DEF,
  rock: uniform('/textures/desert_rock.png'),
  rockDark: uniform('/textures/desert_rock_dark.png'),
  woodCarved: uniform('/textures/wood_carved.png'),
  clothRed: uniform('/textures/cloth_red.png'),
  clothSand: uniform('/textures/cloth_sand.png'),
  clothDark: uniform('/textures/cloth_dark.png'),
  lampGlow: { ...uniform('/textures/lamp_glow.png'), emissive: true },
  ...defsOf([...AXIS_MODELS, ...FACING_MODELS, ...MODEL_IDS], SANDSTONE_DEF),
};

export const SHAPED_IDS = [
  ...SHAPE_MATERIALS.flatMap((m) => [...slabIds(m), ...stairVariants(m)]),
  ...WALL_POST_IDS,
  'fenceWood',
  'chain',
  ...IVY_IDS,
  ...BANNER_IDS,
  ...LADDER_IDS,
  ...TRAPDOOR_IDS,
  ...PANE_IDS,
  ...PLATE_IDS,
  ...SAND_LAYER_IDS,
  ...MODEL_IDS,
] as const satisfies readonly BlockId[];

const SLABS = new Set<BlockId>(SHAPE_MATERIALS.map((m) => `slab${m}` as const));
const STAIRS = new Set<BlockId>(SHAPE_MATERIALS.map((m) => `stair${m}` as const));

export const isSlab = (id: BlockId): id is `slab${ShapeMaterial}` => SLABS.has(id);
export const isStair = (id: BlockId): id is `stair${ShapeMaterial}` => STAIRS.has(id);

const GENERIC_IDS: Partial<Record<BlockId, BlockId>> = Object.fromEntries([
  ...SHAPE_MATERIALS.flatMap((m) => [[`slab${m}Top`, `slab${m}`], ...stairVariants(m).map((id) => [id, `stair${m}`])]),
  ...LADDER_IDS.map((id) => [id, 'ladder']),
  ...IVY_IDS.map((id) => [id, 'ivy']),
  ...BANNER_IDS.map((id) => [id, 'banner']),
  ...TRAPDOOR_IDS.map((id) => [id, 'trapdoor']),
  ...AXIS_MODELS.flatMap((id) => AXES.map((axis) => [`${id}${axis}`, id])),
  ...FACING_MODELS.flatMap((id) => FACINGS.map((facing) => [`${id}${facing}`, id])),
]);

export const genericId = (id: BlockId): BlockId => GENERIC_IDS[id] ?? id;


export const NON_OCCLUDING = new Set<BlockId>([...LIQUID_IDS, ...FLOW_IDS, 'hedge', 'lamp', 'lantern', 'ice', 'slime', 'glassClay', ...SHAPED_IDS]);

export const BLOCK_IDS = Object.keys(BLOCK_DEFS) as BlockId[];

export const CODES = Object.fromEntries(BLOCK_IDS.map((id, i) => [id, i + 1])) as Record<BlockId, number>;

export const LIQUID_KIND = new Uint8Array(BLOCK_IDS.length + 1);
export const LIQUID_LEVEL = new Uint8Array(BLOCK_IDS.length + 1);
export const LIQUID_CODES = [[], ...LIQUID_IDS.map((l) => [CODES[l], ...FLOW_IDS.filter((id) => id.startsWith(l)).map((id) => CODES[id])])];
LIQUID_CODES.forEach((codes, kind) => codes.forEach((code, level) => {
  LIQUID_KIND[code] = kind;
  LIQUID_LEVEL[code] = level;
}));

export const SOLID = Uint8Array.of(0, ...BLOCK_IDS.map((id) => (LIQUID_KIND[CODES[id]] ? 0 : 1)));

export const OPAQUE = Uint8Array.of(0, ...BLOCK_IDS.map((id) => (NON_OCCLUDING.has(id) ? 0 : 1)));
