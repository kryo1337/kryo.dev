import { BufferAttribute, BufferGeometry, Color } from 'three';
import { type Mountain, mountainReach, mountainShape } from '../map/mountains';
import { hash2, valueNoise } from '../map/noise';
import { SIZE_X } from '../map/voxels';
import { SUN_DIR } from './sky';

type Palette = 'red' | 'rust' | 'pale' | 'dark';

const MOUNTAINS: (Mountain & { colors: Palette })[] = [
  { kind: 'massif', x: -400, z: -150, long: 150, wide: 64, height: 132, turn: 1.35, colors: 'red' },
  { kind: 'spires', x: -270, z: -330, long: 70, wide: 40, height: 96, turn: -0.4, colors: 'rust' },
  { kind: 'mesa', x: -60, z: -420, long: 130, wide: 66, height: 92, turn: 0.15, colors: 'pale' },
  { kind: 'ridge', x: 170, z: -500, long: 190, wide: 60, height: 124, turn: 0.35, colors: 'dark' },
  { kind: 'domes', x: 330, z: -270, long: 92, wide: 48, height: 78, turn: 0.9, colors: 'rust' },
  { kind: 'massif', x: 560, z: -330, long: 170, wide: 70, height: 150, turn: 0.7, colors: 'red' },
  { kind: 'spires', x: 470, z: 60, long: 84, wide: 44, height: 88, turn: 1.5, colors: 'dark' },
  { kind: 'mesa', x: 420, z: 260, long: 120, wide: 58, height: 100, turn: -0.8, colors: 'red' },
  { kind: 'arch', x: 235, z: 330, long: 66, wide: 20, height: 74, turn: -0.35, colors: 'rust' },
  { kind: 'massif', x: 60, z: 450, long: 130, wide: 58, height: 110, turn: -0.1, colors: 'pale' },
  { kind: 'domes', x: -200, z: 400, long: 130, wide: 62, height: 104, turn: 0.4, colors: 'red' },
  { kind: 'arch', x: -330, z: 235, long: 58, wide: 18, height: 66, turn: 0.9, colors: 'dark' },
  { kind: 'ridge', x: -520, z: 170, long: 170, wide: 58, height: 112, turn: 1.45, colors: 'rust' },
];

const PALETTES: Record<Palette, Color[]> = {
  red: ['#8f4a2a', '#a35a33', '#7d3f25', '#b0683c', '#8a4628'].map((hex) => new Color(hex)),
  rust: ['#b5652f', '#a65526', '#c27a3f', '#98491f', '#b86f38'].map((hex) => new Color(hex)),
  pale: ['#bd8a5a', '#a9744a', '#cd9f6e', '#b27f52', '#96623d'].map((hex) => new Color(hex)),
  dark: ['#68382a', '#7a4430', '#573024', '#87513a', '#6f3c2b'].map((hex) => new Color(hex)),
};
const SCREE = new Color('#b57844');
const CAP = new Color('#d3a577');

const EDGE = SIZE_X / 2;
const FLOOR = -6;
const LOW_SHADE = 0.6;
const ROUND = 0.6;

interface Side {
  dx: number;
  dz: number;
  corners: [x: number, z: number][];
}

const SIDES: Side[] = [
  { dx: 1, dz: 0, corners: [[1, 1], [1, 0]] },
  { dx: -1, dz: 0, corners: [[0, 0], [0, 1]] },
  { dx: 0, dz: 1, corners: [[0, 1], [1, 1]] },
  { dx: 0, dz: -1, corners: [[1, 0], [0, 0]] },
];

function mountainGeometry(mountain: Mountain & { colors: Palette }, cell: number): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const lights: number[] = [];
  const indices: number[] = [];

  const quad = (corners: number[][], normal: number[], color: Color, shades: number[], suns: number[]) => {
    const at = positions.length / 3;
    corners.forEach((corner, i) => {
      positions.push(...corner);
      normals.push(...normal);
      colors.push(color.r, color.g, color.b);
      lights.push(shades[i], suns[i]);
    });
    if (shades[0] + shades[2] < shades[1] + shades[3]) indices.push(at + 1, at + 2, at + 3, at + 1, at + 3, at);
    else indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };

  const { x: mx, z: mz, height: tall } = mountain;
  const shape = mountainShape(mountain, cell);
  const reach = Math.ceil(mountainReach(mountain) / cell);
  const size = reach * 2 + 1;
  const sunk = Math.ceil(-FLOOR / cell) + 1;
  const base = -sunk * cell;
  const tops = new Int16Array(size * size);
  const lows = new Int16Array(size * size);
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const x = mx + (i - reach) * cell;
      const z = mz + (j - reach) * cell;
      const top = shape.top(x, z);
      if (top < cell * 0.5) continue;
      const hollow = shape.hollow(x, z);
      tops[i * size + j] = Math.round(top / cell) + sunk;
      if (hollow > cell) lows[i * size + j] = Math.min(tops[i * size + j], Math.round(hollow / cell) + sunk);
    }
  }
  const outside = (i: number, j: number) => i < 0 || j < 0 || i >= size || j >= size;
  const top = (i: number, j: number) => (outside(i, j) ? 0 : tops[i * size + j]);
  const low = (i: number, j: number) => (outside(i, j) ? 0 : lows[i * size + j]);
  const highest = tops.reduce((a, b) => Math.max(a, b), 0);

  const step = 1 / Math.max(Math.abs(SUN_DIR.x), Math.abs(SUN_DIR.z));
  const sunlit = (i: number, j: number, y: number) => {
    for (let t = step; y + SUN_DIR.y * t < highest; t += step) {
      const u = Math.floor(i + SUN_DIR.x * t);
      const v = Math.floor(j + SUN_DIR.z * t);
      if (outside(u, v)) return 1;
      const at = y + SUN_DIR.y * t;
      if (tops[u * size + v] > at && lows[u * size + v] <= at) return 0;
    }
    return 1;
  };

  const slope = (i: number, j: number) => {
    let gx = 0;
    let gz = 0;
    for (let di = -2; di <= 2; di++) {
      for (let dj = -2; dj <= 2; dj++) {
        gx -= top(i + di, j + dj) * Math.sign(di);
        gz -= top(i + di, j + dj) * Math.sign(dj);
      }
    }
    const length = Math.hypot(gx, gz) || 1;
    return [gx / length, gz / length, Math.min(1, length / 60)];
  };

  const layerTilt = (hash2(mx, mz) - 0.5) * 0.16;
  const rockAt = (i: number, j: number, k: number) => {
    const y = (k - sunk) * cell;
    if (y <= tall * 0.09) return SCREE;
    const wander = 9 * valueNoise(i * cell + mx, j * cell - mz, 40) + layerTilt * (i - reach) * cell;
    const layer = Math.floor((y + wander) / 8);
    if (y > tall * 0.8 && hash2(layer, 3) > 0.35) return CAP;
    return PALETTES[mountain.colors][Math.floor(hash2(layer, mx) * 5)];
  };
  const X = (i: number) => mx + (i - reach - 0.5) * cell;
  const Z = (j: number) => mz + (j - reach - 0.5) * cell;
  const Y = (k: number) => base + k * cell;

  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const high = top(i, j);
      const under = low(i, j);
      if (high <= under) continue;
      const [ox, oz, steep] = slope(i, j);
      const cover = (di: number, dj: number) => {
        const covered = Number(top(i + di, j) > high) + Number(top(i, j + dj) > high) + Number(top(i + di, j + dj) > high);
        return 1 - covered * 0.16;
      };
      const lit = sunlit(i + 0.5, j + 0.5, high + 0.05);
      const lean = 0.45 * steep;
      quad(
        [[X(i), Y(high), Z(j)], [X(i), Y(high), Z(j + 1)], [X(i + 1), Y(high), Z(j + 1)], [X(i + 1), Y(high), Z(j)]],
        [ox * lean, 1 - lean * 0.3, oz * lean],
        rockAt(i, j, high),
        [cover(-1, -1), cover(-1, 1), cover(1, 1), cover(1, -1)],
        [lit, lit, lit, lit]
      );
      if (under > 0) {
        quad(
          [[X(i), Y(under), Z(j)], [X(i + 1), Y(under), Z(j)], [X(i + 1), Y(under), Z(j + 1)], [X(i), Y(under), Z(j + 1)]],
          [0, -1, 0],
          rockAt(i, j, under),
          [0.7, 0.7, 0.7, 0.7],
          [0, 0, 0, 0]
        );
      }
      for (const { dx, dz, corners } of SIDES) {
        if ((dx > 0 && X(i + 1) > EDGE) || (dx < 0 && X(i) < -EDGE) || (dz > 0 && Z(j + 1) > EDGE) || (dz < 0 && Z(j) < -EDGE)) continue;
        const foot = top(i + dx, j + dz);
        const eave = low(i + dx, j + dz);
        const normal = [dx * (1 - ROUND) + ox * ROUND, 0.08, dz * (1 - ROUND) + oz * ROUND];
        const shade = (k: number) => LOW_SHADE + (1 - LOW_SHADE) * Math.min(1, Math.max(0, k - foot) / 5);
        const sun = (k: number) => sunlit(i + 0.5 + dx * 0.6, j + 0.5 + dz * 0.6, k);
        const [[ax, az], [bx, bz]] = corners;
        for (const [from, to] of [[under, Math.min(high, eave)], [Math.max(under, foot), high]]) {
          for (let k = from; k < to; ) {
            const color = rockAt(i, j, k + 1);
            let end = k + 1;
            while (end < to && rockAt(i, j, end + 1) === color) end++;
            const lower = sun(k + 0.3);
            const upper = sun(end - 0.3);
            quad(
              [[X(i + ax), Y(k), Z(j + az)], [X(i + bx), Y(k), Z(j + bz)], [X(i + bx), Y(end), Z(j + bz)], [X(i + ax), Y(end), Z(j + az)]],
              normal,
              color,
              [shade(k), shade(k), shade(end), shade(end)],
              [lower, lower, upper, upper]
            );
            k = end;
          }
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(Int8Array.from(normals, (n) => n * 127), 3, true));
  geometry.setAttribute('color', new BufferAttribute(Uint8Array.from(colors, (c) => c * 255), 3, true));
  geometry.setAttribute('light', new BufferAttribute(Uint8Array.from(lights, (l) => l * 255), 2, true));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

export const mountainGeometries = (cell: number) => MOUNTAINS.map((mountain) => mountainGeometry(mountain, cell));

const SHAPES = MOUNTAINS.map((mountain) => ({ ...mountain, reach: mountainReach(mountain), shape: mountainShape(mountain, 3) }));

export function mountainTop(x: number, z: number): number {
  let top = 0;
  for (const each of SHAPES) {
    if (Math.abs(x - each.x) > each.reach || Math.abs(z - each.z) > each.reach) continue;
    top = Math.max(top, each.shape.top(x, z));
  }
  return top;
}
