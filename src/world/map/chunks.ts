import { hash2, valueNoise } from './noise';
import { CHUNK, CHUNKS, X0 } from './size';

export { CHUNK, CHUNKS };
const ORIGIN = X0;
export const SECTOR = 5;

export const EMPTY = 0;
export const QUEUED = 1;
export const GENERATED = 2;
export const MESHED = 3;
export const DRAWN = 4;
export const DONE = 5;

const WEIGHTS = [0, 8, 30, 55, 85, 100];

export const chunkAt = (x: number, z: number) =>
  Math.floor((x - ORIGIN) / CHUNK) * CHUNKS + Math.floor((z - ORIGIN) / CHUNK);

const SPAWN_CHUNK = (CHUNKS - 1) / 2;

export const FRONTIER: number[] = [];
const rank = new Float32Array(CHUNKS * CHUNKS);
for (let cx = 0; cx < CHUNKS; cx++) {
  for (let cz = 0; cz < CHUNKS; cz++) {
    const i = cx * CHUNKS + cz;
    rank[i] = Math.hypot(cx - SPAWN_CHUNK, cz - SPAWN_CHUNK) + 2.6 * valueNoise(cx + 40, cz + 40, 3.5) + 0.9 * hash2(cx, cz);
    FRONTIER.push(i);
  }
}
FRONTIER.sort((a, b) => rank[a] - rank[b]);

const states = new Uint8Array(CHUNKS * CHUNKS);
const counts = new Int32Array(WEIGHTS.length);
let weight = 0;
const listeners = new Set<() => void>();

export const chunkState = (chunk: number) => states[chunk];

export function subscribeChunks(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const loadPercent = () => Math.floor(weight / FRONTIER.length);

export const lowestState = () => counts.findIndex((n) => n > 0);

export function resetChunks() {
  states.fill(EMPTY);
  counts.fill(0);
  counts[EMPTY] = FRONTIER.length;
  weight = 0;
  listeners.forEach((listener) => listener());
}

export function advance(chunk: number, state: number) {
  const from = states[chunk];
  if (from >= state) return;
  states[chunk] = state;
  counts[from]--;
  counts[state]++;
  weight += WEIGHTS[state] - WEIGHTS[from];
  listeners.forEach((listener) => listener());
}

export function advanceFrontier(fraction: number, state: number) {
  const n = Math.round(Math.min(1, fraction) * FRONTIER.length);
  for (let i = 0; i < n; i++) advance(FRONTIER[i], state);
}

export function runSliced<T>(steps: Generator<void, T>, budget = 8): Promise<T> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const start = performance.now();
      try {
        for (;;) {
          const step = steps.next();
          if (step.done) {
            channel.port1.close();
            resolve(step.value);
            return;
          }
          if (performance.now() - start > budget) break;
        }
      } catch (error) {
        channel.port1.close();
        reject(error);
        return;
      }
      channel.port2.postMessage(null);
    };
    channel.port2.postMessage(null);
  });
}

export function drain<T>(steps: Generator<void, T>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
