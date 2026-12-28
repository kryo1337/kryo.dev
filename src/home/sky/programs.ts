import { FULL_SHADE, ORIGIN, PLAIN_LIGHT, TEXELS, UNIT } from './format';

const RANDOM = `
uint mixBits(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
float random(uint seed) { return float(mixBits(seed)) / 4294967296.0; }
`;

const WORLD = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in uvec3 place;
layout(location = 1) in uvec4 face;
layout(location = 2) in uvec2 look;
uniform mat4 view;
uniform vec3 eye;
uniform float focal;
uniform float time;
uniform float landed;
uniform float reach;
uniform float detail;
${RANDOM}
const vec3 ORIGIN = vec3(${ORIGIN.map((v) => v.toFixed(1)).join(', ')});

vec3 corner() { return vec3(place) / ${UNIT.toFixed(1)} - ORIGIN; }
uint blockSeed() { uvec3 cell = place >> 4u; return cell.x + cell.z * 512u + cell.y * 300007u; }

vec3 across(vec2 at) {
  vec2 size = at * vec2(face.zw) / ${UNIT.toFixed(1)};
  int axis = int(face.x) >> 1;
  return axis == 0 ? vec3(0.0, size.y, size.x) : axis == 1 ? vec3(size.x, 0.0, size.y) : vec3(size, 0.0);
}

bool turnedAway(vec3 p) {
  int axis = int(face.x) >> 1;
  float side = eye[axis] - p[axis];
  return (face.x & 1u) == 0u ? side <= 0.0 : side >= 0.0;
}

float landing(vec3 p, float seed) {
  float far = distance(p.xz, eye.xz);
  float edge = clamp((reach - far - seed * 38.0) / 6.0, 0.0, 1.0);
  float opening = clamp((landed - 0.15 - far / 95.0 - seed * 0.6) / 0.7, 0.0, 1.0);
  return min(edge, opening);
}

float overshoot(float k) { float q = k - 1.0; return 1.0 + 2.7 * q * q * q + 1.7 * q * q; }
`;

const SOLID_VERTEX = `${WORLD}
void main() {
  uint kind = look.x & 3u;
  vec3 p = corner();
  float seed = random(blockSeed());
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
flat out vec3 ink;
flat out float radius;

void hide() { gl_Position = vec4(3.0); gl_PointSize = 1.0; ink = vec3(0.0); radius = 0.5; }

void main() {
  uint kind = look.x & 3u;
  vec3 base = corner();
  float seed = random(blockSeed());
  float k = landing(base, seed);
  if (k <= 0.0) { hide(); return; }
  if (turnedAway(base)) { hide(); return; }
  uint quad = place.x + place.y * 6151u + place.z * 92821u + face.x * 7u;
  uint id = quad * 256u + uint(gl_VertexID);
  float area = float(face.z * face.w) / 256.0;
  if (random(id + 31u) > min(1.0, area * (kind == 2u ? 3.2 : 1.6))) { hide(); return; }
  float spread = gl_VertexID < 9 ? 0.35 / 3.0 : 0.5 / 15.0;
  vec2 at = slot + (vec2(random(id), random(id + 7777777u)) - 0.5) * spread;
  vec3 p = base + across(at);
  float far = distance(p, eye);
  float side = focal / far;
  float wanted = side * side * detail / 9.0;
  float count = clamp(wanted > 9.0 ? 9.0 * pow(wanted / 9.0, 0.65) : wanted, 1.0, 225.0);
  float part = clamp(count - float(gl_VertexID) - random(quad) + 0.5, 0.0, 1.0);
  if (part <= 0.0) { hide(); return; }

  int dir = int(face.x);
  int axis = dir >> 1;
  vec2 spotOn = axis == 0 ? p.zy : axis == 1 ? p.xz : p.xy;
  float texel = textureLod(textures, vec3(spotOn, float(face.y)), log2(${TEXELS.toFixed(1)} / sqrt(max(count, 1.0)))).r;
  float bright = pow(texel, 0.8) * float(look.x >> 2u) / ${FULL_SHADE.toFixed(1)};
  float sun = dir == 2 ? 0.62 : dir == 1 ? 1.1 : dir == 5 ? 0.84 : dir == 4 ? 0.5 : dir == 0 ? 0.46 : 0.3;
  float light = bright * sun * (dir == 2 || dir == 3 ? 1.0 : mix(0.65, 1.2, at.y)) * (0.65 + 0.7 * random(id + 99u)) * float(look.y) / ${PLAIN_LIGHT.toFixed(1)};
  if (kind == 1u) light = 0.1 + 0.9 * pow(0.5 + 0.5 * sin(p.x * 0.6 + p.z * 0.35 - time * 1.6 + 4.0 * random(id)), 6.0);
  if (kind == 2u) light *= 0.8;

  p.y -= (1.0 - overshoot(k)) * 20.0;
  p += (vec3(random(id + 11u), random(id + 12u), random(id + 13u)) - 0.5) * 8.0 * (1.0 - k) * (1.0 - k);
  light += 0.95 * smoothstep(0.2, 0.75, k) * (1.0 - smoothstep(0.75, 1.0, k));
  float hot = 1.0 - smoothstep(0.85, 1.0, k);

  float size = clamp(side * 0.205, 1.6, 3.6) + clamp((side - 40.0) * 0.02, 0.0, 1.6);
  float fog = exp(-pow(far / 430.0, 2.5)) * smoothstep(3.0, 14.0, far);
  gl_Position = view * vec4(p, 1.0);
  gl_PointSize = size + 1.0;
  radius = size * 0.5;
  vec3 middle = mix(vec3(0.80, 0.785, 0.75), vec3(1.0, 0.105, 0.205), hot);
  vec3 bone = mix(vec3(1.0, 0.99, 0.96), vec3(1.0, 0.42, 0.40), hot);
  float level = clamp(light * 1.25, 0.0, 2.0);
  ink = (level < 1.0 ? middle * level : mix(middle, bone, (level - 1.0) * 0.75)) * fog * part;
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
  const linked = [link(gl, SOLID_VERTEX, SOLID_FRAGMENT), link(gl, DOT_VERTEX, DOT_FRAGMENT)];
  const pending = () => parallel && !gl.isContextLost() && linked.some((program) => !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR));
  while (pending()) await new Promise((resolve) => setTimeout(resolve, 20));
  const [solid, dots] = linked.map((program) => finish(gl, program));
  return { solid, dots };
}

export type Programs = Awaited<ReturnType<typeof createPrograms>>;
