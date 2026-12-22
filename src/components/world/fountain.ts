import { BlockId } from './blocks';

type Put = (x: number, y: number, z: number, id: BlockId) => void;

const CW: Record<string, string> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const FLIP: Record<string, string> = { E: 'W', W: 'E' };
const STAIR = /^(stair\w+)([NSEW])(I?)$/;

const refacing = (id: BlockId, map: Record<string, string>) => id.replace(STAIR, (_, m, f, i) => `${m}${map[f] ?? f}${i}`) as BlockId;

const CORE: [number, BlockId][] = [
  [-1, 'darkStone'],
  [0, 'darkStone'],
  [1, 'darkStone'],
  [2, 'smoothStone'],
  [3, 'smoothStone'],
  [4, 'smoothStone'],
  [5, 'pillar'],
  [6, 'smoothStone'],
  [7, 'water'],
  [8, 'glowstone'],
  [9, 'smoothStone'],
  [10, 'chiseled'],
  [11, 'fenceClay'],
];

const SIDE: [number, number, number, BlockId][] = [
  [0, -1, 1, 'darkStone'],
  [0, 0, 1, 'darkStone'],
  [0, 1, 1, 'stairDarkS'],
  [0, 2, 1, 'clayTile'],
  [0, 3, 1, 'smoothStone'],
  [0, 4, 1, 'water'],
  [0, 6, 1, 'stairWhiteSI'],
  [0, 7, 1, 'water1'],
  [0, 8, 1, 'glassClay'],
  [0, 9, 1, 'stairWhiteS'],
  [0, 10, 1, 'slabWhite'],
  [1, -1, 1, 'darkStone'],
  [1, 0, 1, 'darkStone'],
  [1, 1, 1, 'darkStone'],
  [1, 2, 1, 'pillar'],
  [1, 3, 1, 'smoothStone'],
  [1, 4, 1, 'water'],
  [1, 6, 1, 'slabWhiteTop'],
  [1, 7, 1, 'smoothStone'],
  [1, 8, 1, 'fenceSmooth'],
  [1, 9, 1, 'slabWhite'],

  [0, -1, 2, 'clayTile'],
  [0, 0, 2, 'water'],
  [0, 1, 2, 'water'],
  [0, 3, 2, 'stairWhiteSI'],
  [0, 4, 2, 'waterFall'],
  [0, 5, 2, 'waterFall'],
  [0, 6, 2, 'waterFall'],
  [0, 7, 2, 'water2'],
  [1, -1, 2, 'darkStone'],
  [1, 0, 2, 'water'],
  [1, 1, 2, 'water'],
  [1, 3, 2, 'stairWhiteSI'],
  [1, 4, 2, 'smoothStone'],
  [1, 5, 2, 'slabClay'],
  [2, -1, 2, 'glowstone'],
  [2, 0, 2, 'water'],
  [2, 1, 2, 'water'],
  [2, 4, 2, 'slabWhiteTop'],

  [0, -1, 3, 'stone'],
  [0, 0, 3, 'waterFall'],
  [0, 1, 3, 'waterFall'],
  [0, 2, 3, 'waterFall'],
  [0, 3, 3, 'waterFall'],
  [0, 4, 3, 'water1'],
  [1, -1, 3, 'clayTile'],
  [1, 0, 3, 'water'],
  [1, 1, 3, 'water'],
  [1, 4, 3, 'stairWhiteSI'],
  [2, -1, 3, 'darkStone'],
  [2, 0, 3, 'water'],
  [2, 1, 3, 'water'],
  [3, 1, 3, 'darkStone'],
  [3, 2, 3, 'pillar'],
  [3, 3, 3, 'chiseled'],
  [3, 4, 3, 'fenceClay'],
  [3, 5, 3, 'lantern'],

  [0, 1, 4, 'stairWhiteS'],
  [1, 1, 4, 'stairWhiteS'],
  [2, 1, 4, 'chiseled'],
  [2, 2, 4, 'slabWhite'],
  [3, 1, 4, 'hedge'],
  [3, 3, 4, 'stairWhiteSI'],
  [4, 1, 4, 'hedge'],
];

export const FOUNTAIN_FALLS: [number, number][] = [[0, -3], [3, 0], [0, 3], [-3, 0]];

export function buildFountain(put: Put) {
  for (const [y, id] of CORE) put(0, y, 0, id);
  for (const [u, y, v, id] of SIDE) {
    for (const s of u === 0 || u === v ? [1] : [1, -1]) {
      let x = u * s;
      let z = -v;
      let turned = s > 0 ? id : refacing(id, FLIP);
      for (let k = 0; k < 4; k++) {
        put(x, y, z, turned);
        [x, z] = [-z, x];
        turned = refacing(turned, CW);
      }
    }
  }
}
