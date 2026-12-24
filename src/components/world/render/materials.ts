import { Color, CustomBlending, DataArrayTexture, Material, MeshDepthMaterial, MeshStandardMaterial, OneFactor, ZeroFactor } from 'three';
import { LIGHT_UNITS, POSITION_UNITS } from './packing';
import { withFog, withLeafSway, withPackedColor, withPackedUv, withSurface } from './shading';
import { SUN_COLOR } from '../scene/sky';
import { createLavaMaterial } from './lava';

type Variant = 'solid' | 'leaves' | 'blend' | 'cutout' | 'glass';

const LEAF_SWAY = 0.045;

const translucency = (base: number, back: number) => `float sunBack = max(dot((vec4(normal, 0.0) * viewMatrix).xyz, -SKY_SUN), 0.0);
totalEmissiveRadiance += diffuseColor.rgb * vec3(${SUN_COLOR.r.toFixed(3)}, ${SUN_COLOR.g.toFixed(3)}, ${SUN_COLOR.b.toFixed(3)}) * ((${base.toFixed(3)} + ${back.toFixed(3)} * sunBack) * aoSoft);`;
const LEAF_TRANSLUCENCY = translucency(0.07, 0.32);
const GLASS_TRANSLUCENCY = translucency(0.15, 0.9);

const WARM = new Color('#ffb15c');
const BLOCK_LIGHT_STRENGTH = 2.4;
const AO_POWER = 0.52;
const AO_DIRECT = 0.28;
const WET = 'vec3(0.35, 0.62, 0.68)';

const TRANSLUCENCY: Partial<Record<Variant, string>> = { leaves: LEAF_TRANSLUCENCY, glass: GLASS_TRANSLUCENCY };

export function createBlockMaterial(map: DataArrayTexture, variant: Variant, repeat = false): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    alphaTest: variant === 'cutout' ? 0.4 : 0,
    transparent: variant === 'blend',
    ...(variant === 'glass' && {
      alphaToCoverage: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: ZeroFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
    }),
  });
  const warm = `vec3(${WARM.r.toFixed(4)}, ${WARM.g.toFixed(4)}, ${WARM.b.toFixed(4)})`;
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withSurface(shader, repeat);
    if (variant === 'leaves') withLeafSway(shader, LEAF_SWAY * POSITION_UNITS);
    if (!repeat) {
      withPackedUv(shader);
      withPackedColor(shader);
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float blockLight;\nvarying float vBlockLight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBlockLight = blockLight / ${(repeat ? 1 : LIGHT_UNITS).toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBlockLight;')
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
float aoSoft = pow(clamp(vColor.r, 0.0, 1.0), ${AO_POWER.toFixed(3)});
float wet = 1.0 - clamp(vColor.g, 0.0, 1.0);
reflectedLight.indirectDiffuse *= aoSoft * mix(vec3(1.0), ${WET}, wet);
reflectedLight.directDiffuse *= mix(1.0, aoSoft, ${AO_DIRECT.toFixed(3)}) * (1.0 - 0.8 * wet);
float blockLightLevel = clamp(vBlockLight, 0.0, 1.0);
float blockLightCurve = blockLightLevel / (4.0 - 3.0 * blockLightLevel);
totalEmissiveRadiance += diffuseColor.rgb * ${warm} * (${BLOCK_LIGHT_STRENGTH.toFixed(3)} * blockLightCurve * blockLightCurve * aoSoft);
${TRANSLUCENCY[variant] ?? ''}`
      );
  };
  material.customProgramCacheKey = () => `voxel-${variant}${repeat ? '-repeat' : ''}`;
  return material;
}

export function createSolidDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>', '').replace('#include <map_fragment>', '');
  };
  material.customProgramCacheKey = () => 'voxel-depth-solid';
  return material;
}

export function createCutoutDepthMaterial(repeat = false): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    withSurface(shader, repeat);
    if (!repeat) withPackedUv(shader);
  };
  material.customProgramCacheKey = () => `voxel-depth-cutout${repeat ? '-repeat' : ''}`;
  return material;
}

export const createBlockMaterials = (map: DataArrayTexture): Material[] => [
  createBlockMaterial(map, 'solid'),
  createBlockMaterial(map, 'leaves'),
  createBlockMaterial(map, 'blend'),
  createLavaMaterial(map),
];

export const createCutoutMaterials = (map: DataArrayTexture): Material[] => [createBlockMaterial(map, 'cutout'), createBlockMaterial(map, 'glass')];
