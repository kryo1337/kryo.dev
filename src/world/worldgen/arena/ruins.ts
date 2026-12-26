import type { BlockId } from '../../map/blocks';
import type { Canvas } from './canvas';

const CORNER: [number, number, number, BlockId][] = [
  [-12, 1, -12, 'slabBrick'],
  [-12, 2, -12, 'glowstone'],
  [-11, 1, -12, 'stairBrickEI'],
  [-12, 1, -11, 'stairBrickSI'],
  [-12, 1, -10, 'slabBrickTop'],
  [-10, 1, -12, 'slabBrickTop'],
  [-12, 2, -10, 'fenceBrick'],
  [-12, 3, -10, 'slabBrick'],
  [-12, 3, -11, 'stairBrickN'],
  [-12, 3, -12, 'slabBrickTop'],
  [-11, 3, -12, 'stairBrickW'],
  [-10, 2, -12, 'fenceBrick'],
  [-10, 3, -12, 'slabBrick'],
  [-13, 1, -13, 'slabBrickTop'],
  [-13, 2, -13, 'fenceBrick'],
  [-13, 1, -12, 'stairBrickNI'],
  [-13, 3, -12, 'stairBrickN'],
  [-13, 3, -13, 'slabBrick'],
  [-12, 3, -13, 'stairBrickW'],
  [-12, 1, -13, 'stairBrickWI'],
  [-12, 4, -12, 'slabBrick'],
  [-11, 1, -13, 'leavesPine'],
  [-13, 1, -11, 'leavesPine'],
];

const EDGE: [number, number, number, BlockId][] = [
  [-12, 1, -2, 'stairBrickSI'],
  [-12, 1, -1, 'stairBrickS'],
  [-12, 1, 0, 'slabBrickTop'],
  [-12, 1, 1, 'stairBrickN'],
  [-12, 1, 2, 'stairBrickNI'],
  [-12, 2, -2, 'fenceBrick'],
  [-12, 2, 0, 'glowstone'],
  [-12, 2, 2, 'fenceBrick'],
  [-12, 3, -2, 'stairBrickS'],
  [-12, 3, -1, 'stairBrickSI'],
  [-12, 3, 0, 'slabBrick'],
  [-12, 3, 1, 'stairBrickNI'],
  [-12, 3, 2, 'stairBrickN'],
  [-12, 4, 0, 'slabBrick'],
];

const STAIR_CW: Record<string, string> = { N: 'W', W: 'S', S: 'E', E: 'N' };
const rotateStair = (id: BlockId): BlockId => {
  const m = /^stairBrick([NSEW])(I?)$/.exec(id);
  return m ? (`stairBrick${STAIR_CW[m[1]]}${m[2]}` as BlockId) : id;
};

export function buildRuins({ set }: Canvas) {
  for (let k = 0; k < 4; k++) {
    for (const [bx, by, bz, bid] of [...CORNER, ...EDGE]) {
      let x = bx;
      let z = bz;
      let id = bid;
      for (let r = 0; r < k; r++) {
        const nx = z;
        z = -x;
        x = nx;
        id = rotateStair(id);
      }
      set(x, by, z, id);
    }
  }
}
