import { Color, Vector3 } from 'three';
import { SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0 } from '../map/voxels';

const ELEVATION = (14 * Math.PI) / 180;
const BEARING = (-11 * Math.PI) / 180;

export const SUN_DIR = new Vector3(
  Math.cos(ELEVATION) * Math.cos(BEARING),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.sin(BEARING)
);

export const SUN_COLOR = new Color().setRGB(1, 0.5, 0.2);
export const SUN_INTENSITY = 5.6;
export const SUN_DISTANCE = 900;
export const SUN_HALF_ANGLE = 0.056;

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

export const SHADOW_MARGIN = 48;
export const WORLD_LIGHT_BOX = lightBox(X0 - SHADOW_MARGIN, X0 + SIZE_X + SHADOW_MARGIN, Y0, Y0 + SIZE_Y, Z0 - SHADOW_MARGIN, Z0 + SIZE_Z + SHADOW_MARGIN);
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

vec3 skyColor(vec3 d) {
  float y = clamp(d.y, 0.0, 1.0);
  float mu = dot(d, SKY_SUN);
  vec2 hd = d.xz / max(length(d.xz), 1e-4);
  float side = dot(hd, SKY_SUN_H) * 0.5 + 0.5;
  float s2 = side * side;
  vec3 horizon = mix(${v3([0.3, 0.07, 0.008])}, ${v3([0.86, 0.16, 0.004])}, s2);
  vec3 middle = mix(${v3([0.2, 0.044, 0.007])}, ${v3([0.52, 0.096, 0.004])}, s2);
  vec3 high = mix(${v3([0.115, 0.026, 0.006])}, ${v3([0.2, 0.04, 0.005])}, s2);
  vec3 col = mix(horizon, middle, smoothstep(0.0, 0.3, y));
  col = mix(col, high, smoothstep(0.18, 0.62, y));
  col = mix(col, ${v3([0.06, 0.015, 0.006])}, smoothstep(0.5, 1.0, y));
  float m = max(mu, 0.0);
  col += ${v3([0.42, 0.075, 0.0])} * pow(m, 10.0) + ${v3([0.5, 0.13, 0.004])} * pow(m, 70.0) + ${v3([0.7, 0.26, 0.02])} * pow(m, 600.0);
  return col;
}

float fogAmount(vec3 ray) {
  float d = length(ray);
  float rdy = ray.y / max(d, 1e-4);
  float t = max(d - 18.0, 0.0);
  float hs = cameraPosition.y + rdy * 18.0;
  float b = 0.035;
  float k = b * rdy * t;
  float depth = 0.0042 * exp(-b * max(hs, -4.0)) * (abs(k) > 1e-4 ? (1.0 - exp(-k)) / (b * rdy) : t) + 0.0014 * t;
  return max(1.0 - exp(-depth), smoothstep(380.0, 880.0, d));
}

vec3 fogTint(vec3 ray) {
  float d = length(ray);
  vec3 dir = ray / max(d, 1e-4);
  dir.y = max(dir.y, 0.0) * mix(0.35, 1.0, smoothstep(50.0, 220.0, d)) + 1e-4;
  return skyColor(normalize(dir));
}

vec3 applyFog(vec3 color, vec3 ray, float open) {
  return mix(color, fogTint(ray), fogAmount(ray) * mix(0.1, 1.0, open));
}
`;
