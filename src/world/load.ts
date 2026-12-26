import { decodeWorld, WORLD_URL } from './worldgen/bake';
import { collectParticles } from './scene/particles';
import { LOW_END } from './quality';
import { openMesher } from './render/mesh-client';
import { buildMeshes, takeReleased } from './render/sectors';
import { advance, chunkState, FRONTIER, GENERATED, MESHED, paintChunk, runSliced } from './map/chunks';
import { fillWorld, finishWorld, indexWorld } from './map/world-data';

const BAKED =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('baked'));

let bake: ArrayBuffer | null = null;

function generated(chunk: number) {
  paintChunk(chunk);
  advance(chunk, GENERATED);
}

function meshed(chunk: number) {
  paintChunk(chunk);
  advance(chunk, MESHED);
}

function* paintRest(): Generator<void, void> {
  for (const chunk of FRONTIER) {
    if (chunkState(chunk) >= GENERATED) continue;
    generated(chunk);
    yield;
  }
}

async function generate() {
  const { generateWorld } = await import('./worldgen/generate');
  function* steps(): Generator<void, void> {
    for (const step of generateWorld(FRONTIER)) {
      if (step?.stage === 'blocks') generated(step.chunk);
      yield;
    }
    yield* paintRest();
    yield* buildMeshes(FRONTIER, meshed);
    if (!LOW_END) yield* collectParticles();
  }
  await runSliced(steps());
}

async function download(): Promise<ArrayBuffer> {
  const response = await fetch(WORLD_URL);
  if (!response.ok) throw new Error(`${WORLD_URL} answered ${response.status}`);
  return response.arrayBuffer();
}

async function loadBaked() {
  const mesher = openMesher();
  try {
    bake = await download();
    fillWorld(decodeWorld(new Uint8Array(bake)));
    await runSliced(indexWorld());
    finishWorld();
  } catch (error) {
    bake = null;
    mesher.stop();
    console.warn('The baked world did not load, generating it instead.', error);
    return generate();
  }
  const particles = async () => {
    if (!LOW_END) await runSliced(collectParticles());
  };
  await Promise.all([runSliced(paintRest()), particles(), mesh(bake, mesher)]);
}

async function mesh(bytes: ArrayBuffer, mesher = openMesher()) {
  try {
    await mesher.run(bytes, meshed);
  } catch (error) {
    bake = null;
    console.warn('The world worker failed, building the meshes on the main thread.', error);
    await runSliced(buildMeshes(FRONTIER, meshed));
  }
}

const remesh = () => (bake ? mesh(bake) : runSliced(buildMeshes(FRONTIER, meshed)));

let building: Promise<void> | null = null;

export function loadWorld() {
  if (building && takeReleased()) building = remesh();
  return (building ??= BAKED ? loadBaked() : generate());
}
