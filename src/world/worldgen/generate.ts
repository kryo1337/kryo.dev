import { fillWorld, finishWorld, indexWorld, keepGenerated, WORLD } from '../map/world-data';
import { BLUEPRINT } from './blueprint';
import { applyEdits, checkEdits, parseEdits } from './edits';
import EDITS_TEXT from './edits.txt?raw';
import { buildParts } from './parts';

export function checkBlueprint(blueprint = BLUEPRINT, text = EDITS_TEXT) {
  const world = buildParts(blueprint);
  const edits = parseEdits(text);
  return { world, edits, problems: checkEdits(world.voxels, edits, blueprint.parts, world.machineCells) };
}

export function* generateWorld(blueprint = BLUEPRINT, text = EDITS_TEXT): Generator<undefined, void> {
  if (WORLD.generated) return;
  const { world: built, edits, problems } = checkBlueprint(blueprint, text);
  const { builders, ...world } = built;
  if (problems.length) console.warn(`The saved edits do not fit the generated world:\n${problems.join('\n')}`);
  yield;
  keepGenerated({ voxels: world.voxels, machineCells: world.machineCells, builders, parts: blueprint.parts, text, problems });
  applyEdits(world.voxels, edits, blueprint.parts);
  fillWorld(world);
  yield;
  yield* indexWorld();
  finishWorld();
}
