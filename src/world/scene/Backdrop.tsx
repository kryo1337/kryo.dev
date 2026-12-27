import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, MeshStandardMaterial } from 'three';
import { farHeight, SIZE_X } from '../map';
import { withFog } from '../render/shading';
import { LOW_END } from '../quality';

const INNER = SIZE_X / 2 - 2;
const OUTER = 1000;
const SIDE = LOW_END ? 72 : 112;
const GROWTH = LOW_END ? 1.095 : 1.062;
const SAND = new Color('#d08c4c');
const ROCK = new Color('#7b4024');
const STEP = 1.5;

function ringPoint(radius: number, i: number): [number, number] {
  const side = Math.floor(i / SIDE) % 4;
  const along = ((i % SIDE) / SIDE) * 2 - 1;
  if (side === 0) return [radius, along * radius];
  if (side === 1) return [-along * radius, radius];
  if (side === 2) return [-radius, -along * radius];
  return [along * radius, -radius];
}

function backdropGeometry(): BufferGeometry {
  const radii = [INNER];
  while (radii[radii.length - 1] < OUTER) radii.push(radii[radii.length - 1] * GROWTH);
  const around = SIDE * 4;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new Color();
  radii.forEach((radius, r) => {
    for (let i = 0; i < around; i++) {
      const [x, z] = ringPoint(radius, i);
      const { height, rock } = farHeight(x, z);
      const step = STEP + radius * 0.004;
      const gx = (farHeight(x + step, z).height - farHeight(x - step, z).height) / (2 * step);
      const gz = (farHeight(x, z + step).height - farHeight(x, z - step).height) / (2 * step);
      const length = Math.hypot(gx, 1, gz);
      positions.push(x, height + (r === 0 ? 0.05 : 0), z);
      normals.push(-gx / length, 1 / length, -gz / length);
      colors.push(...color.copy(SAND).lerp(ROCK, rock).toArray());
      if (r === 0) continue;
      const a = r * around + i;
      const b = r * around + ((i + 1) % around);
      indices.push(a - around, b - around, b, a - around, b, a);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setIndex(indices);
  return geometry;
}

function backdropMaterial(): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) => withFog(shader);
  material.customProgramCacheKey = () => 'voxel-backdrop';
  return material;
}

export default function Backdrop() {
  const geometry = useMemo(() => backdropGeometry(), []);
  const material = useMemo(() => backdropMaterial(), []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
