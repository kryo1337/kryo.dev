import { DataArrayTexture, ShaderMaterial } from 'three';
import { SKY_GLSL } from '../scene/sky';
import { layerOf } from './layers';
import { FLOW_UNITS } from './packing';
import { TIME } from './shading';

const LAVA_VERTEX = `
varying vec3 vLavaPos;
varying vec3 vLavaNormal;
varying vec2 vLavaFlow;
varying vec3 vFogRay;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vLavaPos = wp.xyz;
  vLavaNormal = normal;
  vLavaFlow = color.rg / ${FLOW_UNITS.toFixed(1)};
  vFogRay = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const LAVA_FRAGMENT = `
uniform sampler2DArray uMap;
uniform float uTime;
varying vec3 vLavaPos;
varying vec3 vLavaNormal;
varying vec2 vLavaFlow;
varying vec3 vFogRay;
${SKY_GLSL}

vec3 lavaTexel(vec2 uv) {
  return textureGrad(uMap, vec3(fract(uv), ${layerOf('/textures/lava.png').toFixed(1)}), dFdx(uv), dFdy(uv)).rgb;
}

float lavaNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(127.1, 311.7);
  float a = fract(sin(dot(i, k)) * 43758.5453);
  float b = fract(sin(dot(i + vec2(1.0, 0.0), k)) * 43758.5453);
  float c = fract(sin(dot(i + vec2(0.0, 1.0), k)) * 43758.5453);
  float d = fract(sin(dot(i + vec2(1.0, 1.0), k)) * 43758.5453);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec3 n = normalize(vLavaNormal);
  bool top = abs(n.y) > 0.5;
  vec2 uv = top ? vec2(vLavaPos.x, -vLavaPos.z) : vec2(abs(n.x) > 0.5 ? vLavaPos.z * n.x : -vLavaPos.x * n.z, vLavaPos.y);
  vec2 flow = top ? vec2(vLavaFlow.x, -vLavaFlow.y) * 0.5 : vec2(0.0, -0.9);
  float t = uTime * 0.07;
  float p0 = fract(t);
  float p1 = fract(t + 0.5);
  vec2 swirl = vec2(sin(uv.y * 1.7 + uTime * 0.23), cos(uv.x * 1.3 - uTime * 0.19)) * 0.09;
  vec3 a = lavaTexel(uv + swirl - flow * p0);
  vec3 b = lavaTexel(uv - swirl * 0.7 - flow * p1 + vec2(0.37, 0.61));
  vec3 c = mix(mix(a, b, abs(p0 * 2.0 - 1.0)), vec3(0.5, 0.1, 0.012), smoothstep(24.0, 90.0, length(vFogRay)) * 0.6);
  float heat = dot(c, vec3(0.6, 0.35, 0.05));
  vec2 drift = uv * 0.33 - (top ? flow : vec2(0.0, -0.6)) * uTime * 0.035;
  float crust = smoothstep(0.5, 0.78, lavaNoise(drift) * 0.65 + lavaNoise(drift * 2.3 + 4.1) * 0.35);
  float pulse = 0.85 + 0.15 * sin(uTime * 0.9 + vLavaPos.x * 0.4 + vLavaPos.z * 0.3);
  vec3 col = c * (1.25 + 8.0 * heat * heat) * pulse * mix(1.0, 0.3 + 0.7 * smoothstep(0.55, 0.85, heat), crust);
  col += vec3(0.2, 0.025, 0.0);
  float f = fogAmount(vFogRay) * 0.55;
  gl_FragColor = vec4(mix(col, fogTint(vFogRay), f), 1.0);
}
`;

export function createLavaMaterial(map: DataArrayTexture): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: LAVA_VERTEX,
    fragmentShader: LAVA_FRAGMENT,
    uniforms: { uMap: { value: map }, uTime: TIME },
    vertexColors: true,
  });
}
