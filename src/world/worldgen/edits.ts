import type { BlockId } from '../map/blocks';
import { columnIndex } from '../map/voxels';
import rows from './world-edits.json';

export type WorldEditRow = [number, number, number, BlockId | null];

export const WORLD_EDITS = rows as WorldEditRow[];

export const ROWS_BEFORE_TREES = 506;
export const ROWS_BEFORE_MEADOW = 3067;
export const ROWS_PLANTED = WORLD_EDITS.length;

export const VEG_FREE = new Set(WORLD_EDITS.slice(0, ROWS_BEFORE_TREES).map(([x, , z]) => columnIndex(x, z)));
