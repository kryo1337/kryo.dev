'use client';

import { use, useEffect, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import {
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  NearestFilter,
  NearestMipmapLinearFilter,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Texture,
  Vector3,
} from 'three';
import { blockAt, decorSupportY, DecorSpot, hash2, visibleDecor } from './map';
import { loadWorld } from './load';
import { gradeKey, gradeTint, withFog, withGrade, withPlantSway, withUpNormal } from './render/shading';

const TUFT_TEXTURES = ['/textures/grass1.png', '/textures/grass2.png', '/textures/grass4.png'];
const MUSHROOM_TEXTURES = ['/textures/mushroom_red.png', '/textures/mushroom_brown.png'];
const ROCK_TEXTURE = '/textures/rock_moss.png';
const FLOWER_TEXTURES = [
  'poppy',
  'dandelion',
  'blue_orchid',
  'allium',
  'cornflower',
  'daisy',
  'tulip_red',
  'tulip_orange',
  'tulip_pink',
  'tulip_white',
  'azure_bluet',
  'lily',
].map((n) => `/textures/flower_${n}.png`);

type DecorGroups = ReturnType<typeof visibleDecor>;
type DecorKind = keyof DecorGroups;

const VARIANTS: Record<DecorKind, number> = {
  tufts: TUFT_TEXTURES.length,
  mushrooms: MUSHROOM_TEXTURES.length,
  rocks: 1,
  flowers: FLOWER_TEXTURES.length,
};

let layerCache: { decor: DecorGroups; layers: Record<DecorKind, DecorSpot[][]> } | null = null;

function decorLayer(version: number, kind: DecorKind, variant: number): DecorSpot[] {
  const decor = visibleDecor(version);
  if (layerCache?.decor !== decor) {
    const layers = {} as Record<DecorKind, DecorSpot[][]>;
    for (const name of Object.keys(VARIANTS) as DecorKind[]) {
      const groups: DecorSpot[][] = Array.from({ length: VARIANTS[name] }, () => []);
      for (const spot of decor[name]) groups[spot.v % VARIANTS[name]].push(spot);
      const prev = layerCache?.layers[name];
      layers[name] = groups.map((spots, i) =>
        prev && prev[i].length === spots.length && prev[i].every((spot, j) => spot === spots[j]) ? prev[i] : spots
      );
    }
    layerCache = { decor, layers };
  }
  return layerCache.layers[kind][variant];
}

function createPlantMaterial(texture: Texture, grade: string, sway: number, saturation: number) {
  const tint = gradeTint(grade, grade === '#ffffff' ? 1 : 0.8);
  const material = new MeshStandardMaterial({
    map: texture,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness: 1,
    metalness: 0,
  });
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withUpNormal(shader);
    if (sway > 0) withPlantSway(shader, sway);
    withGrade(shader, saturation, tint);
  };
  material.customProgramCacheKey = () => `voxel-plant-${sway.toFixed(3)}-${gradeKey(saturation, tint)}`;
  return material;
}

function nudge(spot: DecorSpot, amount: number, axis: 'x' | 'z'): number {
  const x = spot.x + (axis === 'x' ? Math.sign(amount) : 0);
  const z = spot.z + (axis === 'z' ? Math.sign(amount) : 0);
  const support = decorSupportY(spot);
  return blockAt(x, support, z) !== undefined && blockAt(x, support + 1, z) === undefined ? amount : 0;
}

function SpriteLayer({
  version,
  kind,
  variant = 0,
  texture,
  size,
  grade = '#ffffff',
  sway = 0,
  saturation = 1,
}: {
  version: number;
  kind: DecorKind;
  variant?: number;
  texture: Texture;
  size: number;
  grade?: string;
  sway?: number;
  saturation?: number;
}) {
  const spots = decorLayer(version, kind, variant);
  const geometry = useMemo(() => {
    const geometry = new PlaneGeometry(size, size);
    geometry.translate(0, size / 2, 0);
    const normals = geometry.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
    return geometry;
  }, [size]);
  const material = useMemo(() => createPlantMaterial(texture, grade, sway, saturation), [texture, grade, sway, saturation]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const meshes = useMemo(() => {
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const position = new Vector3();
    const scale = new Vector3();
    return [Math.PI / 4, -Math.PI / 4].map((baseAngle) => {
      const mesh = new InstancedMesh(geometry, material, spots.length);
      spots.forEach((spot, i) => {
        const jx = nudge(spot, (hash2(spot.x * 17, spot.z * 23) - 0.5) * 0.5, 'x');
        const jz = nudge(spot, (hash2(spot.x * 29, spot.z * 31) - 0.5) * 0.5, 'z');
        const s = 0.7 + hash2(spot.x * 37, spot.z * 41) * 0.5;
        position.set(spot.x + 0.5 + jx, spot.y ?? 1, spot.z + 0.5 + jz);
        quaternion.setFromAxisAngle(up, baseAngle + hash2(spot.x, spot.z) * 0.8);
        scale.set(s, s, s);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.receiveShadow = true;
      return mesh;
    });
  }, [spots, geometry, material]);

  useEffect(() => () => meshes.forEach((mesh) => mesh.dispose()), [meshes]);

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
}

export default function Decorations({ version }: { version: number }) {
  const loaded = useTexture([...TUFT_TEXTURES, ...MUSHROOM_TEXTURES, ROCK_TEXTURE, ...FLOWER_TEXTURES]);

  const textures = useMemo(
    () =>
      loaded.map((source) => {
        const tex = source.clone();
        tex.magFilter = NearestFilter;
        tex.minFilter = NearestMipmapLinearFilter;
        tex.anisotropy = 4;
        tex.colorSpace = SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        return tex;
      }),
    [loaded]
  );

  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);

  use(loadWorld());

  return (
    <group>
      {TUFT_TEXTURES.map((_, i) => (
        <SpriteLayer
          key={`tuft${i}`}
          version={version}
          kind="tufts"
          variant={i}
          texture={textures[i]}
          size={0.9}
          grade="#f2e7a2"
          sway={0.16}
          saturation={0.5}
        />
      ))}
      {MUSHROOM_TEXTURES.map((_, i) => (
        <SpriteLayer key={`shroom${i}`} version={version} kind="mushrooms" variant={i} texture={textures[3 + i]} size={0.55} sway={0.03} />
      ))}
      <SpriteLayer version={version} kind="rocks" texture={textures[5]} size={0.7} />
      {FLOWER_TEXTURES.map((_, i) => (
        <SpriteLayer key={`flower${i}`} version={version} kind="flowers" variant={i} texture={textures[6 + i]} size={0.7} sway={0.13} saturation={0.85} />
      ))}
    </group>
  );
}
