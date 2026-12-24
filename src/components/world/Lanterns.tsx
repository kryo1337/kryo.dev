'use client';

import { use, useEffect, useMemo } from 'react';
import { BoxGeometry, DataArrayTexture, Float32BufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { loadWorld } from './load';
import { layerPositions } from './map';
import { withFog, withSurface } from './render/shading';
import { LANTERN_SURFACE } from './render/surfaces';
import { useLayers } from './render/textures';

interface Part {
  size: [number, number, number];
  offset: [number, number, number];
  material: 'core' | 'frame' | 'cap';
}

const PARTS: Part[] = [
  { size: [0.42, 0.5, 0.42], offset: [0, 0.3, 0], material: 'core' },
  { size: [0.56, 0.1, 0.56], offset: [0, 0.05, 0], material: 'frame' },
  { size: [0.56, 0.1, 0.56], offset: [0, 0.55, 0], material: 'frame' },
  { size: [0.1, 0.6, 0.1], offset: [0.23, 0.3, 0.23], material: 'frame' },
  { size: [0.1, 0.6, 0.1], offset: [-0.23, 0.3, 0.23], material: 'frame' },
  { size: [0.1, 0.6, 0.1], offset: [0.23, 0.3, -0.23], material: 'frame' },
  { size: [0.1, 0.6, 0.1], offset: [-0.23, 0.3, -0.23], material: 'frame' },
  { size: [0.5, 0.12, 0.5], offset: [0, 0.66, 0], material: 'cap' },
  { size: [0.32, 0.12, 0.32], offset: [0, 0.78, 0], material: 'cap' },
  { size: [0.06, 0.16, 0.06], offset: [0.09, 0.9, 0], material: 'cap' },
  { size: [0.06, 0.16, 0.06], offset: [-0.09, 0.9, 0], material: 'cap' },
  { size: [0.24, 0.06, 0.06], offset: [0, 1.0, 0], material: 'cap' },
];

export function createLanternMaterials(layers: DataArrayTexture) {
  const materials = {
    core: new MeshStandardMaterial({ map: layers }),
    frame: new MeshStandardMaterial({ color: '#8a8578', roughness: 0.85 }),
    cap: new MeshStandardMaterial({ color: '#343a4e', roughness: 0.9 }),
  };
  for (const material of Object.values(materials)) {
    material.onBeforeCompile = (shader) => withFog(shader);
    material.customProgramCacheKey = () => 'voxel-fog';
  }
  materials.core.onBeforeCompile = (shader) => {
    withFog(shader);
    withSurface(shader);
  };
  materials.core.customProgramCacheKey = () => 'voxel-lantern';
  return materials;
}

export default function Lanterns({ version }: { version: number }) {
  const layers = useLayers();
  use(loadWorld());
  const spots = layerPositions('lantern', version);

  const materials = useMemo(() => createLanternMaterials(layers), [layers]);

  useEffect(() => () => Object.values(materials).forEach((material) => material.dispose()), [materials]);

  const geometries = useMemo(
    () =>
      PARTS.map((part) => {
        const geometry = new BoxGeometry(...part.size);
        geometry.translate(...part.offset);
        geometry.setAttribute('surface', new Float32BufferAttribute(new Array(24).fill(LANTERN_SURFACE), 1));
        return geometry;
      }),
    []
  );

  useEffect(() => () => geometries.forEach((geometry) => geometry.dispose()), [geometries]);

  const meshes = useMemo(() => {
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const position = new Vector3();
    const scale = new Vector3();

    return PARTS.map((part, p) => {
      const mesh = new InstancedMesh(geometries[p], materials[part.material], spots.length);
      spots.forEach(([x, y, z], i) => {
        position.set(x + 0.5, y, z + 0.5);
        scale.setScalar(0.9);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = part.material !== 'core';
      return mesh;
    });
  }, [materials, geometries, spots]);

  useEffect(() => () => meshes.forEach((mesh) => mesh.dispose()), [meshes]);

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
}
