import { BufferAttribute, BufferGeometry } from 'three';
import { duneHeight } from '../map/dunes';
import { valueNoise } from '../map/noise';
import { SIZE_X, X0, Z0 } from '../map/voxels';

export const BORDER = 80;
const CELL = 2;
const SKIRT = 1.5;
const SOFT = 0.85;
const LONGEST = 4;
const MARGIN = 3;
const SPAN = BORDER + MARGIN * 2;

export interface BorderSector {
  x: number;
  z: number;
}

const EDGE = SIZE_X / BORDER;

export const BORDER_SECTORS: BorderSector[] = Array.from({ length: (EDGE + 2) ** 2 }, (_, n) => [Math.floor(n / (EDGE + 2)) - 1, (n % (EDGE + 2)) - 1])
  .filter(([i, j]) => i < 0 || j < 0 || i >= EDGE || j >= EDGE)
  .map(([i, j]) => ({ x: X0 + i * BORDER, z: Z0 + j * BORDER }));

const toneAt = (x: number, y: number, z: number) => 0.8 + 0.2 * valueNoise(x + y * 3, z - y * 2, 13);

type Corner = [x: number, y: number, z: number];

class SandMesh {
  private positions: number[] = [];
  private normals: number[] = [];
  private tones: number[] = [];
  private grains: number[] = [];
  private indices: number[] = [];

  constructor(private slope: (x: number, z: number, y: number) => [gx: number, gz: number]) {}

  quad(corners: Corner[], [nx, ny, nz]: Corner, tones: number[], flip = false) {
    const at = this.positions.length / 3;
    corners.forEach(([x, y, z], i) => {
      const [gx, gz] = this.slope(x, z, y);
      const soft = SOFT / Math.hypot(gx, 1, gz);
      const normal = [-gx * soft + nx * (1 - SOFT), soft + ny * (1 - SOFT), -gz * soft + nz * (1 - SOFT)];
      const length = Math.hypot(...normal);
      this.positions.push(x, y, z);
      this.normals.push(...normal.map((n) => n / length));
      this.tones.push(tones[i], tones[i], tones[i]);
      if (ny) this.grains.push(x, -z);
      else this.grains.push(nx ? -nx * z : nz * x, y);
    });
    if (flip) this.indices.push(at + 1, at + 2, at + 3, at + 1, at + 3, at);
    else this.indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }

  wall(from: [x: number, z: number], to: [x: number, z: number], low: number, high: number, normal: Corner, tone: number) {
    this.quad([[from[0], low, from[1]], [to[0], low, to[1]], [to[0], high, to[1]], [from[0], high, from[1]]], normal, [tone, tone, tone, tone]);
  }

  finish(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('normal', new BufferAttribute(Int8Array.from(this.normals, (n) => Math.round(n * 127)), 3, true));
    geometry.setAttribute('color', new BufferAttribute(Uint8Array.from(this.tones, (t) => Math.round(t * 255)), 3, true));
    geometry.setAttribute('grain', new BufferAttribute(new Float32Array(this.grains), 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

export function smoothSand({ x: x0, z: z0 }: BorderSector): BufferGeometry {
  const count = BORDER / CELL;
  const size = count + 3;
  const heights = Float32Array.from({ length: size * size }, (_, n) => duneHeight(x0 + (Math.floor(n / size) - 1) * CELL, z0 + ((n % size) - 1) * CELL));
  const height = (x: number, z: number) => heights[((x - x0) / CELL + 1) * size + (z - z0) / CELL + 1];
  const mesh = new SandMesh((x, z) => [(height(x + CELL, z) - height(x - CELL, z)) / (2 * CELL), (height(x, z + CELL) - height(x, z - CELL)) / (2 * CELL)]);
  const corner = (x: number, z: number): Corner => [x, height(x, z), z];
  const tone = (x: number, z: number) => toneAt(x, Math.ceil(height(x, z)) - 1, z);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      const x = x0 + i * CELL;
      const z = z0 + j * CELL;
      const spots = [[x, z], [x, z + CELL], [x + CELL, z + CELL], [x + CELL, z]] as const;
      const corners = spots.map(([cx, cz]) => corner(cx, cz));
      const flip = Math.abs(corners[0][1] - corners[2][1]) > Math.abs(corners[1][1] - corners[3][1]);
      mesh.quad(corners, [0, 1, 0], spots.map(([cx, cz]) => tone(cx, cz)), flip);
    }
  }
  const skirt = (a: [number, number], b: [number, number], normal: Corner) => {
    const [p, q] = [corner(...a), corner(...b)];
    const tones = [tone(...a), tone(...b)];
    mesh.quad([[p[0], p[1] - SKIRT, p[2]], [q[0], q[1] - SKIRT, q[2]], q, p], normal, [tones[0], tones[1], tones[1], tones[0]]);
  };
  for (let k = 0; k < BORDER; k += CELL) {
    skirt([x0 + BORDER, z0 + k + CELL], [x0 + BORDER, z0 + k], [1, 0, 0]);
    skirt([x0, z0 + k], [x0, z0 + k + CELL], [-1, 0, 0]);
    skirt([x0 + k, z0 + BORDER], [x0 + k + CELL, z0 + BORDER], [0, 0, 1]);
    skirt([x0 + k + CELL, z0], [x0 + k, z0], [0, 0, -1]);
  }
  return mesh.finish();
}

export function blockSand({ x: x0, z: z0 }: BorderSector): BufferGeometry {
  const tops = Float32Array.from({ length: SPAN * SPAN }, (_, n) => Math.round(duneHeight(x0 + Math.floor(n / SPAN) - MARGIN + 0.5, z0 + (n % SPAN) - MARGIN + 0.5) * 8) / 8);
  const top = (cx: number, cz: number) => tops[(cx + MARGIN) * SPAN + cz + MARGIN];
  const mesh = new SandMesh((px, pz, y) => {
    const [cx, cz] = [px - x0, pz - z0];
    const near = (ax: number, az: number) => {
      const h = top(ax, az);
      return Math.abs(h - y) > 4 ? y : h;
    };
    return [
      (near(cx + 1, cz) + near(cx + 1, cz - 1) - near(cx - 2, cz) - near(cx - 2, cz - 1)) / 6,
      (near(cx, cz + 1) + near(cx - 1, cz + 1) - near(cx, cz - 2) - near(cx - 1, cz - 2)) / 6,
    ];
  });
  const tone = (cx: number, cz: number) => toneAt(x0 + cx, Math.ceil(top(cx, cz)) - 1, z0 + cz);

  for (let cx = 0; cx < BORDER; cx++) {
    for (let cz = 0; cz < BORDER; ) {
      const y = top(cx, cz);
      let end = cz + 1;
      while (end < BORDER && end - cz < LONGEST && top(cx, end) === y) end++;
      const [x, z] = [x0 + cx, z0 + cz];
      const far = z0 + end;
      const t = tone(cx, cz);
      mesh.quad([[x, y, z], [x, y, far], [x + 1, y, far], [x + 1, y, z]], [0, 1, 0], [t, t, t, t]);
      cz = end;
    }
  }
  const steps = (line: number, spot: (line: number, k: number) => [cx: number, cz: number], place: (line: number, k: number) => [x: number, z: number], normal: Corner) => {
    const rim = line === 0 || line === BORDER;
    for (let k = 0; k < BORDER; ) {
      const a = top(...spot(line - 1, k));
      const b = top(...spot(line, k));
      let end = k + 1;
      while (end < BORDER && end - k < LONGEST && top(...spot(line - 1, end)) === a && top(...spot(line, end)) === b) end++;
      const [p, q] = [place(line, k), place(line, end)];
      const back: Corner = [-normal[0], 0, -normal[2]];
      const turned = normal[0] !== 0;
      const drop = rim ? SKIRT : 0;
      if (a > b || line === BORDER) mesh.wall(turned ? q : p, turned ? p : q, Math.min(a, b) - drop, a, normal, tone(...spot(line - 1, k)));
      if (b > a || line === 0) mesh.wall(turned ? p : q, turned ? q : p, Math.min(a, b) - drop, b, back, tone(...spot(line, k)));
      k = end;
    }
  };
  for (let line = 0; line <= BORDER; line++) {
    steps(line, (i, k) => [i, k], (i, k) => [x0 + i, z0 + k], [1, 0, 0]);
    steps(line, (i, k) => [k, i], (i, k) => [x0 + k, z0 + i], [0, 0, 1]);
  }
  return mesh.finish();
}
