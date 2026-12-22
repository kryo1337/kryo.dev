import { blockAt, BlockId } from './map';
import type { Box } from './physics/types';

export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number };

type Mark = Pose & { key: string };

export type BestStore = Pick<Storage, 'getItem' | 'setItem'>;

export type Run = {
  phase: 'idle' | 'armed' | 'running' | 'finished';
  start: Mark | null;
  time: number;
  best: number | null;
  previousBest: number | null;
  storage: () => BestStore;
};

export type RunView = {
  phase: 'armed' | 'running' | 'finished';
  time: number;
  best: number | null;
  previousBest: number | null;
};

const STORAGE_KEY = 'kryo.world.parkour';
const INSET = 0.0625;
const HEIGHT = 0.0625;
const FALL_Y = -20;

export function createRun(storage: () => BestStore = () => localStorage): Run {
  return {
    phase: 'idle',
    start: null,
    time: 0,
    best: null,
    previousBest: null,
    storage,
  };
}

export const RUN = createRun();

export function resetRun(run: Run) {
  Object.assign(run, createRun(run.storage));
}

function touched(box: Box, id: BlockId): Mark | null {
  for (let x = Math.floor(box.minX); x <= Math.floor(box.maxX); x++) {
    for (let y = Math.floor(box.minY); y <= Math.floor(box.maxY); y++) {
      for (let z = Math.floor(box.minZ); z <= Math.floor(box.maxZ); z++) {
        if (
          blockAt(x, y, z) === id &&
          box.minX < x + 1 - INSET && box.maxX > x + INSET &&
          box.minY < y + HEIGHT && box.maxY > y &&
          box.minZ < z + 1 - INSET && box.maxZ > z + INSET
        ) {
          return { key: `${x},${y},${z}`, x: x + 0.5, y, z: z + 0.5, yaw: 0, pitch: 0 };
        }
      }
    }
  }
  return null;
}

function readBests(run: Run): Record<string, number> {
  try {
    const raw = JSON.parse(run.storage().getItem(STORAGE_KEY) ?? 'null');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function loadBest(run: Run, key: string): number | null {
  const value = readBests(run)[key];
  return Number.isInteger(value) && value > 0 ? value : null;
}

function arm(run: Run, start: Mark) {
  if (run.phase !== 'armed' || run.start?.key !== start.key) run.best = loadBest(run, start.key);
  run.phase = 'armed';
  run.start = start;
  run.time = 0;
  run.previousBest = null;
}

function finish(run: Run) {
  run.phase = 'finished';
  run.previousBest = run.best;
  if (run.best !== null && run.time >= run.best) return;
  run.best = run.time;
  try {
    run.storage().setItem(STORAGE_KEY, JSON.stringify({ ...readBests(run), [run.start!.key]: run.time }));
  } catch {}
}

export function stepRun(run: Run, box: Box, yaw: number, pitch: number): Pose | null {
  if (box.minY < FALL_Y && run.phase !== 'finished' && run.start) {
    arm(run, run.start);
    return run.start;
  }
  const start = touched(box, 'plateStart');
  if (start) {
    arm(run, { ...start, yaw, pitch });
    return null;
  }
  if (run.phase === 'armed') run.phase = 'running';
  if (run.phase !== 'running') return null;
  run.time++;
  if (touched(box, 'plateFinish')) finish(run);
  return null;
}

let view: RunView | null = null;
const listeners = new Set<() => void>();

export function publishRun(run: Run) {
  const next: RunView | null =
    run.phase === 'idle'
      ? null
      : {
          phase: run.phase,
          time: run.time,
          best: run.best,
          previousBest: run.previousBest,
        };
  const same =
    next === view ||
    (next !== null && view !== null && (Object.keys(next) as (keyof RunView)[]).every((k) => next[k] === view![k]));
  if (same) return;
  view = next;
  listeners.forEach((listener) => listener());
}

export function subscribeRun(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRunView() {
  return view;
}

export function formatTicks(ticks: number) {
  const cs = ticks * 5;
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
