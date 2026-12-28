import { ShaderChunk, WebGLProgramParametersWithUniforms } from 'three';
import { SKY_GLSL } from '../scene/sky';
import { LAMP_BRDF_GLSL, LAMP_DIFFUSE_GLSL, LAMPS } from './lamps';
import { layerOf } from './layers';
import { POSITION_UNITS, SHADE_UNITS, UV_UNITS } from './packing';
import { SURFACE_TABLE } from './textures';

export type Shader = WebGLProgramParametersWithUniforms;

export const TIME = { value: 0 };
export const OPENNESS = { value: 1 };
export const GRAIN = { value: 0 };
export const SHARPER = { value: 0 };
export const LOOSE = { value: 0 };

const WIND_GLSL = `
uniform float uTime;
vec3 windOffset(vec3 p) {
  float gust = 0.55 + 0.45 * sin(uTime * 0.31 + p.x * 0.045 + p.z * 0.03);
  float a = sin(uTime * 1.6 + p.x * 0.55 + p.z * 0.35) + 0.45 * sin(uTime * 2.7 + p.x * 1.3 - p.z * 0.8 + 1.7);
  float b = sin(uTime * 1.25 + p.z * 0.6 - p.x * 0.25 + 0.8) + 0.4 * sin(uTime * 3.1 - p.x * 0.9 + p.z * 1.1);
  return vec3(a, 0.25 * b, 0.6 * b) * gust;
}
`;

const DIRECTIONAL_SHADOW = `directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;`;

const LIGHTS_WITH_SUN_SHADOW = ShaderChunk.lights_fragment_begin.replace(
  DIRECTIONAL_SHADOW,
  'directLight.color *= ( UNROLLED_LOOP_INDEX == 0 && receiveShadow ) ? sunShadow() : 1.0;'
);

const SUN_SHADOW_GLSL = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float cascadeWeight(vec4 coord, float band) {
  vec2 e = min(coord.xy, 1.0 - coord.xy);
  return smoothstep(0.0, band, min(e.x, e.y));
}
float sunShadow() {
  float nearWeight = cascadeWeight(vDirectionalShadowCoord[ 0 ], 0.02) * (1.0 - smoothstep(34.0, 50.0, length(vFogRay)));
  float shadow = 1.0;
#if NUM_DIR_LIGHT_SHADOWS > 1
  float farWeight = cascadeWeight(vDirectionalShadowCoord[ 1 ], 0.02);
  if (nearWeight < 1.0 && farWeight > 0.0) {
    shadow = mix(1.0, getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ), farWeight);
  }
#endif
  if (nearWeight > 0.0) {
    shadow = mix(shadow, getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] ), nearWeight);
  }
  return shadow;
}
#endif
`;

const lampsDirect = (strength: string) =>
  `lampsDirect(${strength}, cameraPosition + vFogRay, geometryNormal, geometryViewDir, material, reflectedLight);`;

function withLampBrdf(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_physical_pars_fragment>',
    `#include <lights_physical_pars_fragment>\n${LAMP_BRDF_GLSL}`
  );
}

function withVertexLamps(shader: Shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <fog_pars_vertex>', `#include <fog_pars_vertex>\nvarying vec3 vLampLight;\n${LAMP_DIFFUSE_GLSL}`)
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvLampLight = lampLight(cameraPosition + vFogRay, normalize(transformedNormal * mat3(viewMatrix)));');
  withLampBrdf(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nvarying vec3 vLampLight;')
    .replace(
      '#include <lights_fragment_begin>',
      `#include <lights_fragment_begin>
float lampNear = smoothstep(1.0, 2.0, vLampLight.r);
reflectedLight.directDiffuse += vLampLight * (1.0 - lampNear) * BRDF_Lambert(material.diffuseContribution);
if (lampNear > 0.0) ${lampsDirect('lampNear')}`
    );
}

function withFragmentLamps(shader: Shader) {
  withLampBrdf(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${lampsDirect('1.0')}`);
}

export function withFog(shader: Shader, lampsPer: 'vertex' | 'fragment' = 'vertex', open = '1.0') {
  shader.uniforms.uOpenness = OPENNESS;
  shader.uniforms.uLamps = LAMPS;
  (lampsPer === 'vertex' ? withVertexLamps : withFragmentLamps)(shader);
  shader.vertexShader = shader.vertexShader
    .replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\nvarying vec3 vFogRay;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogRay = mvPosition.xyz * mat3(viewMatrix);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SUN_SHADOW_GLSL}`)
    .replace('#include <lights_fragment_begin>', LIGHTS_WITH_SUN_SHADOW)
    .replace('#include <fog_pars_fragment>', `varying vec3 vFogRay;\nuniform float uOpenness;\n${SKY_GLSL}`)
    .replace('#include <fog_fragment>', `gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogRay, ${open});`);
}

export type FadeSide = 'near' | 'far' | 'all';

const KEEPS: Record<FadeSide, number> = { near: 1, far: -1, all: 0 };
export const FADE_FROM = 120;
export const FADE_TO = 170;

export function withDetailFade(shader: Shader, side: FadeSide, also = '0.0') {
  shader.uniforms.uKeep = { value: KEEPS[side] };
  shader.uniforms.uGrain = GRAIN;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uKeep;\nuniform float uGrain;').replace(
    '#include <clipping_planes_fragment>',
    `#include <clipping_planes_fragment>
if (uKeep != 0.0) {
  float coarse = max(smoothstep(${FADE_FROM.toFixed(1)}, ${FADE_TO.toFixed(1)}, length(vFogRay)), ${also});
  float speck = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGrain, vec2(0.06711056, 0.00583715))));
  if (uKeep > 0.0 ? speck < (coarse - 0.4) / 0.6 : speck >= coarse / 0.6) discard;
}`
  );
}

function withWind(shader: Shader) {
  shader.uniforms.uTime = TIME;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}`);
}

export function withLeafSway(shader: Shader, amplitude: number) {
  withWind(shader);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
vec3 swayWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
transformed += windOffset(swayWorld) * (${amplitude.toFixed(4)} * clamp((swayWorld.y - 1.0) / 3.0, 0.0, 1.0));`
  );
}

export function withPlantSway(shader: Shader) {
  withWind(shader);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
vec4 plantRoot = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
plantRoot = instanceMatrix * plantRoot;
#endif
plantRoot = modelMatrix * plantRoot;
float plantBend = uv.y * uv.y * surfaceGlow.a;
mvPosition.xyz += mat3(viewMatrix) * (windOffset(plantRoot.xyz) * plantBend);
gl_Position = projectionMatrix * mvPosition;`
  );
}

export function withUpNormal(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'
  );
}

function withLayerMap(shader: Shader, layer: string, repeat = true) {
  shader.uniforms.uSharper = SHARPER;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <map_pars_fragment>', 'uniform sampler2DArray map;\nuniform float uSharper;')
    .replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture(map, vec3(${repeat ? 'vMapUv' : 'clamp(vMapUv, 0.0, 1.0)'}, ${layer}), uSharper);\ndiffuseColor *= sampledDiffuseColor;`);
}

export const withLayer = (shader: Shader, path: string) => withLayerMap(shader, layerOf(path).toFixed(1));

export function withPackedUv(shader: Shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv /= ${UV_UNITS.toFixed(1)};`);
}

const UV_INSET = 0.08;

export function withFaceUv(shader: Shader) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    `vec3 cellAt = position / ${POSITION_UNITS.toFixed(1)};
vMapUv = vec2(
  uv.x < 0.5 ? -cellAt.z : uv.x < 1.5 ? cellAt.z : uv.x > 4.5 ? -cellAt.x : cellAt.x,
  uv.x < 1.5 || uv.x > 3.5 ? cellAt.y : uv.x < 2.5 ? -cellAt.z : cellAt.z
);
int corner = gl_VertexID & 3;
vMapUv += vec2(corner == 1 || corner == 2 ? -1.0 : 1.0, corner > 1 ? -1.0 : 1.0) * (uv.y + ${UV_INSET.toFixed(2)}) / ${POSITION_UNITS.toFixed(1)};`
  );
}

export function withPackedColor(shader: Shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\nvColor /= ${SHADE_UNITS.toFixed(1)};`);
}

export function withSurface(shader: Shader, repeat = false) {
  withLayerMap(shader, 'vTint.w', repeat);
  shader.uniforms.surfaceTable = { value: SURFACE_TABLE };
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
attribute float surface;
uniform sampler2D surfaceTable;
flat varying vec4 vTint;
flat varying vec4 vGrade;
flat varying vec3 vGlow;`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
int surfaceIndex = int(surface + 0.5);
vTint = texelFetch(surfaceTable, ivec2(surfaceIndex, 0), 0);
vGrade = texelFetch(surfaceTable, ivec2(surfaceIndex, 1), 0);
vec4 surfaceGlow = texelFetch(surfaceTable, ivec2(surfaceIndex, 2), 0);
vGlow = surfaceGlow.rgb;`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nflat varying vec4 vTint;\nflat varying vec4 vGrade;\nflat varying vec3 vGlow;')
    .replace(
      'diffuseColor *= sampledDiffuseColor;',
      `diffuseColor *= sampledDiffuseColor;
diffuseColor.rgb *= vTint.rgb;
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, vGrade.a) * vGrade.rgb;`
    )
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow * sampledDiffuseColor.rgb;');
}
