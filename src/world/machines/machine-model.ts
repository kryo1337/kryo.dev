import { BufferAttribute, BufferGeometry, Color } from 'three';
import { surfaceOf } from '../render/surfaces';

const UNIT = 16;
const AO_REACH = 7;
const LIGHT_REACH = 15;

type Vec = [number, number, number];
type Part = [number, number, number, number, number, number, string];

const t = (name: string) => `/textures/${name}.png`;
const DARK = t('dark_stone');
const SMOOTH = t('smooth_stone');
const WHITE = t('plaster_white');
const CLAY = t('red_clay');
const TILE = t('red_clay_tile');
const PILLAR = t('pillar_side');
const CHISELED = t('chiseled_brick');
const PLANKS = t('planks_dark');
const BARS = t('iron_bars');
const GLOW = t('glowstone');

const MACHINE_TEXTURES = [DARK, SMOOTH, WHITE, CLAY, TILE, PILLAR, CHISELED, PLANKS, BARS, GLOW];

const FITTED = new Set([TILE, CHISELED]);

const CENTRE: Part[] = [
  [-15, 0, -8.8, 15, 3, 9, DARK],
  [-14, 3, -8, 14, 4.5, 8.4, SMOOTH],
  [-12, 4.5, -7, 12, 33, 2, CLAY],
  [-11, 4.5, 2, 11, 5.5, 5, WHITE],
  [-4, 5.5, 2, 4, 12.5, 2.8, TILE],
  [-11, 11.5, 2, 11, 12.5, 4.5, WHITE],
  [-11, 12.5, 2, 11, 14, 7, WHITE],
  [-11.6, 14, 2, 11.6, 15.4, 9.6, WHITE],
  [-10, 15.4, 2.6, 10, 15.9, 8.8, DARK],
  [-11.5, 15.9, 2, 11.5, 32, 2.6, DARK],
  [-11.5, 30.6, 2, 11.5, 32, 5.6, WHITE],
  [-11.5, 32, 2, 11.5, 33, 7.4, WHITE],
  [-15, 33, -8.4, 15, 34.4, 8.8, WHITE],
  [-13.5, 34.4, -7.4, 13.5, 38.6, 6.8, DARK],
  [-15.2, 39.6, -8.8, 15.2, 41, 9.6, WHITE],
  [-10, 41, -7, 10, 42.6, 7.6, CLAY],
  [-6, 42.6, -7, 6, 44.2, 7.6, CLAY],
  [-3.4, 44.2, -8, 3.4, 45.4, 8.6, WHITE],
  [-1.6, 45.4, -1.6, 1.6, 46.2, 1.6, DARK],
  [-1.2, 46.2, -1.2, 1.2, 48.4, 1.2, GLOW],
  [-1.6, 48.4, -1.6, 1.6, 49.2, 1.6, DARK],
  [-8, 8, -7.6, 8, 9.4, -7, WHITE],
  [-8, 21, -7.6, 8, 22.4, -7, WHITE],
  [-7, 9.4, -7.2, 7, 21, -7, BARS],
  [-4, 24, -7.8, 4, 32, -7, TILE],
];

const PAIRED: Part[] = [
  [11, 4.5, -8.4, 14, 33, -5.4, SMOOTH],
  [11, 4.5, 2, 14, 33, 4.4, SMOOTH],
  [12, 4.5, -5.4, 13, 7, 2, WHITE],
  [12, 30.5, -5.4, 13.4, 33, 2, WHITE],
  [12, 14.5, -5.4, 12.7, 21.9, 2, TILE],
  [12, 21.9, -5.4, 13, 23.1, 2, WHITE],
  [12, 13.3, -5.4, 13, 14.5, 2, WHITE],
  [11, 4.5, 4.4, 15, 6.4, 9, WHITE],
  [11.5, 6.4, 5, 14.5, 30.6, 8.4, PILLAR],
  [11, 30.6, 4.4, 15, 33, 9, WHITE],
  [4.6, 5.5, 2, 10.6, 11.5, 2.4, PLANKS],
  [12.6, 34.4, 4.6, 15, 39.6, 8, CHISELED],
  [12.6, 34.4, -8, 15, 39.6, -4.6, CHISELED],
  [10, 41, -8, 13.6, 42.6, 8.6, WHITE],
  [6, 42.6, -8, 10.4, 44.2, 8.6, WHITE],
  [12, 22.6, 8.4, 14, 23.2, 10.2, DARK],
  [12.2, 23.2, 8.6, 13.8, 25.8, 10, GLOW],
  [12, 25.8, 8.4, 14, 26.4, 10.2, DARK],
];

for (let x = 0.7; x < 12; x += 2.8) {
  PAIRED.push([x, 38.6, 6.8, x + 1.4, 39.6, 8.4, WHITE], [x, 38.6, -8, x + 1.4, 39.6, -7.4, WHITE]);
}

const LIGHTS: Vec[] = [
  [-13, 24.5, 11.5],
  [13, 24.5, 11.5],
  [0, 47, 0],
  [0, 36.5, 11],
];

const PARTS: Part[] = [...CENTRE, ...PAIRED, ...PAIRED.map(([x0, y0, z0, x1, y1, z1, tex]): Part => [-x1, y0, z0, -x0, y1, z1, tex])];

const FACES: { axis: number; sign: number; corners: Vec[] }[] = [
  { axis: 0, sign: 1, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { axis: 0, sign: -1, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { axis: 1, sign: 1, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { axis: 2, sign: 1, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { axis: 2, sign: -1, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  { axis: 1, sign: -1, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
];

function hits(from: Vec, dir: Vec): boolean {
  if (dir[1] < 0 && from[1] + dir[1] * AO_REACH < 0) return true;
  return PARTS.some((b) => {
    let near = 0;
    let far = AO_REACH;
    for (let k = 0; k < 3; k++) {
      const lo = b[k] as number;
      const hi = b[k + 3] as number;
      if (Math.abs(dir[k]) < 1e-6) {
        if (from[k] <= lo || from[k] >= hi) return false;
        continue;
      }
      const a = (lo - from[k]) / dir[k];
      const c = (hi - from[k]) / dir[k];
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    return near < far;
  });
}

function openness(at: Vec, axis: number, sign: number): number {
  let open = 0;
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const dir: Vec = [0, 0, 0];
    dir[axis] = sign * 0.6;
    dir[(axis + 1) % 3] = Math.cos(a) * 0.8;
    dir[(axis + 2) % 3] = Math.sin(a) * 0.8;
    if (!hits(at, dir)) open++;
  }
  return 0.3 + 0.7 * (open / 8);
}

function lightAt(at: Vec, axis: number, sign: number): number {
  let best = 0;
  for (const l of LIGHTS) {
    if ((l[axis] - at[axis]) * sign <= 0) continue;
    best = Math.max(best, 1 - Math.hypot(l[0] - at[0], l[1] - at[1], l[2] - at[2]) / LIGHT_REACH);
  }
  return best;
}

function writer() {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const lights: number[] = [];
  const index: number[] = [];
  return {
    index,
    quad(corners: Vec[], normal: Vec, uv: [number, number][], shade: Vec[], glow: number[]) {
      const base = positions.length / 3;
      corners.forEach((c, i) => {
        positions.push(c[0] / UNIT, c[1] / UNIT, c[2] / UNIT);
        normals.push(...normal);
        uvs.push(...uv[i]);
        colors.push(...shade[i]);
        lights.push(glow[i]);
      });
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    },
    build() {
      const geometry = new BufferGeometry();
      const attribute = (name: string, data: number[], size: number) => geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
      attribute('position', positions, 3);
      attribute('normal', normals, 3);
      attribute('uv', uvs, 2);
      attribute('color', colors, 3);
      attribute('blockLight', lights, 1);
      geometry.setIndex(index);
      return geometry;
    },
  };
}

const cornerOf = (b: readonly (number | string)[], c: Vec): Vec => [0, 1, 2].map((k) => b[k + 3 * c[k]] as number) as Vec;

export function cabinetGeometry(): BufferGeometry {
  const out = writer();
  const surfaces: number[] = [];
  for (const tex of MACHINE_TEXTURES) {
    const surface = surfaceOf(tex);
    for (const b of PARTS) {
      if (b[6] !== tex) continue;
      for (const { axis, sign, corners } of FACES) {
        const u = axis === 0 ? 2 : 0;
        const v = axis === 1 ? 2 : 1;
        const points = corners.map((c) => cornerOf(b, c));
        const normal: Vec = [0, 0, 0];
        normal[axis] = sign;
        const low = (k: number) => b[k] as number;
        const span = (k: number) => (b[k + 3] as number) - low(k);
        const scale = (k: number) => (FITTED.has(tex) && axis !== 1 ? 1 / span(k) : 1 / UNIT);
        const probes = points.map((p) => p.map((value, k) => (k === axis ? value + sign * 0.2 : value + Math.sign(low(k) + span(k) / 2 - value) * 0.4)) as Vec);
        out.quad(
          points,
          normal,
          points.map((p) => [(p[u] - low(u)) * scale(u), (p[v] - low(v)) * scale(v)]),
          probes.map((p) => [openness(p, axis, sign), 1, 1]),
          probes.map((p) => lightAt(p, axis, sign))
        );
        surfaces.push(surface, surface, surface, surface);
      }
    }
  }
  const geometry = out.build();
  geometry.setAttribute('surface', new BufferAttribute(new Float32Array(surfaces), 1));
  return geometry;
}

const CONTROLS: [number, number, number, number, number, number, string][] = [
  [-6.6, 15.9, 5.4, -4.4, 16.3, 7.6, '#23232c'],
  [-5.8, 16.3, 6.2, -5.2, 17.2, 6.8, '#8b8f9c'],
  [-6.3, 17.2, 5.7, -4.7, 18.6, 7.3, '#f01a40'],
  [1.2, 15.9, 6, 2.8, 16.6, 7.6, '#e04444'],
  [3.8, 15.9, 5, 5.4, 16.6, 6.6, '#f0b02c'],
  [6.4, 15.9, 6, 8, 16.6, 7.6, '#44c060'],
  [3.8, 15.9, 7.2, 5.4, 16.4, 8.4, '#4488e0'],
  [-9.4, 7, 2.4, -5.8, 10.4, 3, '#23232c'],
  [-8, 8, 3, -7.2, 9.6, 3.2, '#ffb84a'],
  [5.8, 7, 2.4, 9.4, 10.4, 3, '#23232c'],
  [7.2, 8, 3, 8, 9.6, 3.2, '#ffb84a'],
];

const FACE_SHADE = [0.8, 0.8, 1, 0.9, 0.7, 0.5];

export function controlsGeometry(): BufferGeometry {
  const out = writer();
  for (const b of CONTROLS) {
    const color = new Color(b[6]);
    FACES.forEach(({ axis, sign, corners }, i) => {
      const normal: Vec = [0, 0, 0];
      normal[axis] = sign;
      const shade = color.clone().multiplyScalar(FACE_SHADE[i]).toArray() as Vec;
      out.quad(corners.map((c) => cornerOf(b, c)), normal, corners.map(() => [0, 0]), corners.map(() => shade), corners.map(() => 0));
    });
  }
  return out.build();
}

export const SCREEN = { y: 23.3 / UNIT, z: 2.75 / UNIT, width: 21 / UNIT, height: 13.2 / UNIT };
export const MARQUEE = { y: 36.5 / UNIT, z: 6.95 / UNIT, width: 24 / UNIT, height: 3.5 / UNIT };
