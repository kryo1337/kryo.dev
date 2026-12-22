'use client';

import { use, useEffect, useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import {
  BufferAttribute,
  BufferGeometry,
  Material,
  NearestFilter,
  NearestMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { BLOCK_DEFS, MapVersions } from './map';
import { sectorGeometries } from './render/sectors';
import { createBlockMaterials } from './render/materials';
import { createWaterMaterial, SEA_EDGE } from './render/water';
import { WATER_TOP } from './render/mesher';
import { SEA_LEVEL } from './worldgen-terrain';
import { advanceFrontier, MESHED } from './ui/chunks';
import { loadWorld } from './load';

const TEXTURE_PATHS = Array.from(
  new Set(Object.values(BLOCK_DEFS).flatMap((def) => [def.top, def.side, def.bottom]))
);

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
      uvs.push(x, 1 - z);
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

function WaterFlow({ advance }: { advance: (delta: number) => void }) {
  useFrame((_, delta) => advance(delta));
  return null;
}

function SectorMesh({ index, edits, material, blocks }: { index: number; edits: number; material: Material | Material[]; blocks: boolean }) {
  const sector = sectorGeometries(edits)[index];
  const geometry = (blocks ? sector.blocks : sector.water)!;
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} castShadow={blocks} receiveShadow />;
}

export default function VoxelMap({ versions }: { versions: MapVersions }) {
  const world = loadWorld();
  const loaded = useTexture(TEXTURE_PATHS);
  use(world);
  useLayoutEffect(() => advanceFrontier(1, MESHED), []);

  const { textures, advanceWater } = useMemo(() => {
    const map: Record<string, Texture> = {};
    TEXTURE_PATHS.forEach((path, i) => {
      const tex = loaded[i].clone();
      tex.magFilter = NearestFilter;
      tex.minFilter = NearestMipmapLinearFilter;
      tex.anisotropy = 4;
      tex.colorSpace = SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      if (path === '/textures/water.png' || path === '/textures/lava.png') {
        tex.wrapS = RepeatWrapping;
        tex.wrapT = RepeatWrapping;
      }
      map[path] = tex;
    });
    const water = map['/textures/water.png'];
    return {
      textures: map,
      advanceWater: (delta: number) => {
        water.offset.x = (water.offset.x + delta * 0.035) % 1;
        water.offset.y = (water.offset.y + delta * 0.02) % 1;
      },
    };
  }, [loaded]);

  useEffect(() => () => Object.values(textures).forEach((texture) => texture.dispose()), [textures]);

  const materials = useMemo(
    () => ({ blocks: createBlockMaterials(textures), water: createWaterMaterial(textures['/textures/water.png']) }),
    [textures]
  );

  useEffect(
    () => () => {
      materials.blocks.forEach((material) => material.dispose());
      materials.water.dispose();
    },
    [materials]
  );

  const sectors = useMemo(() => sectorGeometries(versions.edits), [versions.edits]);

  return (
    <group>
      {sectors.map((sector, i) => sector.blocks && <SectorMesh key={i} index={i} edits={versions.edits} material={materials.blocks} blocks />)}
      {sectors.map((sector, i) => sector.water && <SectorMesh key={i} index={i} edits={versions.edits} material={materials.water} blocks={false} />)}
      <Sea material={materials.water} />
      <WaterFlow advance={advanceWater} />
    </group>
  );
}
