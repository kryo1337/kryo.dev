'use client';

import { use, useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  DataArrayTexture,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { blockAt, decorSupportY, DecorSpot, hash2, visibleDecor } from './map';
import { loadWorld } from './load';
import { withFog, withPlantSway, withSurface, withUpNormal } from './render/shading';
import { PLANT_SURFACES } from './render/surfaces';
import { useLayers } from './render/textures';

type DecorKind = keyof typeof PLANT_SURFACES;

const SIZES: Record<DecorKind, number> = { tufts: 0.9, mushrooms: 0.55, rocks: 0.7, flowers: 0.7 };

export function createPlantMaterial(map: DataArrayTexture) {
  const material = new MeshStandardMaterial({
    map,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 1,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withUpNormal(shader);
    withSurface(shader);
    withPlantSway(shader);
  };
  material.customProgramCacheKey = () => 'voxel-plant';
  return material;
}

const R = Math.SQRT1_2 / 2;

function plantGeometry(surfaces: Float32Array): BufferGeometry {
  const geometry = new BufferGeometry();
  const positions = [R, -R].flatMap((z) => [-R, 1, z, R, 1, -z, -R, 0, z, R, 0, -z]);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: 8 }, () => [0, 1, 0]).flat(), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0], 2));
  geometry.setAttribute('surface', new InstancedBufferAttribute(surfaces, 1));
  geometry.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
  return geometry;
}

function nudge(spot: DecorSpot, amount: number, axis: 'x' | 'z'): number {
  const x = spot.x + (axis === 'x' ? Math.sign(amount) : 0);
  const z = spot.z + (axis === 'z' ? Math.sign(amount) : 0);
  const support = decorSupportY(spot);
  return blockAt(x, support, z) !== undefined && blockAt(x, support + 1, z) === undefined ? amount : 0;
}

function plantMesh(version: number, material: MeshStandardMaterial): InstancedMesh {
  const decor = visibleDecor(version);
  const plants = (Object.keys(SIZES) as DecorKind[]).flatMap((kind) => {
    const variants = PLANT_SURFACES[kind];
    return decor[kind].map((spot) => ({ spot, size: SIZES[kind], surface: variants[spot.v % variants.length] }));
  });
  const mesh = new InstancedMesh(plantGeometry(Float32Array.from(plants, (plant) => plant.surface)), material, plants.length);
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const position = new Vector3();
  const scale = new Vector3();
  plants.forEach(({ spot, size }, i) => {
    const jx = nudge(spot, (hash2(spot.x * 17, spot.z * 23) - 0.5) * 0.5, 'x');
    const jz = nudge(spot, (hash2(spot.x * 29, spot.z * 31) - 0.5) * 0.5, 'z');
    position.set(spot.x + 0.5 + jx, spot.y ?? 1, spot.z + 0.5 + jz);
    quaternion.setFromAxisAngle(up, hash2(spot.x, spot.z) * 0.8);
    scale.setScalar(size * (0.7 + hash2(spot.x * 37, spot.z * 41) * 0.5));
    matrix.compose(position, quaternion, scale);
    mesh.setMatrixAt(i, matrix);
  });
  mesh.receiveShadow = true;
  return mesh;
}

export default function Decorations({ version }: { version: number }) {
  const layers = useLayers();
  use(loadWorld());

  const material = useMemo(() => createPlantMaterial(layers), [layers]);
  useEffect(() => () => material.dispose(), [material]);

  const mesh = useMemo(() => plantMesh(version, material), [version, material]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.dispose();
    },
    [mesh]
  );

  return <primitive object={mesh} />;
}
