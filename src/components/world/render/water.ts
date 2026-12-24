import { Color, DataArrayTexture, MeshStandardMaterial, Vector2 } from 'three';
import { TIME, withFog, withLayer, withPackedUv } from './shading';

export const WATER_OFFSET = { value: new Vector2() };

const NOISE_GLSL = `
uniform float uTime;
varying vec3 vWaterPos;
varying vec3 vWaterNormal;

float waterHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float waterNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = waterHash(i);
  float b = waterHash(i + vec2(1.0, 0.0));
  float c = waterHash(i + vec2(0.0, 1.0));
  float d = waterHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

const WATER_GLSL = `
${NOISE_GLSL}
float waterHeight(vec2 p) {
  float t = uTime;
  float h = sin(p.x * 1.7 + t * 1.3) * 0.5 + sin(p.y * 2.3 - t * 1.1) * 0.5;
  h += sin((p.x + p.y) * 3.1 + t * 2.2) * 0.35;
  h += waterNoise(p * 2.0 + vec2(t * 0.35, -t * 0.25)) * 1.2;
  return h;
}

float waterFalling(vec3 n) {
  return 1.0 - smoothstep(0.3, 0.6, n.y);
}

float waterFlowing(vec3 n) {
  return n.y < 0.5 ? 0.0 : smoothstep(0.004, 0.05, length(n.xz));
}

vec3 waterSurfaceNormal(vec3 wp, vec3 n, float dist) {
  if (n.y < 0.5) {
    float s = sin(wp.y * 7.0 + uTime * 9.0 + (wp.x + wp.z) * 5.0) * 0.12;
    return normalize(n + vec3(s, 0.0, s));
  }
  float t = uTime;
  float gust = waterNoise(wp.xz * 0.021 + vec2(t * 0.013, t * 0.009));
  float near = (1.0 - smoothstep(18.0, 120.0, dist)) * (0.35 + 1.1 * gust);
  vec2 q = (floor(wp.xz * 8.0) + 0.5) / 8.0;
  float e = 1.0 / 8.0;
  float hx = waterHeight(q + vec2(e, 0.0)) - waterHeight(q - vec2(e, 0.0));
  float hz = waterHeight(q + vec2(0.0, e)) - waterHeight(q - vec2(0.0, e));
  vec2 w = wp.xz * 0.16 + vec2(gust * 3.0, t * 0.08);
  float w0 = waterNoise(w);
  vec2 swell = (vec2(waterNoise(w + vec2(0.35, 0.0)), waterNoise(w + vec2(0.0, 0.35))) - w0) * (0.18 + 0.3 * gust);
  vec2 v = wp.zx * 0.045 - vec2(t * 0.02, gust * 1.7);
  float v0 = waterNoise(v);
  swell += (vec2(waterNoise(v + vec2(0.0, 0.3)), waterNoise(v + vec2(0.3, 0.0))) - v0) * 0.12;
  vec3 still = normalize(vec3(-hx * 0.11 * near - swell.x, 1.0, -hz * 0.11 * near - swell.y));
  float flowing = waterFlowing(n);
  if (flowing <= 0.0) return still;
  vec2 dir = normalize(n.xz);
  vec2 across = vec2(-dir.y, dir.x);
  vec2 f = vec2(dot(wp.xz, across) * 4.0, dot(wp.xz, dir) * 2.0 - t * 3.2);
  float r = waterNoise(f);
  vec3 moving = normalize(n + vec3(dir.x, 0.0, dir.y) * (waterNoise(f + vec2(0.0, 0.3)) - r) * 1.4 + vec3(across.x, 0.0, across.y) * (r - 0.5) * 0.2);
  return normalize(mix(still, moving, flowing));
}
`;

export const SEA_EDGE = 200;
const SEA_FADE = 150;

export function createWaterMaterial(map: DataArrayTexture): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    map,
    color: new Color('#1b5a6e'),
    roughness: 0.12,
    metalness: 0,
    transparent: true,
  });
  material.onBeforeCompile = (shader) => {
    withFog(shader, 'fragment');
    shader.uniforms.uTime = TIME;
    shader.uniforms.uWaterOffset = WATER_OFFSET;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uWaterOffset;\nvarying vec3 vWaterPos;\nvarying vec3 vWaterNormal;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv += uWaterOffset;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vWaterNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${WATER_GLSL}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec3 waterGeoN = normalize(vWaterNormal);
float waterDist = length(vWaterPos - cameraPosition);
float waterFall = waterFalling(waterGeoN);
float waterTex = mix(mix(0.55, 1.3, dot(sampledDiffuseColor.rgb, vec3(0.333))), 0.92, smoothstep(16.0, 110.0, waterDist));
diffuseColor.rgb = diffuse * waterTex * mix(0.85, 1.12, waterNoise(vWaterPos.xz * 0.035 + 7.0));
float waterStreak = smoothstep(0.5, 0.95, waterNoise(vec2((vWaterPos.x + vWaterPos.z) * 3.0, vWaterPos.y * 0.8 + uTime * 3.2)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.78, 0.85), waterFall * (0.32 + 0.6 * waterStreak));
float waterRun = waterFlowing(waterGeoN);
vec2 waterDir = waterRun > 0.0 ? normalize(waterGeoN.xz) : vec2(0.0);
float waterRipple = smoothstep(0.55, 0.95, waterNoise(vec2(dot(vWaterPos.xz, vec2(-waterDir.y, waterDir.x)) * 3.0, dot(vWaterPos.xz, waterDir) * 0.8 - uTime * 2.4)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.78, 0.85), waterRun * (0.08 + 0.4 * waterRipple));`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec3 waterN = waterSurfaceNormal(vWaterPos, waterGeoN, waterDist);
normal = normalize((viewMatrix * vec4(waterN, 0.0)).xyz);`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 waterV = normalize(cameraPosition - vWaterPos);
float waterNV = clamp(dot(waterN, waterV), 0.0, 1.0);
float waterF = 0.02 + 0.98 * pow(1.0 - waterNV, 5.0);
vec3 waterR = reflect(-waterV, waterN);
waterR.y = abs(waterR.y);
outgoingLight += diffuseColor.rgb * 0.2;
outgoingLight += skyColor(normalize(waterR)) * waterF * 0.85;
float waterEdge = smoothstep(${SEA_FADE.toFixed(1)}, ${(SEA_EDGE - 2).toFixed(1)}, max(abs(vWaterPos.x), abs(vWaterPos.z)));
diffuseColor.a = mix(mix(0.62, 0.97, waterF), 1.0, max(waterEdge, waterFall * 0.6));
#include <opaque_fragment>`
      );
    withLayer(shader, '/textures/water.png');
    withPackedUv(shader);
  };
  material.customProgramCacheKey = () => 'voxel-water';
  return material;
}
