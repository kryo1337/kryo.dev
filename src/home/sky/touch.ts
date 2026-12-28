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
const RINGS = 3;
const RING_LIFE = 3;

type Point = [x: number, y: number, ring: boolean];

export interface Touch {
  point: (x: number, y: number, move: boolean) => void;
  ring: (x: number, y: number) => void;
  out: () => void;
  light: (hit: readonly number[], radius: number, time: number) => void;
  read: (view: View, time: number, reach: number) => void;
  rings: (time: number) => Float32Array;
}

const unevenness = (x: number, y: number, z: number) => Math.abs(Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453) % 1;
const chunkOf = (cell: number) => Math.min(CHUNKS - 1, Math.max(0, cell >> 4));

export const ticksOf = (time: number) => Math.floor(time * TICKS) & 65535;

export function createTouch(mesh: Mesh, { quads, starts, filled }: Cloud): Touch {
  const { touched } = mesh;
  const cells = new Uint16Array(quads.buffer);
  const rings: { at: number[]; born: number }[] = [];
  const uploaded = new Float32Array(RINGS * 4);
  const litChunks = new Map<number, number>();
  let path: Point[] = [];
  let resting: Point | null = null;
  let asked = 0;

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

  return {
    light,
    point(x, y, move) {
      const point: Point = [x, y, false];
      if (move) resting = point;
      path.push(point);
      if (path.length > LONGEST_PATH) path.shift();
    },
    ring(x, y) {
      path.push([x, y, true]);
    },
    out() {
      resting = null;
      path = path.filter((point) => point[2]);
    },
    read(view, time, reach) {
      forget(time);
      if (!path.length && resting && time - asked > STILL_PAUSE) path = [resting];
      if (!path.length) return;
      const every = Math.max(1, (path.length - 1) / (PICKS - 1));
      const chosen = path.filter((point, i) => point[2] || i === path.length - 1 || Math.floor(i / every) !== Math.floor((i - 1) / every));
      path = [];
      asked = time;
      for (const point of chosen) {
        const found = blockUnder(view, point, reach);
        if (!found) continue;
        light(found.hit, Math.min(LARGEST, Math.max(SMALLEST, found.far * GROWTH)), time);
        if (!point[2]) continue;
        rings.push({ at: found.hit, born: time });
        if (rings.length > RINGS) rings.shift();
      }
    },
    rings(time) {
      uploaded.fill(-1);
      rings.forEach(({ at, born }, i) => {
        if (time - born < RING_LIFE) uploaded.set([...at, time - born], i * 4);
      });
      return uploaded;
    },
  };
}
