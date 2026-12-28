import { Color, CustomBlending, DataArrayTexture, DoubleSide, Material, MeshDepthMaterial, MeshStandardMaterial, OneFactor, ZeroFactor } from 'three';
import { LIGHT_UNITS, POSITION_UNITS, SKY_UNITS, TONE_FLOOR, TONE_STEPS } from './packing';
import { LOW_END } from '../quality';
import { type FadeSide, GRAIN, LOOSE, withDetailFade, withFaceUv, withFog, withLeafSway, withPackedColor, withSurface } from './shading';
import { SHADOW_FAR, SHADOW_NEAR, SUN_COLOR } from '../scene/sky';
import { createLavaMaterial } from './lava';

type Variant = 'solid' | 'leaves' | 'blend' | 'cutout' | 'glass';

const LEAF_SWAY = 0.045;

const translucency = (base: number, back: number) => `float sunBack = max(dot((vec4(normal, 0.0) * viewMatrix).xyz, -SKY_SUN), 0.0);
totalEmissiveRadiance += diffuseColor.rgb * vec3(${SUN_COLOR.r.toFixed(3)}, ${SUN_COLOR.g.toFixed(3)}, ${SUN_COLOR.b.toFixed(3)}) * ((${base.toFixed(3)} + ${back.toFixed(3)} * sunBack) * aoSoft);`;
const LEAF_TRANSLUCENCY = translucency(0.07, 0.32);
const GLASS_TRANSLUCENCY = translucency(0.15, 0.9);

const WARM = new Color('#ffb06c');
const BLOCK_LIGHT_STRENGTH = 1.3;
const SKY_FALLOFF = 2.2;
const SKY_FLOOR = 0.11;
export const INDOOR_GAIN = 8;
export const INDOOR_SUN = 1.5;
const AO_POWER = 0.52;
const AO_DIRECT = 0.28;
const TONE_FROM = 1.005;
const TONE_SCALE = (1 - TONE_FLOOR) / (TONE_STEPS / 100);
const LIT_FACE_PUSH = 0.6 / (SHADOW_FAR - SHADOW_NEAR);
const WET = 'vec3(0.35, 0.62, 0.68)';

const TRANSLUCENCY: Partial<Record<Variant, string>> = { leaves: LEAF_TRANSLUCENCY, glass: GLASS_TRANSLUCENCY };

function createBlockMaterial(map: DataArrayTexture, variant: Variant, fade: FadeSide = 'all'): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    alphaTest: variant === 'cutout' ? 0.4 : 0,
    transparent: variant === 'blend',
    shadowSide: variant === 'solid' ? DoubleSide : null,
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
    withFog(shader, 'vertex', 'max(skyOpen, uOpenness)');
    if (fade !== 'all') withDetailFade(shader, fade);
    withSurface(shader, true);
    if (variant === 'leaves') withLeafSway(shader, LEAF_SWAY * POSITION_UNITS);
    if (variant === 'glass') {
      shader.uniforms.uGrain = GRAIN;
      shader.uniforms.uLoose = LOOSE;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGrain;\nuniform float uLoose;')
        .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (uLoose > 0.5 && diffuseColor.a < fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGrain, vec2(0.06711056, 0.00583715))))) discard;');
    }
    withFaceUv(shader);
    withPackedColor(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float blockLight;\nvarying float vBlockLight;\nvarying float vSkyLight;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float skyPacked = floor((blockLight + 0.5) / ${SKY_UNITS.toFixed(1)});
vSkyLight = skyPacked / ${LIGHT_UNITS.toFixed(1)};
vBlockLight = (blockLight - skyPacked * ${SKY_UNITS.toFixed(1)}) / ${LIGHT_UNITS.toFixed(1)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBlockLight;\nvarying float vSkyLight;')
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
float aoSoft = pow(clamp(vColor.r, 0.0, 1.0), ${AO_POWER.toFixed(3)});
float wet = 1.0 - clamp(vColor.g, 0.0, 1.0);
float tone = vColor.g > ${TONE_FROM.toFixed(3)} ? ${TONE_FLOOR.toFixed(3)} + (vColor.g - 1.01) * ${TONE_SCALE.toFixed(4)} : 1.0;
float skyOpen = pow(clamp(vSkyLight, 0.0, 1.0), ${SKY_FALLOFF.toFixed(2)});
vec3 skyTint = mix(vec3(1.0, 0.92, 0.8), vec3(1.0), skyOpen) * mix(${INDOOR_GAIN.toFixed(2)}, 1.0, uOpenness);
reflectedLight.indirectDiffuse *= aoSoft * tone * (${SKY_FLOOR.toFixed(3)} + skyOpen) * skyTint * mix(vec3(1.0), ${WET}, wet);
reflectedLight.directDiffuse *= mix(1.0, aoSoft, ${AO_DIRECT.toFixed(3)}) * tone * (1.0 - 0.8 * wet) * mix(${INDOOR_SUN.toFixed(2)}, 1.0, uOpenness);
float blockLightLevel = clamp(vBlockLight, 0.0, 1.0);
float blockLightCurve = blockLightLevel / (4.0 - 3.0 * blockLightLevel);
totalEmissiveRadiance += diffuseColor.rgb * ${warm} * (${BLOCK_LIGHT_STRENGTH.toFixed(3)} * blockLightCurve * blockLightCurve * aoSoft * tone);
${TRANSLUCENCY[variant] ?? ''}`
      );
  };
  material.customProgramCacheKey = () => `voxel-${variant}${fade === 'all' ? '' : '-fade'}`;
  return material;
}

export function createSolidDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_pars_fragment>', '')
      .replace('#include <map_fragment>', `gl_FragDepth = gl_FragCoord.z + (gl_FrontFacing ? ${LIT_FACE_PUSH.toFixed(6)} : 0.0);`);
  };
  material.customProgramCacheKey = () => 'voxel-depth-solid';
  return material;
}

export function createCutoutDepthMaterial(): MeshDepthMaterial {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    withSurface(shader, true);
    withFaceUv(shader);
    shader.uniforms.uSharper = { value: 0 };
  };
  material.customProgramCacheKey = () => 'voxel-depth-cutout';
  return material;
}

export const createBlockMaterials = (map: DataArrayTexture): Material[] => [
  createBlockMaterial(map, 'solid'),
  createBlockMaterial(map, 'leaves'),
  createBlockMaterial(map, 'blend'),
  createLavaMaterial(map),
  ...(LOW_END ? [] : (['solid', 'leaves'] as const).flatMap((variant) => [createBlockMaterial(map, variant, 'near'), createBlockMaterial(map, variant, 'far')])),
];

export const createCutoutMaterials = (map: DataArrayTexture): Material[] => [createBlockMaterial(map, 'cutout'), createBlockMaterial(map, 'glass')];
