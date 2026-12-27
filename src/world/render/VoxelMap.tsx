import { use, useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Material } from 'three';
import { MapVersions } from '../map';
import { afterShadow, beforeShadow } from './geometry';
import { SectorGeometry, sectorGeometries } from './sectors';
import { createBlockMaterials, createCutoutDepthMaterial, createCutoutMaterials, createSolidDepthMaterial } from './materials';
import { POSITION_UNITS } from './packing';
import { SURFACE_TABLE, useLayers } from './textures';
import { createWaterMaterial, WATER_OFFSET } from './water';
import { advanceFrontier, MESHED } from '../map/chunks';
import { loadWorld } from '../load';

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
      onBeforeShadow={beforeShadow}
      onAfterShadow={afterShadow}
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
      <WaterFlow />
    </group>
  );
}
