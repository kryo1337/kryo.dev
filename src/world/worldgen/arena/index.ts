import { decorSupportY, type WorldContent } from '../../map/layout';
import { voxelIndex } from '../../map/voxels';
import { buildFountain } from '../fountain';
import { createCanvas } from './canvas';
import { buryCoveredGrass, fillGround } from './ground';
import { applyHandTerrain, measureHandTerrain } from './hand-terrain';
import { lowerLakeShore } from './lake';
import { placeMachines } from './machines';
import { buildRuins } from './ruins';
import { carveStream } from './stream';
import { fountainFlowers, plantTrees, scatterBushesAndRocks, sowPlants } from './vegetation';

function occupiedCells(decor: WorldContent['decor']): Set<number> {
  const decorCells = new Set<number>();
  for (const spots of Object.values(decor)) {
    for (const spot of spots) {
      const support = decorSupportY(spot);
      decorCells.add(voxelIndex(spot.x, support, spot.z));
      decorCells.add(voxelIndex(spot.x, support + 1, spot.z));
    }
  }
  return decorCells;
}

export function buildWorld(): WorldContent {
  const canvas = createCanvas();
  lowerLakeShore(canvas);
  const channel = carveStream(canvas);
  fillGround(canvas, channel);
  applyHandTerrain(canvas);
  measureHandTerrain(canvas);

  buildFountain(canvas.set);
  const flowers = fountainFlowers(canvas);
  const machines = placeMachines(canvas);
  buildRuins(canvas);

  scatterBushesAndRocks(canvas);
  const trees = plantTrees(canvas);
  applyHandTerrain(canvas);
  buryCoveredGrass(canvas);

  const decor = sowPlants(canvas, trees, flowers);
  return { voxels: canvas.voxels, ...machines, decor, decorCells: occupiedCells(decor) };
}
