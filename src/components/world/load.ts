import { generateWorld } from './map';
import { buildMeshes, rebuildSectors } from './render/sectors';
import { advance, chunkState, FRONTIER, GENERATED, MESHED, paintChunk, runSliced } from './ui/chunks';

function generated(chunk: number) {
  paintChunk(chunk);
  advance(chunk, GENERATED);
}

function* worldSteps(): Generator<void, void> {
  for (const step of generateWorld(FRONTIER)) {
    if (step?.stage === 'blocks') generated(step.chunk);
    yield;
  }
  for (const chunk of FRONTIER) {
    if (chunkState(chunk) >= GENERATED) continue;
    generated(chunk);
    yield;
  }
  yield* buildMeshes(FRONTIER, (chunk) => {
    paintChunk(chunk);
    advance(chunk, MESHED);
  });
}

let building: Promise<void> | null = null;

export function loadWorld() {
  const rebuild = building && rebuildSectors();
  if (rebuild) building = runSliced(rebuild);
  return (building ??= runSliced(worldSteps()));
}
