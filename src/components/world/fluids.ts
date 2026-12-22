import { FALLING, LIQUID_CODES, LIQUID_KIND, LIQUID_LEVEL } from './blocks';
import { SIZE_X, SIZE_Y, SIZE_Z, Voxels } from './voxels';

export interface FluidEdit {
  index: number;
  code: number;
}

export interface FluidChange {
  index: number;
  prev: number;
  code: number;
}

export const FLUID_CAP = 65536;
const PASSES = 8;
const SLOPE = 4;
const REACH = 5;
const ROW = SIZE_Y * SIZE_Z;
const STEPS = [ROW, -ROW, SIZE_Y, -SIZE_Y];

function sideOf(i: number, d: number): number {
  const column = (i - (i % SIZE_Y)) / SIZE_Y;
  const z = column % SIZE_Z;
  const x = (column - z) / SIZE_Z;
  if (d === 0 ? x === SIZE_X - 1 : d === 1 ? x === 0 : d === 2 ? z === SIZE_Z - 1 : z === 0) return -1;
  return i + STEPS[d];
}

const belowOf = (i: number) => (i % SIZE_Y === 0 ? -1 : i - 1);
const aboveOf = (i: number) => (i % SIZE_Y === SIZE_Y - 1 ? -1 : i + 1);

function neighbours(i: number): number[] {
  return [sideOf(i, 0), sideOf(i, 1), sideOf(i, 2), sideOf(i, 3), belowOf(i), aboveOf(i)].filter((n) => n >= 0);
}

export function settleFluids(
  voxels: Voxels,
  edits: readonly FluidEdit[],
  blocked: (index: number) => boolean = () => false
): FluidChange[] | null {
  const codes = voxels.codes;
  const overlay = new Map<number, number>();
  const get = (i: number) => overlay.get(i) ?? codes[i];
  for (const e of edits) overlay.set(e.index, e.code);

  function settleKind(kind: number, seeds: readonly number[]): number[] | null {
    const before = new Map<number, number>();
    const write = (i: number, code: number) => {
      if (!before.has(i)) before.set(i, get(i));
      overlay.set(i, code);
    };
    const flowing = (c: number) => LIQUID_KIND[c] === kind && LIQUID_LEVEL[c] > 0;
    const passable = (i: number) => {
      const c = get(i);
      return (c === 0 || flowing(c)) && !blocked(i);
    };
    const drop = (i: number) => {
      const b = belowOf(i);
      return b >= 0 && passable(b);
    };

    const torn = new Set<number>();
    for (const s of seeds) {
      const sy = s % SIZE_Y;
      const column = (s - sy) / SIZE_Y;
      const sz = column % SIZE_Z;
      const sx = (column - sz) / SIZE_Z;
      for (let x = Math.max(0, sx - REACH); x <= Math.min(SIZE_X - 1, sx + REACH); x++) {
        for (let z = Math.max(0, sz - REACH); z <= Math.min(SIZE_Z - 1, sz + REACH); z++) {
          for (let y = Math.max(0, sy - 1); y <= Math.min(SIZE_Y - 1, sy + 1); y++) {
            const start = (x * SIZE_Z + z) * SIZE_Y + y;
            if (torn.has(start) || !flowing(get(start))) continue;
            torn.add(start);
            const stack = [start];
            while (stack.length) {
              for (const n of neighbours(stack.pop()!)) {
                if (torn.has(n) || !flowing(get(n))) continue;
                torn.add(n);
                stack.push(n);
              }
            }
            if (torn.size + overlay.size > FLUID_CAP) return null;
          }
        }
      }
    }
    for (const t of torn) write(t, 0);

    const queue: number[] = [];
    const queued = new Set<number>();
    const consider = (i: number) => {
      if (LIQUID_KIND[get(i)] === kind && !queued.has(i)) {
        queued.add(i);
        queue.push(i);
      }
    };
    for (const s of seeds) {
      consider(s);
      for (const n of neighbours(s)) consider(n);
    }
    for (const t of torn) for (const n of neighbours(t)) consider(n);

    const slopes = new Map<number, number[]>();
    const distance = (start: number, from: number) => {
      if (drop(start)) return 0;
      const seen = new Set([from, start]);
      let frontier = [start];
      for (let step = 1; step <= SLOPE; step++) {
        const next: number[] = [];
        for (const c of frontier) {
          for (let d = 0; d < 4; d++) {
            const n = sideOf(c, d);
            if (n < 0 || seen.has(n) || !passable(n)) continue;
            if (drop(n)) return step;
            seen.add(n);
            next.push(n);
          }
        }
        frontier = next;
      }
      return Infinity;
    };
    const directions = (i: number) => {
      let dirs = slopes.get(i);
      if (dirs) return dirs;
      dirs = [];
      let best = Infinity;
      for (let d = 0; d < 4; d++) {
        const n = sideOf(i, d);
        if (n < 0 || !passable(n)) continue;
        const cost = distance(n, i);
        if (cost < best || !dirs.length) {
          best = cost;
          dirs = [d];
        } else if (cost === best) dirs.push(d);
      }
      slopes.set(i, dirs);
      return dirs;
    };
    const target = (t: number, level: number) => {
      const a = aboveOf(t);
      const want = a >= 0 && LIQUID_KIND[get(a)] === kind ? FALLING : level;
      const cur = get(t);
      if (cur !== 0) {
        const held = LIQUID_LEVEL[cur];
        if (held === FALLING || (want !== FALLING && want >= held)) return;
      }
      write(t, LIQUID_CODES[kind][want]);
      queue.push(t);
    };

    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      const c = get(i);
      if (LIQUID_KIND[c] !== kind) continue;
      const b = belowOf(i);
      if (b >= 0 && passable(b)) {
        target(b, FALLING);
      } else {
        const level = LIQUID_LEVEL[c] === FALLING ? 0 : LIQUID_LEVEL[c];
        if (level < 7) for (const d of directions(i)) target(sideOf(i, d), level + 1);
      }
      if (overlay.size > FLUID_CAP) return null;
    }

    return [...before].filter(([i, code]) => get(i) !== code).map(([i]) => i);
  }

  const pending: number[][] = [[], edits.map((e) => e.index), edits.map((e) => e.index)];
  for (let pass = 0; pending[1].length || pending[2].length; pass++) {
    if (pass === PASSES) return null;
    const kind = 1 + (pass % 2);
    const changed = settleKind(kind, pending[kind]);
    if (!changed) return null;
    pending[kind] = [];
    pending[3 - kind].push(...changed);
  }

  const changes: FluidChange[] = [];
  for (const [index, code] of overlay) if (code !== codes[index]) changes.push({ index, prev: codes[index], code });
  return changes;
}
