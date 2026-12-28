import { createEffectComponent } from '@react-three/postprocessing';
import { Effect, EffectAttribute } from 'postprocessing';
import { type Camera, Matrix4, Uniform, Vector3 } from 'three';
import { ROOM_LIGHTS, type RoomLight } from '../map';
import { LOW_END } from '../quality';
import { GRAIN, TIME } from '../render/shading';
import { SUN_DIR, v3 } from './sky';

const STEPS = LOW_END ? 10 : 22;

const hazeOf = ({ window: { x, y, z, radius }, slot, from, to }: RoomLight) =>
  `roomHaze(ray, reach, ${v3([...from])}, ${v3([...to])}, vec4(${[x, y, z, radius].map((n) => n.toFixed(2)).join(', ')}), ${slot ? '1.0' : '0.0'})`;

const FRAGMENT = `
uniform mat4 uUnproject;
uniform vec3 uEye;
uniform float uTime;
uniform float uGrain;

float shaftHash(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

float shaftNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 near = vec4(shaftHash(i), shaftHash(i + vec3(1, 0, 0)), shaftHash(i + vec3(0, 1, 0)), shaftHash(i + vec3(1, 1, 0)));
  vec4 far = vec4(shaftHash(i + vec3(0, 0, 1)), shaftHash(i + vec3(1, 0, 1)), shaftHash(i + vec3(0, 1, 1)), shaftHash(i + vec3(1, 1, 1)));
  vec4 slab = mix(near, far, f.z);
  vec2 row = mix(slab.xy, slab.zw, f.y);
  return mix(row.x, row.y, f.x);
}

float shaftLight(vec3 p, vec4 opening, float slotted) {
  vec3 sun = ${v3(SUN_DIR)};
  float run = (opening.x - p.x) / sun.x;
  vec2 at = (p + sun * run).yz - opening.yz;
  float circle = 1.0 - smoothstep(opening.w - 0.5, opening.w, length(at));
  float slot = slotted * (1.0 - smoothstep(1.2, 1.5, abs(at.y))) * step(0.0, at.x);
  float bars = 0.35 + 0.9 * shaftNoise(vec3(at * vec2(0.9, 1.5), 3.0));
  return max(circle, slot) * bars * exp(-run * 0.012);
}

vec2 beamSpan(vec3 ray, vec4 opening, float slotted) {
  vec3 sun = ${v3(SUN_DIR)};
  vec2 from = uEye.yz + sun.yz * ((opening.x - uEye.x) / sun.x) - opening.yz;
  vec2 along = ray.yz - sun.yz * (ray.x / sun.x);
  vec2 span = vec2(1e6, -1e6);
  float a = max(dot(along, along), 1e-8);
  float b = dot(from, along);
  float inside = b * b - a * (dot(from, from) - opening.w * opening.w);
  if (inside > 0.0) span = (vec2(-sqrt(inside), sqrt(inside)) - b) / a;
  if (slotted > 0.5) {
    vec2 walls = (vec2(-1.5, 1.5) - from.y) / along.y;
    float floorAt = -from.x / along.x;
    float enter = max(min(walls.x, walls.y), along.x > 0.0 ? floorAt : -1e6);
    float leave = min(max(walls.x, walls.y), along.x > 0.0 ? 1e6 : floorAt);
    if (leave > enter) span = vec2(min(span.x, enter), max(span.y, leave));
  }
  return clamp(span, -1e6, 1e6);
}

float roomHaze(vec3 ray, float reach, vec3 low, vec3 high, vec4 opening, float slotted) {
  vec3 a = (low - uEye) / ray;
  vec3 b = (high - uEye) / ray;
  vec3 enter = min(a, b);
  vec3 leave = max(a, b);
  float start = max(max(enter.x, max(enter.y, enter.z)), 0.0);
  float end = min(min(leave.x, min(leave.y, leave.z)), reach);
  if (end <= start) return 0.0;
  float size = (end - start) / ${STEPS.toFixed(1)};
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uGrain, vec2(0.06711056, 0.00583715))));
  vec2 lit = beamSpan(ray, opening, slotted);
  int first = max(0, int(ceil((max(lit.x, start) - start) / size - jitter)));
  int last = min(${STEPS - 1}, int(floor((min(lit.y, end) - start) / size - jitter)));
  float sum = 0.0;
  for (int i = first; i <= last; i++) {
    vec3 p = uEye + ray * (start + (float(i) + jitter) * size);
    sum += shaftLight(p, opening, slotted) * (0.55 + 0.9 * shaftNoise(p * 0.45 + vec3(uTime * 0.05, -uTime * 0.02, uTime * 0.03)));
  }
  float towards = dot(ray, ${v3(SUN_DIR)}) * 0.5 + 0.5;
  return sum * size * (0.0035 + 0.012 * pow(towards, 6.0));
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 seen = uUnproject * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
  vec3 ray = seen.xyz / seen.w - uEye;
  float reach = length(ray);
  ray /= reach;
  float haze = ${ROOM_LIGHTS.map(hazeOf).join('\n    + ')};
  outputColor = vec4(inputColor.rgb + vec3(1.0, 0.4, 0.09) * haze, inputColor.a);
}
`;

class LightShaftsEffect extends Effect {
  camera: Camera | null = null;
  private readonly unproject = new Matrix4();
  private readonly eye = new Vector3();

  constructor() {
    super('LightShafts', FRAGMENT, { attributes: EffectAttribute.DEPTH });
    this.uniforms.set('uUnproject', new Uniform(this.unproject));
    this.uniforms.set('uEye', new Uniform(this.eye));
    this.uniforms.set('uTime', TIME as Uniform<number>);
    this.uniforms.set('uGrain', GRAIN as Uniform<number>);
  }

  override update() {
    if (!this.camera) return;
    this.unproject.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    this.eye.setFromMatrixPosition(this.camera.matrixWorld);
  }
}

export const LightShafts = createEffectComponent(LightShaftsEffect);
