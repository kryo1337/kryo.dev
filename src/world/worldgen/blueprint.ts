import { CODES, SAND_LAYER_IDS } from '../map/blocks';
import { duneHeight } from '../map/dunes';
import { SIZE_X, SIZE_Y, SIZE_Z, type Voxels, X0, Y0, Z0 } from '../map/voxels';
import { court } from './court';
import { facade } from './facade';
import { garden } from './garden';
import { hall } from './hall';
import { palace } from './palace';
import type { Blueprint } from './parts';
import { pool } from './pool';
import { ribs } from './ribs';
import { rocks } from './rocks';
import { roof } from './roof';
import { sanctuary } from './sanctuary';
import { throne } from './throne';

export const BLUEPRINT: Blueprint = {
  ground({ codes }: Voxels) {
    for (let cx = 0; cx < SIZE_X; cx++) {
      for (let cz = 0; cz < SIZE_Z; cz++) {
        const base = (cx * SIZE_Z + cz) * SIZE_Y;
        const eighths = Math.round((duneHeight(cx + X0 + 0.5, cz + Z0 + 0.5) - Y0) * 8);
        const full = eighths >> 3;
        codes.fill(CODES.sand, base, base + full);
        if (eighths & 7) codes[base + full] = CODES[SAND_LAYER_IDS[(eighths & 7) - 1]];
      }
    }
  },
  parts: [...rocks, palace, facade, hall, throne, pool, court, roof, garden, ribs, sanctuary],
};
