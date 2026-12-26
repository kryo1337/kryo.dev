import { BlockId, PLAYER_STATE, voxelIndex, WorldEdit } from '../map';

export const PALETTE: BlockId[] = [
  'brick',
  'brickMossy',
  'brickCracked',
  'chiseled',
  'slabBrick',
  'stairBrick',
  'fenceBrick',
  'cobble',
  'cobbleMossy',
  'slabCobble',
  'stairCobble',
  'fenceCobble',
  'smoothStone',
  'pillar',
  'slabSmooth',
  'stairSmooth',
  'fenceSmooth',
  'darkStone',
  'slabDark',
  'stairDark',
  'plasterWhite',
  'slabWhite',
  'stairWhite',
  'plasterRed',
  'clay',
  'clayTile',
  'slabClay',
  'stairClay',
  'fenceClay',
  'glowstone',
  'lantern',
  'stone',
  'planks',
  'planksDark',
  'slabWood',
  'stairWood',
  'fenceWood',
  'barrel',
  'log',
  'logBirch',
  'leaves',
  'leavesOrange',
  'leavesPine',
  'leavesPink',
  'hedge',
  'grass',
  'dirt',
  'coarseDirt',
  'path',
  'sand',
  'lamp',
  'water',
  'lava',
  'ladder',
  'ivy',
  'banner',
  'trapdoor',
  'glassPane',
  'glassClay',
  'glassClayPane',
  'ironBars',
  'chain',
  'ice',
  'slime',
  'plateStart',
  'plateFinish',
];

export function editExport(edits: WorldEdit[], player: typeof PLAYER_STATE) {
  const first = new Map<number, WorldEdit['op']>();
  const last = new Map<number, WorldEdit>();
  for (const e of edits) {
    const k = voxelIndex(e.x, e.y, e.z);
    if (!first.has(k)) first.set(k, e.op);
    last.set(k, e);
  }
  const json = Array.from(last)
    .filter(([k, e]) => e.op === 'place' || first.get(k) === 'remove')
    .map(([, e]) => `    [${e.x}, ${e.y}, ${e.z}, ${e.op === 'place' ? `'${e.id}'` : 'null'}],`)
    .join('\n');
  const pos = `PLAYER ${JSON.stringify({
    x: +player.x.toFixed(2),
    y: +player.y.toFixed(2),
    z: +player.z.toFixed(2),
    yaw: +player.yaw.toFixed(2),
  })}`;
  return { json, pos };
}
