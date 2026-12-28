import type { View } from './camera';
import { CHUNKS, type Cloud, FACES, isFilled, ORIGIN } from './format';
import type { Mesh } from './mesh';

const PICKS = 4;
const LONGEST_PATH = 24;
const STILL_PAUSE = 0.09;
const SMALLEST = 2.4;
const LARGEST = 6.5;
const GROWTH = 0.031;
const TICKS = 100;
const REST = 45;
const FORGET = 7;
export const RINGS = 8;
const RING_LIFE = 3;
const TAP = 0.16;
const CHARGE = 1.4;
const COOLING = 9;
const HIGHEST = 18;

type Point = [x: number, y: number];

interface Waves {
  rings: Float32Array;
  powers: Float32Array;
  charge: Float32Array;
  lift: number;
}

interface Touch {
  point: (x: number, y: number, move: boolean) => void;
  press: (x: number, y: number) => void;
  release: () => void;
  cancel: () => void;
  out: () => void;
  light: (hit: readonly number[], radius: number, time: number) => void;
  read: (view: View, time: number, reach: number) => void;
  waves: (time: number) => Waves;
}

const unevenness = (x: number, y: number, z: number) => Math.abs(Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453) % 1;
const chunkOf = (cell: number) => Math.min(CHUNKS - 1, Math.max(0, cell >> 4));

export const ticksOf = (time: number) => Math.floor(time * TICKS) & 65535;

export function createTouch(mesh: Mesh, { quads, starts, filled }: Cloud): Touch {
  const { touched } = mesh;
  const cells = new Uint16Array(quads.buffer);
  const rings: { at: number[]; born: number; power: number }[] = [];
  const waves: Waves = { rings: new Float32Array(RINGS * 4), powers: new Float32Array(RINGS), charge: new Float32Array(4), lift: 0 };
  const litChunks = new Map<number, number>();
  let path: Point[] = [];
  let resting: Point | null = null;
  let asked = 0;
  let held: { point: Point; since?: number; at?: number[]; freed: boolean } | null = null;
  let read = 0;

  function light(hit: readonly number[], radius: number, time: number) {
    const [x, y, z] = hit.map((v, i) => v + ORIGIN[i]);
    const now = ticksOf(time);
    for (let cx = chunkOf(x - radius); cx <= chunkOf(x + radius); cx++) {
      for (let cz = chunkOf(z - radius); cz <= chunkOf(z + radius); cz++) {
        const chunk = cx * CHUNKS + cz;
        const first = starts[chunk * FACES];
        const end = starts[(chunk + 1) * FACES];
        let any = false;
        for (let quad = first; quad < end; quad++) {
          const [bx, by, bz] = [cells[quad * 6] >> 4, cells[quad * 6 + 1] >> 4, cells[quad * 6 + 2] >> 4];
          const far = Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z);
          if (far > radius) continue;
          const force = Math.min(1, (1 - far / radius) * 1.35 + 0.95 * (unevenness(bx, by, bz) - 0.62));
          if (force <= 0.05) continue;
          const at = quad * 4;
          const rested = ((now - touched[at + 1]) & 65535) > REST;
          if (!touched[at + 2] || rested) touched[at] = now;
          touched[at + 1] = now;
          touched[at + 2] = Math.max(rested ? 0 : touched[at + 2], force * 255);
          any = true;
        }
        if (!any) continue;
        litChunks.set(chunk, time);
        mesh.upload(first, end - first);
      }
    }
  }

  function forget(time: number) {
    for (const [chunk, last] of litChunks) {
      if (time - last < FORGET) continue;
      const first = starts[chunk * FACES];
      const end = starts[(chunk + 1) * FACES];
      touched.fill(0, first * 4, end * 4);
      mesh.upload(first, end - first);
      litChunks.delete(chunk);
    }
  }

  function blockUnder({ eye, forward, right, up, focal, shift }: View, [x, y]: Point, reach: number) {
    const across = (x * 2 - 1 + shift[0]) / focal[0];
    const along = (1 - y * 2 + shift[1]) / focal[1];
    const ray = forward.map((v, k) => v + right[k] * across + up[k] * along);
    const from = eye.map((v, k) => v + ORIGIN[k]);
    const cell = from.map(Math.floor);
    const step = ray.map(Math.sign);
    const width = ray.map((v) => Math.abs(1 / v));
    const next = from.map((v, k) => (ray[k] > 0 ? cell[k] + 1 - v : v - cell[k]) * width[k]);
    for (let far = 0; far < reach; ) {
      if (isFilled(filled, cell[0], cell[1], cell[2])) return { hit: cell.map((v, k) => v + 0.5 - ORIGIN[k]), far };
      const axis = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      far = next[axis];
      next[axis] += width[axis];
      cell[axis] += step[axis];
    }
    return null;
  }

  function load(view: View, time: number, reach: number) {
    const { charge } = waves;
    charge[3] = charge[3] > 0.01 ? charge[3] * Math.exp((read - time) * COOLING) : 0;
    if (!held) return;
    held.since ??= time;
    held.at = blockUnder(view, held.point, reach)?.hit ?? held.at;
    const full = Math.min(1, Math.max(0, (time - held.since - TAP) / CHARGE));
    const power = full * full * (3 - 2 * full);
    if (held.at) charge.set([...held.at, power]);
    if (!held.freed) return;
    if (held.at) rings.push({ at: held.at, born: time, power });
    if (rings.length > RINGS) rings.shift();
    held = null;
  }

  return {
    light,
    point(x, y, move) {
      const point: Point = [x, y];
      if (move) resting = point;
      if (held && !held.freed) held.point = point;
      path.push(point);
      if (path.length > LONGEST_PATH) path.shift();
    },
    press(x, y) {
      held = { point: [x, y], freed: false };
    },
    release() {
      if (held) held.freed = true;
    },
    cancel() {
      if (!held?.freed) held = null;
    },
    out() {
      resting = null;
      path = [];
    },
    read(view, time, reach) {
      forget(time);
      load(view, time, reach);
      read = time;
      if (!path.length && resting && time - asked > STILL_PAUSE) path = [resting];
      if (!path.length) return;
      const every = Math.max(1, (path.length - 1) / (PICKS - 1));
      const chosen = path.filter((_, i) => i === path.length - 1 || Math.floor(i / every) !== Math.floor((i - 1) / every));
      path = [];
      asked = time;
      for (const point of chosen) {
        const found = blockUnder(view, point, reach);
        if (!found) continue;
        light(found.hit, Math.min(LARGEST, Math.max(SMALLEST, found.far * GROWTH)), time);
      }
    },
    waves(time) {
      waves.rings.fill(-1);
      waves.lift = waves.charge[3] * HIGHEST;
      rings.forEach(({ at, born, power }, i) => {
        if (time - born > RING_LIFE * (1 + power)) return;
        waves.rings.set([...at, time - born], i * 4);
        waves.powers[i] = power;
        waves.lift = Math.max(waves.lift, power * HIGHEST);
      });
      return waves;
    },
  };
}
