import type { BufferGeometry } from 'three';
import { WORLD } from '../map/world-data';
import { LOW_END } from '../quality';
import { blockSand, BORDER_SECTORS } from './borderSand';
import { buildScenery, type Scenery, unpackGeometry } from './scenery';
import type { SceneryMessage, SceneryRequest } from './scenery.worker';

const LIMIT_MS = 20000;

let worker: Worker | null = null;
let scenery: Promise<Scenery> | null = null;
const waiting = new Map<number, (blocks: BufferGeometry) => void>();

function deliver(sector: number, blocks: BufferGeometry) {
  waiting.get(sector)?.(blocks);
  waiting.delete(sector);
}

function giveUp(error: unknown) {
  if (!worker) return;
  console.warn('The scenery worker failed, building the desert on the main thread.', error);
  worker.terminate();
  worker = null;
  for (const sector of waiting.keys()) deliver(sector, blockSand(BORDER_SECTORS[sector]));
}

function ask(): Promise<Scenery> {
  return new Promise<Scenery>((resolve, reject) => {
    const fail = (error: unknown) => {
      giveUp(error);
      reject(error);
    };
    const limit = setTimeout(() => fail(new Error(`no scenery after ${LIMIT_MS} ms`)), LIMIT_MS);
    worker = new Worker(new URL('./scenery.worker.ts', import.meta.url), { type: 'module' });
    worker.onerror = (event) => {
      event.preventDefault();
      fail(new Error(event.message || 'the worker script did not load'));
    };
    worker.onmessageerror = () => fail(new Error('a worker message could not be read'));
    worker.onmessage = ({ data }: MessageEvent<SceneryMessage>) => {
      if (data.type === 'blocks') return deliver(data.sector, unpackGeometry(data.blocks));
      clearTimeout(limit);
      resolve({ shade: data.shade, sand: unpackGeometry(data.sand), rocks: data.rocks.map(unpackGeometry), smooth: data.smooth.map(unpackGeometry) });
    };
    const codes = WORLD.voxels.codes.slice();
    worker.postMessage({ type: 'scenery', codes, low: LOW_END } satisfies SceneryRequest, [codes.buffer]);
  });
}

export const loadScenery = () => (scenery ??= ask().catch(() => buildScenery(LOW_END)));

export function requestBlocks(sector: number, onBlocks: (blocks: BufferGeometry) => void) {
  waiting.set(sector, onBlocks);
  if (worker) worker.postMessage({ type: 'blocks', sector } satisfies SceneryRequest);
  else deliver(sector, blockSand(BORDER_SECTORS[sector]));
}
