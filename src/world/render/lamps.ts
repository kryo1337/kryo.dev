import { Color } from 'three';
import { v3 } from '../scene/sky';

const LAMPS: [number, number, number][] = [
  [0.5, 6.4, 0.5],
  [-20.5, 7.6, 0.5],
  [-25.2, 6.4, 0.5],
  [-20.5, 6.2, 8.5],
  [-20.5, 6.2, -7.5],
  [0.5, 6.2, 19.5],
  [-5.5, 6.4, 19.5],
  [7.5, 6.4, 19.5],
  [17.5, 3.6, -7.5],
];

const COLOR = new Color('#ffb366').multiplyScalar(5);
const REACH = 11;
const DECAY = 1.8;

const bound = (pick: (...values: number[]) => number) => [0, 1, 2].map((axis) => pick(...LAMPS.map((lamp) => lamp[axis])));
const LOW = bound(Math.min);
const HIGH = bound(Math.max);
const CENTRE = LOW.map((low, axis) => (low + HIGH[axis]) / 2) as [number, number, number];
const EXTENT = LOW.map((low, axis) => (HIGH[axis] - low) / 2 + REACH) as [number, number, number];

const forEachLamp = (call: (position: string) => string) => LAMPS.map((lamp) => `  ${call(v3(lamp))}`).join('\n');

const LAMP_GLSL = `
bool lampsReach(vec3 p) {
  return all(lessThan(abs(p - ${v3(CENTRE)}), ${v3(EXTENT)}));
}

vec3 lampColor(float d) {
  float window = clamp(1.0 - pow(d / ${REACH.toFixed(1)}, 4.0), 0.0, 1.0);
  return ${v3([COLOR.r, COLOR.g, COLOR.b])} * (window * window / max(pow(d, ${DECAY.toFixed(1)}), 0.01));
}
`;

export const LAMP_DIFFUSE_GLSL = `${LAMP_GLSL}
vec3 lampDiffuse(vec3 lamp, vec3 p, vec3 n) {
  vec3 ray = lamp - p;
  float d = length(ray);
  return d < ${REACH.toFixed(1)} ? lampColor(d) * max(dot(n, ray / d), 0.0) : vec3(0.0);
}

vec3 lampLight(vec3 p, vec3 n) {
  vec3 light = vec3(0.0);
  if (!lampsReach(p)) return light;
${forEachLamp((lamp) => `light += lampDiffuse(${lamp}, p, n);`)}
  return light;
}
`;

export const LAMP_BRDF_GLSL = `${LAMP_GLSL}
void lampDirect(vec3 lamp, float strength, vec3 p, vec3 normal, vec3 viewDir, PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 ray = lamp - p;
  float d = length(ray);
  if (d >= ${REACH.toFixed(1)}) return;
  IncidentLight light = IncidentLight(lampColor(d) * strength, mat3(viewMatrix) * (ray / d), true);
  RE_Direct(light, vec3(0.0), normal, viewDir, vec3(0.0), material, reflectedLight);
}

void lampsDirect(float strength, vec3 p, vec3 normal, vec3 viewDir, PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  if (!lampsReach(p)) return;
${forEachLamp((lamp) => `lampDirect(${lamp}, strength, p, normal, viewDir, material, reflectedLight);`)}
}
`;
