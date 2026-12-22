import { Color, ShaderChunk, WebGLProgramParametersWithUniforms } from 'three';
import { SKY_GLSL } from '../scene/sky';

export type Shader = WebGLProgramParametersWithUniforms;

export const TIME = { value: 0 };

export const WIND_GLSL = `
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
  float nearWeight = cascadeWeight(vDirectionalShadowCoord[ 0 ], 0.1);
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

export function withFog(shader: Shader, edgeFade = '0.0') {
  shader.vertexShader = shader.vertexShader
    .replace('#include <fog_pars_vertex>', '#include <fog_pars_vertex>\nvarying vec3 vFogRay;')
    .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogRay = mvPosition.xyz * mat3(viewMatrix);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${SUN_SHADOW_GLSL}`)
    .replace('#include <lights_fragment_begin>', LIGHTS_WITH_SUN_SHADOW)
    .replace('#include <fog_pars_fragment>', `varying vec3 vFogRay;\n${SKY_GLSL}`)
    .replace('#include <fog_fragment>', `gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogRay, ${edgeFade});`);
}

export function withWind(shader: Shader) {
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

export function withPlantSway(shader: Shader, amplitude: number) {
  withWind(shader);
  shader.vertexShader = shader.vertexShader.replace(
    '#include <project_vertex>',
    `#include <project_vertex>
vec4 plantRoot = vec4(0.0, 0.0, 0.0, 1.0);
#ifdef USE_INSTANCING
plantRoot = instanceMatrix * plantRoot;
#endif
plantRoot = modelMatrix * plantRoot;
float plantBend = uv.y * uv.y * ${amplitude.toFixed(4)};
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

export function gradeTint(hex: string, gain = 1): Color {
  const c = new Color(hex);
  return c.multiplyScalar(gain / (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722));
}

export function withGrade(shader: Shader, saturation: number, tint: Color) {
  const t = `vec3(${tint.r.toFixed(4)}, ${tint.g.toFixed(4)}, ${tint.b.toFixed(4)})`;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `#include <map_fragment>
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, ${saturation.toFixed(3)}) * ${t};`
  );
}

export function gradeKey(saturation: number, tint: Color) {
  return `${saturation.toFixed(3)}-${tint.toArray().map((v) => v.toFixed(3)).join('-')}`;
}
