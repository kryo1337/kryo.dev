import { Color, Vector4 } from 'three';
import { v3 } from '../scene/sky';

const COUNT = 8;
const REACH = 13;
const DECAY = 1.6;
const FADE = 3;
const COLOR = new Color('#ffbe80').multiplyScalar(3);
const OFF = -10000;

export const LAMPS = { value: Array.from({ length: COUNT }, () => new Vector4(0, OFF, 0, 0)) };

type Spot = readonly [number, number, number];

export function lightNearest(spots: readonly Spot[], x: number, y: number, z: number) {
  const nearest = spots
    .map((spot) => ({ spot, distance: Math.hypot(spot[0] - x, spot[1] - y, spot[2] - z) }))
    .sort((a, b) => a.distance - b.distance);
  const next = nearest[COUNT]?.distance ?? Infinity;
  LAMPS.value.forEach((lamp, i) => {
    if (!nearest[i]) return lamp.set(0, OFF, 0, 0);
    const { spot, distance } = nearest[i];
    lamp.set(spot[0] + 0.5, spot[1] + 0.5, spot[2] + 0.5, Math.min(1, (next - distance) / FADE));
  });
}

const LAMP_GLSL = `
uniform vec4 uLamps[${COUNT}];

vec3 lampColor(float d) {
  float window = clamp(1.0 - pow(d / ${REACH.toFixed(1)}, 4.0), 0.0, 1.0);
  return ${v3([COLOR.r, COLOR.g, COLOR.b])} * (window * window / max(pow(d, ${DECAY.toFixed(1)}), 0.25));
}
`;

export const LAMP_DIFFUSE_GLSL = `${LAMP_GLSL}
vec3 lampLight(vec3 p, vec3 n) {
  vec3 light = vec3(0.0);
  for (int i = 0; i < ${COUNT}; i++) {
    vec3 ray = uLamps[i].xyz - p;
    float d = length(ray);
    if (d < ${REACH.toFixed(1)}) light += lampColor(d) * uLamps[i].w * max(dot(n, ray / d), 0.0);
  }
  return light;
}
`;

export const LAMP_BRDF_GLSL = `${LAMP_GLSL}
void lampsDirect(float strength, vec3 p, vec3 normal, vec3 viewDir, PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  for (int i = 0; i < ${COUNT}; i++) {
    vec3 ray = uLamps[i].xyz - p;
    float d = length(ray);
    if (d >= ${REACH.toFixed(1)}) continue;
    IncidentLight light = IncidentLight(lampColor(d) * uLamps[i].w * strength, mat3(viewMatrix) * (ray / d), true);
    RE_Direct(light, vec3(0.0), normal, viewDir, vec3(0.0), material, reflectedLight);
  }
}
`;
