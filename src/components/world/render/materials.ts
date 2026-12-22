import { Color, CustomBlending, Material, MeshStandardMaterial, OneFactor, Texture, ZeroFactor } from 'three';
import { BLOCK_DEFS, BlockDef, BlockId } from '../map';
import { gradeKey, gradeTint, withFog, withGrade, withLeafSway } from './shading';
import { SUN_COLOR } from '../scene/sky';
import { createLavaMaterial } from './lava';

interface MaterialSpec {
  path: string;
  tint?: string;
  emissive: boolean;
  alpha?: BlockDef['alpha'];
}

export const MATERIAL_SPECS: MaterialSpec[] = [];

export const FACE_MATERIALS = {} as Record<BlockId, { top: number; side: number; bottom: number }>;

for (const id of Object.keys(BLOCK_DEFS) as BlockId[]) {
  const def = BLOCK_DEFS[id];
  const indexOf = (path: string) => {
    const spec = { path, tint: def.tint, emissive: !!def.emissive, alpha: def.alpha };
    const found = MATERIAL_SPECS.findIndex(
      (s) => s.path === spec.path && s.tint === spec.tint && s.emissive === spec.emissive && s.alpha === spec.alpha
    );
    return found >= 0 ? found : MATERIAL_SPECS.push(spec) - 1;
  };
  FACE_MATERIALS[id] = { top: indexOf(def.top), side: indexOf(def.side), bottom: indexOf(def.bottom) };
}

const GRADES: Record<string, [number, string, number]> = {
  '/textures/grass_top.png': [0.74, '#e4f0cc', 0.68],
  '/textures/dirt_grass.png': [0.5, '#e8e8dc', 0.72],
  '/textures/leaves.png': [0.62, '#e8eed0', 0.66],
  '/textures/leaves_orange.png': [0.72, '#ffffff', 0.85],
  '/textures/leaves_pink.png': [0.95, '#ffffff', 0.95],
  '/textures/dirt.png': [0.5, '#e8e8dc', 0.72],
  '/textures/stone.png': [0.14, '#e0e6ee', 0.9],
  '/textures/brick_grey.png': [0.14, '#e4e8ee', 1],
  '/textures/chiseled_brick.png': [0.2, '#ece8e2', 0.95],
  '/textures/gravel_stone.png': [0.16, '#e4e8ee', 0.95],
  '/textures/stone_snow.png': [0.14, '#e0e6ee', 0.9],
  '/textures/sand.png': [0.85, '#fff6ea', 0.86],
  '/textures/cobble.png': [0.14, '#e4e8ee', 0.95],
  '/textures/cobble_mossy.png': [0.55, '#e4e8ee', 0.95],
  '/textures/brick_mossy.png': [0.55, '#e4e8ee', 1],
  '/textures/brick_cracked.png': [0.14, '#e4e8ee', 1],
  '/textures/smooth_stone.png': [0.14, '#e8eaee', 1],
  '/textures/dark_stone.png': [0.9, '#e4e8ee', 0.95],
  '/textures/plaster_white.png': [0.8, '#ffffff', 0.95],
  '/textures/plaster_red.png': [0.75, '#ffffff', 0.8],
  '/textures/planks_dark.png': [0.75, '#ffffff', 0.9],
  '/textures/fence_wood.png': [0.75, '#ffffff', 0.9],
  '/textures/coarse_dirt.png': [0.5, '#e8e8dc', 0.72],
  '/textures/red_clay.png': [1, '#ffffff', 0.86],
  '/textures/red_clay_tile.png': [1, '#ffffff', 0.86],
  '/textures/red_banner.png': [1, '#ffffff', 0.86],
  '/textures/pillar_side.png': [0.14, '#e8eaee', 1],
  '/textures/pillar_top.png': [0.14, '#e8eaee', 1],
  '/textures/ivy.png': [0.62, '#e8eed0', 0.66],
};

export function textureGrade(path: string): [number, Color] {
  const [saturation, tint, gain] = GRADES[path] ?? [1, '#ffffff', 1];
  return [saturation, gradeTint(tint, gain)];
}

const LEAF_TEXTURES = new Set(['/textures/leaves.png', '/textures/leaves_orange.png', '/textures/leaves_pink.png']);
export const LEAF_SWAY = 0.045;

const translucency = (base: number, back: number) => `float sunBack = max(dot((vec4(normal, 0.0) * viewMatrix).xyz, -SKY_SUN), 0.0);
totalEmissiveRadiance += diffuseColor.rgb * vec3(${SUN_COLOR.r.toFixed(3)}, ${SUN_COLOR.g.toFixed(3)}, ${SUN_COLOR.b.toFixed(3)}) * ((${base.toFixed(3)} + ${back.toFixed(3)} * sunBack) * aoSoft);`;
const LEAF_TRANSLUCENCY = translucency(0.07, 0.32);
const GLASS_TRANSLUCENCY = translucency(0.15, 0.9);

const WARM = new Color('#ffb15c');
const BLOCK_LIGHT_STRENGTH = 2.4;
const AO_POWER = 0.52;
const AO_DIRECT = 0.28;
const WET = 'vec3(0.35, 0.62, 0.68)';

function patchBlock(material: MeshStandardMaterial, saturation: number, tint: Color, leaves: boolean, glass: boolean) {
  const warm = `vec3(${WARM.r.toFixed(4)}, ${WARM.g.toFixed(4)}, ${WARM.b.toFixed(4)})`;
  material.onBeforeCompile = (shader) => {
    withFog(shader);
    withGrade(shader, saturation, tint);
    if (leaves) withLeafSway(shader, LEAF_SWAY);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float blockLight;\nvarying float vBlockLight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlockLight = blockLight;');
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
${leaves ? LEAF_TRANSLUCENCY : glass ? GLASS_TRANSLUCENCY : ''}`
      );
  };
  material.customProgramCacheKey = () => `voxel-${gradeKey(saturation, tint)}-${leaves ? 1 : glass ? 2 : 0}`;
}

export function createBlockMaterial({ path, tint, emissive, alpha }: MaterialSpec, map: Texture): MeshStandardMaterial {
  const [saturation, grade] = textureGrade(path);
  const glass = alpha === 'coverage';
  const material = new MeshStandardMaterial({
    map,
    color: new Color(tint ?? '#ffffff'),
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    emissive: new Color(emissive ? '#ffd29a' : '#000000'),
    emissiveMap: emissive ? map : null,
    emissiveIntensity: emissive ? 2.6 : 0,
    alphaTest: alpha === 'cutout' ? 0.4 : 0,
    transparent: alpha === 'blend',
    ...(glass && { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor }),
  });
  patchBlock(material, saturation, grade, LEAF_TEXTURES.has(path), glass);
  return material;
}

export function createBlockMaterials(textures: Record<string, Texture>): Material[] {
  return MATERIAL_SPECS.map((spec, i) => (i === FACE_MATERIALS.lava.top ? createLavaMaterial(textures[spec.path]) : createBlockMaterial(spec, textures[spec.path])));
}
