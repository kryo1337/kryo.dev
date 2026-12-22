'use client';

import { useEffect, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
import {
  CanvasTexture,
  Color,
  InstancedMesh,
  Material,
  Matrix4,
  MeshBasicMaterial,
  NearestFilter,
  NearestMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';
import { Project } from '@/lib/data';
import { MachineSpot, MACHINE_FORWARD, WORLD } from './map';
import { cabinetGeometry, controlsGeometry, MACHINE_TEXTURES, MARQUEE, SCREEN } from './machine-model';
import { usePixelFont } from './pixelFont';
import { createBlockMaterial } from './render/materials';
import { marquee } from './ui/status';

const INVERSE_ACES = `
const mat3 INV_ACES_OUT = mat3(
  vec3(0.64304, 0.05927, 0.00596),
  vec3(0.31119, 0.93144, 0.06393),
  vec3(0.04578, 0.00929, 0.93012)
);
const mat3 INV_ACES_IN = mat3(
  vec3(1.76474, -0.14703, -0.03634),
  vec3(-0.67578, 1.16025, -0.16244),
  vec3(-0.08896, -0.01322, 1.19877)
);
vec3 inverseAces(vec3 c) {
  vec3 y = clamp(INV_ACES_OUT * c, 0.0, 0.873);
  vec3 a = y * 0.983729 - 1.0;
  vec3 b = y * 0.432951 - 0.0245786;
  vec3 k = y * 0.238081 + 0.000090537;
  vec3 x = (-b - sqrt(b * b - 4.0 * a * k)) / (2.0 * a);
  return max(INV_ACES_IN * x, 0.0) * 0.6;
}
`;

function displayMaterial<T extends Material>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${INVERSE_ACES}\nvoid main() {`)
      .replace('#include <opaque_fragment>', 'outgoingLight = inverseAces(outgoingLight);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'inverse-aces';
  return material;
}

const machinePosition = (m: MachineSpot): [number, number, number] => [
  m.x + 0.5 + Math.sin(m.rotationY) * MACHINE_FORWARD,
  1,
  m.z + 0.5 + Math.cos(m.rotationY) * MACHINE_FORWARD,
];

export function Cabinets() {
  const loaded = useTexture(MACHINE_TEXTURES);

  const meshes = useMemo(() => {
    const materials = MACHINE_TEXTURES.map((path, i) => {
      const map = loaded[i].clone();
      map.wrapS = RepeatWrapping;
      map.wrapT = RepeatWrapping;
      map.magFilter = NearestFilter;
      map.minFilter = NearestMipmapLinearFilter;
      map.anisotropy = 4;
      map.colorSpace = SRGBColorSpace;
      map.needsUpdate = true;
      return createBlockMaterial({ path, emissive: path.includes('glowstone'), alpha: path.includes('bars') ? 'cutout' : undefined }, map);
    });
    const controls = displayMaterial(new MeshBasicMaterial({ vertexColors: true }));
    const cabinets = new InstancedMesh(cabinetGeometry(), materials, WORLD.machines.length);
    const panels = new InstancedMesh(controlsGeometry(), controls, WORLD.machines.length);
    const matrix = new Matrix4();
    WORLD.machines.forEach((m, i) => {
      matrix.makeRotationY(m.rotationY).setPosition(...machinePosition(m));
      cabinets.setMatrixAt(i, matrix);
      panels.setMatrixAt(i, matrix);
    });
    cabinets.castShadow = true;
    cabinets.receiveShadow = true;
    return [cabinets, panels];
  }, [loaded]);

  useEffect(
    () => () => {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        for (const material of [mesh.material].flat() as MeshBasicMaterial[]) {
          material.map?.dispose();
          material.dispose();
        }
        mesh.dispose();
      }
    },
    [meshes]
  );

  return meshes.map((mesh, i) => <primitive key={i} object={mesh} />);
}

const WHITE = new Color('#ffffff');
const GLASS_MATERIAL = displayMaterial(new MeshBasicMaterial({ color: '#0d0d13' }));
const BEZEL_MATERIAL = displayMaterial(new MeshBasicMaterial({ color: '#3a3a46' }));
const BEZEL = 0.05;
const MARQUEE_PIXELS: [number, number] = [336, 49];
const MARQUEE_EDGE = 3;
const MARQUEE_DOT = 6;
const MARQUEE_FONT = 24;

function marqueeTexture(label: string, hex: string, highlighted: boolean, family: string): CanvasTexture {
  const [width, height] = MARQUEE_PIXELS;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const color = new Color(hex);
  if (highlighted) color.convertLinearToSRGB().lerp(WHITE, 0.22).convertSRGBToLinear();
  const edge = color.clone().multiplyScalar(0.4);
  ctx.fillStyle = `#${edge.getHexString()}`;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = `#${color.getHexString()}`;
  ctx.fillRect(MARQUEE_EDGE, MARQUEE_EDGE, width - 2 * MARQUEE_EDGE, height - 2 * MARQUEE_EDGE);
  ctx.font = `${MARQUEE_FONT}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#17131c';
  const middle = Math.floor(height / 2);
  ctx.fillText(label, width / 2, middle + 2);
  const first = Math.round(ctx.measureText(label).width / 2) + 14;
  const dots = [0, 1, 2].map((k) => first + k * 2 * MARQUEE_DOT);
  if (dots[2] + MARQUEE_DOT <= width / 2 - MARQUEE_EDGE) {
    for (const at of dots) for (const side of [-1, 1]) ctx.fillRect(width / 2 + side * at - MARQUEE_DOT / 2, middle - MARQUEE_DOT / 2, MARQUEE_DOT, MARQUEE_DOT);
  }
  const texture = new CanvasTexture(canvas);
  texture.magFilter = NearestFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export default function ArcadeMachine({ machine, project, highlighted }: { machine: MachineSpot; project: Project; highlighted: boolean }) {
  const image = useTexture(project.image);
  const family = usePixelFont();

  const { screen, size } = useMemo(() => {
    const map = image.clone();
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
    const source = map.image as { width?: number; height?: number } | undefined;
    const aspect = source?.width && source?.height ? source.width / source.height : 1.6;
    const width = Math.min(SCREEN.width, SCREEN.height * aspect);
    return { screen: displayMaterial(new MeshBasicMaterial({ map })), size: [width, width / aspect] as [number, number] };
  }, [image]);

  const signs = useMemo(() => {
    if (!family) return null;
    const { label, color } = marquee(project);
    return [false, true].map((lit) => displayMaterial(new MeshBasicMaterial({ map: marqueeTexture(label, color, lit, family) })));
  }, [project, family]);

  useEffect(
    () => () => {
      screen.map?.dispose();
      screen.dispose();
    },
    [screen]
  );

  useEffect(
    () => () =>
      signs?.forEach((sign) => {
        sign.map?.dispose();
        sign.dispose();
      }),
    [signs]
  );

  return (
    <group position={machinePosition(machine)} rotation={[0, machine.rotationY, 0]}>
      <mesh position={[0, SCREEN.y, SCREEN.z - 0.02]} material={GLASS_MATERIAL}>
        <planeGeometry args={[SCREEN.width + BEZEL, SCREEN.height + BEZEL]} />
      </mesh>
      <mesh position={[0, SCREEN.y, SCREEN.z - 0.01]} material={BEZEL_MATERIAL}>
        <planeGeometry args={[size[0] + BEZEL, size[1] + BEZEL]} />
      </mesh>
      <mesh position={[0, SCREEN.y, SCREEN.z]} material={screen}>
        <planeGeometry args={size} />
      </mesh>
      {signs && (
        <mesh position={[0, MARQUEE.y, MARQUEE.z]} material={signs[highlighted ? 1 : 0]}>
          <planeGeometry args={[MARQUEE.width, MARQUEE.height]} />
        </mesh>
      )}
    </group>
  );
}
