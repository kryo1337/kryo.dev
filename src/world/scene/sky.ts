import { Color, Vector3 } from 'three';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';

const ELEVATION = (14 * Math.PI) / 180;
const BEARING = Math.atan2(-28, 40);

export const SUN_DIR = new Vector3(
  Math.cos(ELEVATION) * Math.cos(BEARING),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.sin(BEARING)
);

export const SUN_COLOR = new Color().setRGB(1, 0.74, 0.55);
export const SUN_INTENSITY = 3.9;
export const SUN_DISTANCE = 900;
export const SUN_HALF_ANGLE = 0.065;

const SUN_X = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN_DIR).normalize();
const SUN_Y = new Vector3().crossVectors(SUN_DIR, SUN_X);

export function lightBox(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const p = new Vector3();
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) {
        p.set(x, y, z);
        const v = [p.dot(SUN_X), p.dot(SUN_Y), p.dot(SUN_DIR)];
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], v[i]);
          hi[i] = Math.max(hi[i], v[i]);
        }
      }
    }
  }
  return { lo, hi };
}

export const WORLD_LIGHT_BOX = lightBox(X0, X0 + SIZE_X, Y0, Y0 + SIZE_Y, Z0, Z0 + SIZE_Z);
export const LIGHT_DISTANCE = WORLD_LIGHT_BOX.hi[2] + 10;
export const SHADOW_NEAR = LIGHT_DISTANCE - WORLD_LIGHT_BOX.hi[2] - 1;
export const SHADOW_FAR = LIGHT_DISTANCE - WORLD_LIGHT_BOX.lo[2] + 1;

export const v3 = (v: { x: number; y: number; z: number } | [number, number, number]) => {
  const [x, y, z] = Array.isArray(v) ? v : [v.x, v.y, v.z];
  return `vec3(${x.toFixed(5)}, ${y.toFixed(5)}, ${z.toFixed(5)})`;
};

export const SKY_GLSL = `
const vec3 SKY_SUN = ${v3(SUN_DIR)};
const vec2 SKY_SUN_H = ${`vec2(${(SUN_DIR.x / Math.hypot(SUN_DIR.x, SUN_DIR.z)).toFixed(5)}, ${(SUN_DIR.z / Math.hypot(SUN_DIR.x, SUN_DIR.z)).toFixed(5)})`};
const vec3 SKY_SUN_X = ${v3(SUN_X)};
const vec3 SKY_SUN_Y = ${v3(SUN_Y)};

vec3 skyColor(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  float mu = dot(d, SKY_SUN);
  vec2 hd = d.xz / max(length(d.xz), 1e-4);
  float side = dot(hd, SKY_SUN_H) * 0.5 + 0.5;
  float s2 = side * side;
  vec3 horizon = mix(${v3([0.14, 0.14, 0.3])}, ${v3([0.85, 0.15, 0.03])}, s2 * s2);
  vec3 band = mix(${v3([0.16, 0.12, 0.3])}, ${v3([0.62, 0.07, 0.04])}, s2);
  vec3 high = mix(${v3([0.06, 0.07, 0.2])}, ${v3([0.2, 0.045, 0.16])}, s2);
  vec3 col = mix(horizon, band, smoothstep(0.0, 0.16, y));
  col = mix(col, high, smoothstep(0.08, 0.45, y));
  col = mix(col, ${v3([0.025, 0.04, 0.13])}, smoothstep(0.3, 0.9, y));
  float m = max(mu, 0.0);
  col += ${v3([0.5, 0.06, 0.015])} * pow(m, 6.0) + ${v3([0.75, 0.17, 0.025])} * pow(m, 40.0);
  return col;
}

float sunSquare(vec3 d, float size) {
  float mu = dot(d, SKY_SUN);
  if (mu <= 0.0) return 0.0;
  vec2 p = vec2(dot(d, SKY_SUN_X), dot(d, SKY_SUN_Y)) / mu;
  return 1.0 - smoothstep(size * 0.9, size, max(abs(p.x), abs(p.y)));
}

float fogAmount(vec3 ray) {
  float d = length(ray);
  float rdy = ray.y / max(d, 1e-4);
  float t = max(d - 18.0, 0.0);
  float hs = cameraPosition.y + rdy * 18.0;
  float b = 0.035;
  float k = b * rdy * t;
  float depth = 0.0032 * exp(-b * max(hs, -4.0)) * (abs(k) > 1e-4 ? (1.0 - exp(-k)) / (b * rdy) : t) + 0.0011 * t;
  return max(1.0 - exp(-depth), smoothstep(380.0, 880.0, d));
}

vec3 fogTint(vec3 ray) {
  float d = length(ray);
  vec3 dir = ray / max(d, 1e-4);
  dir.y = max(dir.y, 0.0) * mix(0.35, 1.0, smoothstep(50.0, 220.0, d)) + 1e-4;
  return skyColor(normalize(dir));
}

vec3 applyFog(vec3 color, vec3 ray, float extra) {
  float f = max(fogAmount(ray), extra);
  return mix(color, fogTint(ray), f);
}
`;
