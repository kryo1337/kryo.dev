import { FRAYED, FULL_SHADE, ORIGIN, PLAIN_LIGHT, ROUNDING, TEXELS, UNIT } from './format';

import { RINGS } from './touch';
import { TUNNEL_STOPS } from './tunnel';

export const OUTLINED = 0.88;
const PLAIN = 0.32;
export const LANDS_AFTER = 0.15;
export const LANDING_SPEED = 95;

const RANDOM = `
uint mixBits(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
float random(uint seed) { return float(mixBits(seed)) / 4294967296.0; }
`;

const WORLD = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec4 corners;
layout(location = 1) in uvec4 looks;
layout(location = 4) in uvec4 touched;
uniform mat4 view;
uniform vec3 eye;
uniform float focal;
uniform float time;
uniform float landed;
uniform float reach;
uniform float detail;
uniform float left;
uniform uint now;
uniform vec4 rings[${RINGS}];
uniform float powers[${RINGS}];
uniform vec4 charge;
uniform vec4 spot;
uniform vec4 tunnel[${TUNNEL_STOPS}];
uniform float embers[${TUNNEL_STOPS}];
uniform vec4 bounds;
${RANDOM}
#define place corners.xyz
#define face uvec4(corners.w & 255u, corners.w >> 8u, looks.xy)
#define look looks.zw
const vec3 ORIGIN = vec3(${ORIGIN.map((v) => v.toFixed(1)).join(', ')});

vec3 corner() { return vec3(place) / ${UNIT.toFixed(1)} - ORIGIN; }
vec3 block() { return vec3(place >> 4u) + 0.5 - ORIGIN; }
uint blockSeed() { uvec3 cell = place >> 4u; return cell.x + cell.z * 512u + cell.y * 300007u; }

vec3 across(vec2 at) {
  vec2 size = at * vec2(face.zw) / ${UNIT.toFixed(1)};
  int axis = int(face.x & 7u) >> 1;
  return axis == 0 ? vec3(0.0, size.y, size.x) : axis == 1 ? vec3(size.x, 0.0, size.y) : vec3(size, 0.0);
}

bool turnedAway(vec3 p) {
  int axis = int(face.x & 7u) >> 1;
  float side = eye[axis] - p[axis];
  return (face.x & 1u) == 0u ? side <= 0.0 : side >= 0.0;
}

float rim(vec3 p, float seed) {
  float inside = ${ROUNDING.toFixed(1)} - length(max(abs(p.xz) - ${(ORIGIN[0] - ROUNDING).toFixed(1)}, 0.0));
  if (inside > ${FRAYED.toFixed(1)}) return 1.0;
  float wave = 0.5 + 0.5 * sin(time * 1.1 + 0.07 * (p.x - p.z) + 5.0 * random(blockSeed() + 17u));
  return clamp((inside - 2.0 - 26.0 * seed - 18.0 * wave) / 6.0, 0.0, 1.0);
}

float landing(vec3 p, float seed) {
  float far = distance(p.xz, eye.xz);
  float edge = clamp((reach - far - seed * 38.0) / 6.0, 0.0, 1.0);
  float opening = clamp((landed - ${LANDS_AFTER} - far / ${LANDING_SPEED.toFixed(1)} - seed * 0.6) / 0.7, 0.0, 1.0);
  float gone = left < 0.0 ? 0.0 : clamp((left - 0.95 * max(0.0, 1.0 - far / reach) - 0.38 * seed) / 0.57, 0.0, 1.0);
  return min(min(edge, rim(p, seed)), min(opening, 1.0 - gone));
}

float overshoot(float k) { float q = k - 1.0; return 1.0 + 2.7 * q * q * q + 1.7 * q * q; }

vec4 stirred(float seed) {
  vec3 at = block();
  float wide = clamp(distance(at, eye) / 85.0, 1.0, 2.4);
  vec3 push = vec3(0.0);
  float heat = 0.0;
  if (touched.z > 0u) {
    float force = float(touched.z) / 255.0;
    float on = float((now - touched.x) & 65535u) / 100.0;
    float off = float((now - touched.y) & 65535u) / 100.0;
    heat = force * smoothstep(0.0, 0.1, on) * exp(-max(0.0, off - 0.1) * (1.5 + 3.8 * seed));
    push.y = (heat * heat * (0.25 + 0.6 * seed) + force * 0.9 * (0.3 + seed) * sin(min(on / 0.38, 1.0) * 3.1416)) * wide;
  }
  for (int i = 0; i < ${RINGS}; i++) {
    if (rings[i].w < 0.0) continue;
    float t = rings[i].w;
    float power = powers[i];
    float edge = (distance(at, rings[i].xyz) + (seed - 0.5) * (5.0 + 5.0 * power) - t * (46.0 + 26.0 * power)) / (1.7 + 4.3 * power);
    float wave = exp(-edge * edge - t * (1.5 - 0.95 * power)) * smoothstep(0.12 - 0.4 * power, 0.5 - 0.4 * power, random(blockSeed() + 41u));
    heat = max(heat, wave);
    push.y += wave * (0.8 + 2.2 * seed) * (1.0 + 1.9 * power) * wide;
  }
  if (charge.w > 0.0) {
    vec3 out3 = at - charge.xyz;
    float far = length(out3);
    float size = (3.0 + 10.0 * charge.w) * wide;
    float near = charge.w * (1.0 - smoothstep(size * 0.25, size, far + (seed - 0.5) * 4.0));
    heat = max(heat, near);
    push -= vec3(out3.x, 0.0, out3.z) / max(far, 1.0) * near * 1.4;
    push.y += near * (0.6 + 2.4 * seed + 0.45 * sin(time * 40.0 + seed * 60.0)) * wide;
  }
  if (spot.w > 0.0) {
    float near = spot.w * (1.0 - smoothstep(5.0, 8.0 + 8.0 * seed, distance(at.xz, spot.xy) * spot.z)) * (0.6 + 0.4 * sin(time * 2.2 + seed * 6.283));
    heat = max(heat, near);
    push.y += near * 0.5 * seed * wide / spot.z;
  }
  if (bounds.w > 0.0 && distance(at, bounds.xyz) < bounds.w) {
    float most = 0.0;
    float ember = 0.0;
    vec3 aside = vec3(0.0);
    for (int i = 0; i < ${TUNNEL_STOPS - 1}; i++) {
      vec3 along = tunnel[i + 1].xyz - tunnel[i].xyz;
      float t = clamp(dot(at - tunnel[i].xyz, along) / max(dot(along, along), 0.0001), 0.0, 1.0);
      vec3 away = at - tunnel[i].xyz - along * t;
      float far = length(away);
      float hole = mix(tunnel[i].w, tunnel[i + 1].w, t);
      float hit = smoothstep(0.2, 1.6, hole) * (1.0 - smoothstep(hole * 0.55, hole + 0.01, far - seed * 2.0));
      if (hit <= most) continue;
      most = hit;
      ember = mix(embers[i], embers[i + 1], t);
      aside = away / max(far, 0.01) * (hole * (1.0 + 0.5 * seed) - far * 0.7);
    }
    push += aside * most;
    heat = max(heat, ember * smoothstep(0.0, 0.4, most));
  }
  return vec4(push, heat);
}
`;

const SOLID_VERTEX = `${WORLD}
void main() {
  uint kind = look.x & 3u;
  vec3 p = corner();
  float seed = random(blockSeed());
  p += stirred(seed).xyz;
  if (kind == 1u || turnedAway(p) || landing(p, seed) < 0.98) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  gl_Position = view * vec4(p + across(vec2(gl_VertexID & 1, gl_VertexID >> 1)), 1.0);
}`;

const SOLID_FRAGMENT = `#version 300 es
precision lowp float;
out vec4 color;
void main() { color = vec4(0.0); }`;

const DOT_VERTEX = `${WORLD}
layout(location = 3) in vec2 slot;
uniform highp sampler2DArray textures;
uniform vec4 veil;
flat out vec3 ink;
flat out float radius;

float veiled(vec2 at) {
  vec2 corner = (at - vec2(-0.75, 0.7)) / vec2(veil.w, 0.85);
  vec2 middle = (at - vec2(0.0, -0.5)) / vec2(veil.w * 0.62, 0.3);
  float low = 0.62 * smoothstep(-0.62, -1.0, at.y);
  float hero = 1.0 - (1.0 - 0.8 * exp(-dot(corner, corner))) * (1.0 - 0.68 * exp(-dot(middle, middle))) * (1.0 - low);
  float list = mix(0.82, mix(0.68, 0.76, smoothstep(0.1, -0.35, at.y)), smoothstep(-0.6, 0.8, at.x));
  return min(0.96, veil.x * mix(hero, list, veil.y) + veil.z);
}

void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 1.0; ink = vec3(0.0); radius = 0.5; }

float dotsFor(float side, bool outlined) {
  float wanted = side * side * detail / 9.0 * (outlined ? ${OUTLINED} : ${PLAIN});
  return wanted > 9.0 ? 9.0 * pow(wanted / 9.0, 0.65) : wanted;
}

void main() {
  uint kind = look.x & 3u;
  vec3 base = corner();
  uint quad = place.x + place.y * 6151u + place.z * 92821u + (face.x & 7u) * 7u;
  uint id = quad * 256u + uint(gl_VertexID);
  float order = float(gl_VertexID) + random(quad) - 0.5;
  if (order >= clamp(dotsFor(focal / max(0.1, distance(base, eye) - 1.5), face.x >> 3u != 0u), 0.5, 225.0)) { hide(); return; }
  float seed = random(blockSeed());
  float k = landing(base, seed);
  if (k <= 0.0) { hide(); return; }
  vec2 at = fract(slot + vec2(random(quad + 5u), random(quad + 6u)) + (vec2(random(id), random(id + 7777777u)) - 0.5) * (gl_VertexID < 9 ? 0.22 : 0.05));
  uint edges = face.x >> 3u;
  float line = 0.0;
  if (edges != 0u && random(id + 51u) < 0.6) {
    int side = int(random(id + 52u) * 4.0);
    for (int i = 0; i < 4 && line == 0.0; i++) {
      int bit = (side + i) & 3;
      if ((edges & (1u << bit)) == 0u) continue;
      line = 1.0;
      if (bit < 2) at.x = float(bit); else at.y = float(bit - 2);
    }
  }
  vec3 p = base + across(at);
  float far = distance(p, eye);
  float side = focal / far;
  float facing = abs(eye[int(face.x & 7u) >> 1] - p[int(face.x & 7u) >> 1]) / far;
  float count = clamp(dotsFor(side * sqrt(mix(1.0, clamp(facing * 2.0, 0.16, 1.0), smoothstep(8.0, 20.0, side))), edges != 0u), 0.5, 225.0);
  float part = clamp(count - order, 0.0, 1.0) * pow(min(1.0, facing / 0.34), edges != 0u && int(face.x & 7u) >> 1 == 1 ? 1.5 : 1.0);
  if (part <= 0.0) { hide(); return; }
  float area = float(face.z * face.w) / 256.0;
  if (random(id + 31u) > min(1.0, area * (kind == 2u ? 3.2 : 1.6))) { hide(); return; }
  vec4 stir = stirred(seed);
  if (turnedAway(base + stir.xyz)) { hide(); return; }

  int dir = int(face.x & 7u);
  int axis = dir >> 1;
  vec2 spotOn = axis == 0 ? p.zy : axis == 1 ? p.xz : p.xy;
  float texel = textureLod(textures, vec3(spotOn, float(face.y)), log2(${TEXELS.toFixed(1)} / sqrt(max(count, 1.0)))).r;
  float bright = pow(texel, 0.8) * float(look.x >> 2u) / ${FULL_SHADE.toFixed(1)};
  float sun = dir == 2 ? 0.62 : dir == 1 ? 1.1 : dir == 5 ? 0.84 : dir == 4 ? 0.5 : dir == 0 ? 0.46 : 0.3;
  float light = bright * sun * (dir == 2 || dir == 3 ? 1.0 : mix(0.65, 1.2, at.y)) * (0.65 + 0.7 * random(id + 99u)) * float(look.y) / ${PLAIN_LIGHT.toFixed(1)};
  if (kind == 1u) light = 0.1 + 0.9 * pow(0.5 + 0.5 * sin(p.x * 0.6 + p.z * 0.35 - time * 1.6 + 4.0 * random(id)), 6.0);
  if (kind == 2u) light *= 0.8;
  light *= 1.2 * (1.0 + 0.35 * line);

  p += stir.xyz;
  p.y -= (1.0 - overshoot(k)) * 20.0;
  p += (vec3(random(id + 11u), random(id + 12u), random(id + 13u)) - 0.5) * 8.0 * (1.0 - k) * (1.0 - k);
  light += 0.95 * smoothstep(0.2, 0.75, k) * (1.0 - smoothstep(0.75, 1.0, k));
  float hot = clamp(max(smoothstep(0.03, 0.35, stir.w), 1.0 - smoothstep(0.85, 1.0, k)), 0.0, 1.0);
  light = light * (1.0 + 0.6 * stir.w) + 0.45 * stir.w;

  float size = clamp(side * 0.205, 1.6, 3.6) + clamp((side - 40.0) * 0.02, 0.0, 1.6);
  float fog = exp(-pow(far / 430.0, 2.5)) * smoothstep(0.8, 3.0, far);
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = size + 1.0;
  radius = size * 0.5;
  vec3 middle = mix(vec3(0.80, 0.785, 0.75), vec3(1.0, 0.105, 0.205), hot);
  vec3 bone = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.42, 0.40), hot);
  float level = clamp(light * 1.25, 0.0, 2.0);
  ink = (level < 1.0 ? middle * level : mix(middle, bone, (level - 1.0) * 0.75)) * fog * part * (1.0 - veiled(gl_Position.xy / max(gl_Position.w, 0.1)) * (1.0 - 0.45 * hot));
}`;

const DOT_FRAGMENT = `#version 300 es
precision highp float;
flat in vec3 ink;
flat in float radius;
out vec4 color;
void main() {
  float far = length(gl_PointCoord - 0.5) * (2.0 * radius + 1.0);
  color = vec4(ink * clamp(radius + 0.5 - far, 0.0, 1.0), 1.0);
}`;

const BEAM_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform mat4 view;
uniform vec3 eye;
uniform float focal;
uniform float time;
uniform vec4 beam;
uniform float tall;
uniform float cone;
uniform float spread;
flat out vec3 ink;
flat out float radius;
${RANDOM}
void main() {
  uint id = uint(gl_VertexID);
  float up = fract(random(id) + time * (0.03 + 0.06 * random(id + 3u)) * (1.0 + 2.0 * cone));
  float turn = random(id + 1u) * 6.2832 + time * 0.6 + up * 9.0 * (1.0 - cone);
  float wide = mix(0.5 + 1.9 * random(id + 2u), (0.6 + up * spread) * sqrt(random(id + 2u)), cone);
  vec3 p = beam.xyz + vec3(cos(turn) * wide, up * tall, sin(turn) * wide);
  float size = clamp(focal / distance(p, eye) * 0.12, 1.3, 3.2);
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = size + 1.0;
  radius = size * 0.5;
  ink = mix(vec3(1.0, 0.12, 0.24), vec3(1.0, 0.6, 0.58), random(id + 5u) * random(id + 6u)) * beam.w * pow(1.0 - up, mix(1.1, 0.5, cone));
}`;

const SPARK_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec4 spot;
layout(location = 1) in vec2 trail;
uniform mat4 view;
uniform vec3 eye;
uniform float focal;
uniform float grain;
flat out vec3 ink;
void main() {
  gl_Position = view * vec4(spot.xyz, 1.0);
  gl_PointSize = max(1.0, floor(clamp(focal / distance(spot.xyz, eye) * 0.2, 1.5 * grain, 3.0 * grain) * mix(1.0, 0.45, trail.x) + 0.5));
  ink = mix(vec3(1.0, 0.3, 0.36), vec3(1.0, 0.105, 0.205), min(1.0, trail.x * 4.0)) * spot.w * (1.0 - trail.x);
}`;

const MOTE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform mat4 view;
uniform vec3 eye;
uniform float focal;
uniform float grain;
uniform float time;
uniform vec4 room;
flat out vec3 ink;
${RANDOM}
void main() {
  uint id = uint(gl_VertexID) * 5u;
  vec3 seed = vec3(random(id), random(id + 1u), random(id + 2u));
  vec3 box = vec3(room.w, room.w * 0.6, room.w);
  vec3 drift = vec3(-0.012 - 0.01 * seed.y, -0.008 - 0.012 * seed.x, 0.006 + 0.008 * seed.z) * time;
  vec3 wiggle = 0.012 * vec3(sin(time * 0.7 + seed.x * 31.0), sin(time * 0.9 + seed.y * 17.0), cos(time * 0.6 + seed.z * 23.0));
  vec3 p = room.xyz + (fract(seed + drift + wiggle - room.xyz / box) - 0.5) * box;
  float far = distance(p, eye);
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = floor(clamp(focal / far * (0.14 + 0.12 * seed.y), grain, 3.0 * grain) + 0.5);
  float edge = smoothstep(0.5, 0.36, max(max(abs(p.x - room.x) / box.x, abs(p.y - room.y) / box.y), abs(p.z - room.z) / box.z));
  ink = vec3(0.9, 0.87, 0.84) * (0.35 + 0.45 * seed.z) * edge * smoothstep(2.0, 6.0, far);
}`;

const PIXEL_FRAGMENT = `#version 300 es
precision highp float;
flat in vec3 ink;
out vec4 color;
void main() { color = vec4(ink, 1.0); }`;

export interface Program {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation>;
}

const PARALLEL = 'KHR_parallel_shader_compile';

function shader(gl: WebGL2RenderingContext, type: number, source: string) {
  const compiled = gl.createShader(type)!;
  gl.shaderSource(compiled, source);
  gl.compileShader(compiled);
  return compiled;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  return program;
}

function finish(gl: WebGL2RenderingContext, program: WebGLProgram): Program {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = (gl.getAttachedShaders(program) ?? []).map((part) => gl.getShaderInfoLog(part));
    throw new Error([gl.getProgramInfoLog(program), ...logs].join('\n'));
  }
  const at: Program['at'] = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(program, i)!;
    at[name] = gl.getUniformLocation(program, name)!;
  }
  return { program, at };
}

export async function createPrograms(gl: WebGL2RenderingContext) {
  const parallel = gl.getExtension(PARALLEL);
  const linked = [link(gl, SOLID_VERTEX, SOLID_FRAGMENT), link(gl, DOT_VERTEX, DOT_FRAGMENT), link(gl, BEAM_VERTEX, DOT_FRAGMENT), link(gl, SPARK_VERTEX, PIXEL_FRAGMENT), link(gl, MOTE_VERTEX, PIXEL_FRAGMENT)];
  const pending = () => parallel && !gl.isContextLost() && linked.some((program) => !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
  while (pending()) await new Promise((resolve) => setTimeout(resolve, 20));
  const [solid, dots, beam, sparks, motes] = linked.map((program) => finish(gl, program));
  return { solid, dots, beam, sparks, motes };
}

export type Programs = Awaited<ReturnType<typeof createPrograms>>;
