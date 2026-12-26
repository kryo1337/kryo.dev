import { BlockId, CODES } from '../map/blocks';
import { DecorSpot, decorSupportY, PlantKind } from '../map/layout';
import { setVoxel, SIZE_Y, voxelCode, voxelIndex, Voxels, Y0 } from '../map/voxels';
import { fillWorld, finishWorld, indexWorld, voxelCoords, WORLD } from '../map/world-data';
import { buildWorld } from './arena';
import { ROWS_BEFORE_MEADOW, ROWS_PLANTED, WORLD_EDITS, type WorldEditRow } from './edits';
import { meadowAt, plantAt } from './plants';
import { PLANTS, terrainSteps, TerrainStep } from './terrain';

export function applyWorldEdits(voxels: Voxels, rows: readonly WorldEditRow[]) {
  for (const [x, y, z, id] of rows) setVoxel(voxels, x, y, z, id ?? undefined);
}

const TREE: BlockId[] = ['log', 'logBirch', 'leaves', 'leavesOrange', 'leavesPine', 'leavesPink'];
const TREE_CODES = new Set(TREE.map((id) => CODES[id]));
const LEAF_CODES = new Set(TREE.slice(2).map((id) => CODES[id]));
const TOP = Y0 + SIZE_Y - 1;

function replantEdited() {
  const ground = new Map<number, number | null>();
  for (const [x, , z] of WORLD_EDITS) {
    const key = voxelIndex(x, Y0, z);
    if (ground.has(key)) continue;
    const code = (y: number) => voxelCode(WORLD.voxels, x, y, z);
    let top = TOP;
    while (top > Y0 && (!code(top) || TREE_CODES.has(code(top)))) top--;
    const plantable = code(top) === CODES.grass && !code(top + 1) && !WORLD.machineCells.has(voxelIndex(x, top + 1, z));
    ground.set(key, plantable ? top : null);
  }
  const decor = WORLD.decor;
  for (const kind of Object.keys(decor) as PlantKind[]) {
    decor[kind] = decor[kind].flatMap((spot) => {
      const top = ground.get(voxelIndex(spot.x, Y0, spot.z));
      if (top === undefined) return [spot];
      if (top === null) return [];
      return [decorSupportY(spot) === top ? spot : { ...spot, y: top + 1 }];
    });
  }
  const planted = new Set(Object.values(decor).flat().map((s) => voxelIndex(s.x, Y0, s.z)));
  const columns = (from: number, to: number) => new Set(WORLD_EDITS.slice(from, to).map(([x, , z]) => voxelIndex(x, Y0, z)));
  const sown = columns(0, ROWS_PLANTED);
  const meadow = columns(ROWS_BEFORE_MEADOW, ROWS_PLANTED);
  for (const [key, top] of ground) {
    if (top === null || planted.has(key) || !sown.has(key)) continue;
    const [x, , z] = voxelCoords(key);
    let shade = false;
    for (let y = top + 2; y <= Math.min(TOP, top + 14) && !shade; y++) shade = LEAF_CODES.has(voxelCode(WORLD.voxels, x, y, z));
    const plant = plantAt(x, z, shade) ?? (meadow.has(key) ? meadowAt(x, z) : null);
    if (plant) decor[plant[0]].push({ x, z, v: plant[1], y: top + 1 });
  }
  WORLD.decorCells.clear();
  for (const spot of Object.values(decor).flat()) {
    const support = decorSupportY(spot);
    WORLD.decorCells.add(voxelIndex(spot.x, support, spot.z));
    WORLD.decorCells.add(voxelIndex(spot.x, support + 1, spot.z));
  }
}

export function* generateWorld(order?: readonly number[]): Generator<TerrainStep | undefined, void> {
  if (WORLD.generated) return;
  fillWorld(buildWorld());
  yield;
  yield* terrainSteps(WORLD.voxels, order);
  applyWorldEdits(WORLD.voxels, WORLD_EDITS);
  for (const [kind, spots] of Object.entries(PLANTS) as [PlantKind, DecorSpot[]][]) WORLD.decor[kind].push(...spots);
  replantEdited();
  yield;
  yield* indexWorld();
  finishWorld();
}
