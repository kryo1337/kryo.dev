'use client';

import { use, useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Material } from 'three';
import { MapVersions, SEA_LEVEL } from './map';
import { SectorGeometry, sectorGeometries } from './render/sectors';
import { createBlockMaterials, createCutoutDepthMaterial, createCutoutMaterials, createSolidDepthMaterial } from './render/materials';
import { POSITION_UNITS, UV_UNITS } from './render/packing';
import { SURFACE_TABLE, useLayers } from './render/textures';
import { createWaterMaterial, SEA_EDGE, WATER_OFFSET } from './render/water';
import { WATER_TOP } from './render/mesher';
import { advanceFrontier, MESHED } from './ui/chunks';
import { loadWorld } from './load';

const SEA_OUTER = 1100;

function seaGeometry(): BufferGeometry {
  const o = SEA_OUTER;
  const e = SEA_EDGE;
  const rects = [
    [-o, -o, o, -e],
    [-o, e, o, o],
    [-o, -e, -e, e],
    [e, -e, o, e],
  ];
  const y = SEA_LEVEL + WATER_TOP;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  rects.forEach(([x0, z0, x1, z1], i) => {
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]]) {
      positions.push(x, y, z);
      uvs.push(x * UV_UNITS, (1 - z) * UV_UNITS);
    }
    indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(positions.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  return geometry;
}

function Sea({ material }: { material: Material }) {
  const geometry = useMemo(() => seaGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} receiveShadow />;
}

function WaterFlow() {
  useFrame((_, delta) => {
    const offset = WATER_OFFSET.value;
    offset.set((offset.x + delta * 0.035) % 1, (offset.y + delta * 0.02) % 1);
  });
  return null;
}

function SectorMesh({
  index,
  edits,
  part,
  material,
  depthMaterial,
}: {
  index: number;
  edits: number;
  part: keyof SectorGeometry;
  material: Material | Material[];
  depthMaterial?: Material;
}) {
  const geometry = sectorGeometries(edits)[index][part]!;
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      scale={1 / POSITION_UNITS}
      material={material}
      customDepthMaterial={depthMaterial}
      castShadow={part !== 'water'}
      receiveShadow
    />
  );
}

export default function VoxelMap({ versions }: { versions: MapVersions }) {
  const world = loadWorld();
  const layers = useLayers();
  use(world);
  useLayoutEffect(() => advanceFrontier(1, MESHED), []);

  useEffect(
    () => () => {
      layers.dispose();
      SURFACE_TABLE.dispose();
    },
    [layers]
  );

  const materials = useMemo(
    () => ({
      blocks: createBlockMaterials(layers),
      cutout: createCutoutMaterials(layers),
      solidDepth: createSolidDepthMaterial(),
      cutoutDepth: createCutoutDepthMaterial(),
      water: createWaterMaterial(layers),
    }),
    [layers]
  );

  useEffect(() => () => Object.values(materials).flat().forEach((material) => material.dispose()), [materials]);

  const sectors = useMemo(() => sectorGeometries(versions.edits), [versions.edits]);

  return (
    <group>
      {sectors.map(
        (sector, i) =>
          sector.blocks && <SectorMesh key={i} index={i} edits={versions.edits} part="blocks" material={materials.blocks} depthMaterial={materials.solidDepth} />
      )}
      {sectors.map(
        (sector, i) =>
          sector.cutout && <SectorMesh key={i} index={i} edits={versions.edits} part="cutout" material={materials.cutout} depthMaterial={materials.cutoutDepth} />
      )}
      {sectors.map((sector, i) => sector.water && <SectorMesh key={i} index={i} edits={versions.edits} part="water" material={materials.water} />)}
      <Sea material={materials.water} />
      <WaterFlow />
    </group>
  );
}
