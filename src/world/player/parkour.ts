import { useSyncExternalStore } from 'react';
import { blockAt, BlockId } from '../map';
import { createPlayerState, HALF_WIDTH, HEIGHT as PLAYER_HEIGHT } from '../physics/mc189';
import type { Box } from '../physics/types';
import { PHYSICS_WORLD } from '../physics/world';

export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number };

type Mark = { key: string; x: number; y: number; z: number };

type BestStore = Pick<Storage, 'getItem' | 'setItem'>;

export type Run = {
  phase: 'idle' | 'ready' | 'armed' | 'running' | 'finished';
  start: Mark | null;
  entry: Pose | null;
  last: { x: number; z: number } | null;
  time: number;
  best: number | null;
  previousBest: number | null;
  storage: () => BestStore;
};

type RunView = {
  phase: Exclude<Run['phase'], 'idle'>;
  time: number;
  best: number | null;
  previousBest: number | null;
};

const STORAGE_KEY = 'kryo.world.parkour';
const INSET = 0.0625;
const HEIGHT = 0.0625;
const FALL_Y = -20;
const ENTRY_DROP = 1;
const ENTRY_RISE = 0.5;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

export function createRun(storage: () => BestStore = () => localStorage): Run {
  return {
    phase: 'idle',
    start: null,
    entry: null,
    last: null,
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
          return { key: `${x},${y},${z}`, x: x + 0.5, y, z: z + 0.5 };
        }
      }
    }
  }
  return null;
}

export function floorAt(x: number, y: number, z: number): number | null {
  const near: Box[] = [];
  const [minX, maxX, minZ, maxZ] = [x - HALF_WIDTH, x + HALF_WIDTH, z - HALF_WIDTH, z + HALF_WIDTH];
  PHYSICS_WORLD.collectBoxes(minX, y - ENTRY_DROP, minZ, maxX, y + ENTRY_RISE + PLAYER_HEIGHT, maxZ, near);
  const column = near.filter((b) => b.minX < maxX && b.maxX > minX && b.minZ < maxZ && b.maxZ > minZ);
  const floor = Math.max(...column.map((b) => b.maxY).filter((top) => top <= y + ENTRY_RISE));
  if (floor < y - ENTRY_DROP || column.some((b) => b.maxY > floor && b.minY < floor + PLAYER_HEIGHT)) return null;
  return floor;
}

function entryPose(plate: Mark, fromX: number, fromZ: number, yaw: number, pitch: number): Pose {
  const sides = [...SIDES].sort((a, b) => (b[0] - a[0]) * fromX + (b[1] - a[1]) * fromZ);
  for (const [dx, dz] of sides) {
    const x = plate.x + dx;
    const z = plate.z + dz;
    const y = floorAt(x, plate.y, z);
    if (y === null || touched(createPlayerState(x, y, z).box, 'plateStart')) continue;
    return { x, y, z, yaw: (Math.atan2(dx, -dz) * 180) / Math.PI, pitch };
  }
  return { x: plate.x, y: plate.y, z: plate.z, yaw, pitch };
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

export function restartRun(run: Run): Pose | null {
  if (!run.entry) return null;
  run.phase = 'ready';
  run.time = 0;
  run.previousBest = null;
  run.last = null;
  return run.entry;
}

export const isRacing = ({ phase }: Pick<Run, 'phase'>) => phase === 'armed' || phase === 'running';

export const flyAllowed = (run: Run) => !isRacing(run);

export function stepRun(run: Run, box: Box, yaw: number, pitch: number): Pose | null {
  if (box.minY < FALL_Y && run.phase !== 'finished') return restartRun(run);
  const x = (box.minX + box.maxX) / 2;
  const z = (box.minZ + box.maxZ) / 2;
  const last = run.last;
  run.last = { x, z };
  const start = touched(box, 'plateStart');
  if (start) {
    if (run.phase !== 'armed') {
      const moved = last !== null && Math.hypot(last.x - x, last.z - z) > 0.01;
      if (moved) run.entry = entryPose(start, last.x - x, last.z - z, yaw, pitch);
      else if (run.start?.key !== start.key) run.entry = entryPose(start, x - start.x, z - start.z, yaw, pitch);
    }
    arm(run, start);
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

export const useRunView = () => useSyncExternalStore(subscribeRun, getRunView, () => null);

export function formatTicks(ticks: number) {
  const cs = ticks * 5;
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
