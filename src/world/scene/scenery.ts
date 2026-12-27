import { BufferAttribute, BufferGeometry, Sphere, type TypedArray, Vector3 } from 'three';
import { duneHeight } from '../map/dunes';
import { valueNoise } from '../map/noise';
import { SIZE_X } from '../map/voxels';
import { BORDER, BORDER_SECTORS, smoothSand } from './borderSand';
import { mountainGeometries } from './mountains';
import { type ShadeMap, shadeMap } from './shade';

const EDGE = SIZE_X / 2 + BORDER;
const OUTER = 1000;

export const rockBlock = (low: boolean) => (low ? 6 : 3);

export interface Scenery {
  shade: ShadeMap;
  sand: BufferGeometry;
  rocks: BufferGeometry[];
  smooth: BufferGeometry[];
}

function sandGeometry(side: number, nearStep: number, growth: number): BufferGeometry {
  const ringPoint = (radius: number, i: number): [number, number] => {
    const edge = Math.floor(i / side) % 4;
    const along = ((i % side) / side) * 2 - 1;
    if (edge === 0) return [radius, along * radius];
    if (edge === 1) return [-along * radius, radius];
    if (edge === 2) return [-radius, -along * radius];
    return [along * radius, -radius];
  };
  const radii = [EDGE - 3, EDGE];
  for (let r = EDGE; r < OUTER; radii.push(r)) r += nearStep + (r - EDGE) * growth;
  const around = side * 4;
  const positions: number[] = [];
  const tones: number[] = [];
  const indices: number[] = [];
  const height = (v: number) => positions[v * 3 + 1];
  radii.forEach((radius, r) => {
    for (let i = 0; i < around; i++) {
      const [x, z] = ringPoint(radius, i);
      positions.push(x, duneHeight(x, z) - (r === 0 ? 1.5 : 0), z);
      const tone = 0.8 + 0.2 * valueNoise(x, z, 26);
      tones.push(tone, tone, tone);
    }
    if (r === 0) return;
    for (let i = 0; i < around; i++) {
      const c = r * around + i;
      const d = r * around + ((i + 1) % around);
      const a = c - around;
      const b = d - around;
      if (Math.abs(height(a) - height(d)) < Math.abs(height(b) - height(c))) indices.push(a, b, d, a, d, c);
      else indices.push(a, b, c, b, d, c);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(tones), 3));
  geometry.setAttribute('grain', new BufferAttribute(Float32Array.from({ length: (positions.length / 3) * 2 }, (_, n) => (n & 1 ? -positions[(n >> 1) * 3 + 2] : positions[(n >> 1) * 3])), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export const buildScenery = (low: boolean): Scenery => ({
  shade: shadeMap(low ? 10 : 5),
  sand: low ? sandGeometry(80, 8, 0.045) : sandGeometry(144, 4, 0.028),
  rocks: mountainGeometries(rockBlock(low)),
  smooth: BORDER_SECTORS.map(smoothSand),
});

export interface PackedGeometry {
  attributes: { name: string; array: TypedArray; size: number; normalized: boolean }[];
  index: TypedArray;
  center: [number, number, number];
  radius: number;
}

export function packGeometry(geometry: BufferGeometry): PackedGeometry {
  const { center, radius } = geometry.boundingSphere!;
  const attributes = Object.entries(geometry.attributes as Record<string, BufferAttribute>);
  return {
    attributes: attributes.map(([name, { array, itemSize, normalized }]) => ({ name, array, size: itemSize, normalized })),
    index: geometry.index!.array,
    center: [center.x, center.y, center.z],
    radius,
  };
}

export const buffersOf = ({ attributes, index }: PackedGeometry): Transferable[] => [...attributes.map(({ array }) => array.buffer as ArrayBuffer), index.buffer as ArrayBuffer];

export function unpackGeometry({ attributes, index, center, radius }: PackedGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const { name, array, size, normalized } of attributes) geometry.setAttribute(name, new BufferAttribute(array, size, normalized));
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.boundingSphere = new Sphere(new Vector3(...center), radius);
  return geometry;
}
