import { type Camera, BufferAttribute, BufferGeometry, GLSL3, HalfFloatType, type IUniform, Matrix4, Mesh, NearestFilter, RawShaderMaterial, Scene, type Texture, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { GRAIN, LOOSE, SHARPER } from '../render/shading';
import { type BloomEffect, type Effect, type VignetteEffect } from 'postprocessing';
import type { Composer } from './Effects';
import { BLOOM, VIGNETTE } from './look';
import { BIAS, HELD, LAST, MID, MIX, NEAR } from './upscaleWeights';

const STEPS = 32;
const MOST_KEPT = '32.0';
const CUT_METRES = 3;
const BURST = 4;
const GRAIN_STEP = 5.588238;

const VERTEX = `
in vec3 position;
void main() { gl_Position = vec4(position, 1.0); }
`;

const HEAD = `
precision highp float;
precision highp int;
`;

const fixed = (value: number) => value.toFixed(4);

function times(weights: number[], stride: number, rows: number, from: number, columns: number[]): string {
  const cells = columns.flatMap((column) => Array.from({ length: rows }, (_, row) => fixed(weights[(from + row) * stride + column])));
  return `mat${columns.length}x${rows}(${cells.join()})`;
}

const HIDDEN = ['p', 'q'];
const halves = [0, 4];
const four = (from: number) => [from, from + 1, from + 2, from + 3];

const look = (x: number, y: number) => {
  const taps = [0, 1, 2].map((channel) => channel * 9 + (y + 1) * 3 + x + 1);
  return `  side = clamp(at + ivec2(${x}, ${y}), ivec2(0), last);
  depth = texelFetch(depths, side, 0).r;
  if (depth < nearest) { nearest = depth; shift = vec2(${x}, ${y}); }
  c = sqrt(clamp(texelFetch(frame, side, 0).rgb, 0.0, 1.0));
  low9 = min(low9, c);
  high9 = max(high9, c);
${HIDDEN.map((name, i) => `  ${name} += ${times(NEAR, 27, 4, halves[i], taps)} * c;`).join('\n')}`;
};

const bias = (values: number[], from: number, count: number) => `vec${count}(${values.slice(from, from + count).map(fixed).join()})`;

const LOOK = `${HEAD}
uniform sampler2D frame;
uniform highp sampler2D depths;
uniform sampler2D older;
uniform sampler2D past;
uniform mat4 back;
uniform vec2 lens;
uniform vec2 jitter;
uniform vec2 low;
uniform vec2 full;
uniform float kept;
layout(location = 0) out vec4 motion;
layout(location = 1) out vec4 now;
layout(location = 2) out vec4 least;
layout(location = 3) out vec4 most;

float away(float depth) { return lens.x / (depth * 2.0 - 1.0 + lens.y); }

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  ivec2 last = ivec2(low) - 1;
  ivec2 side;
  vec3 c;
  float depth;
  float own = texelFetch(depths, at, 0).r;
  float nearest = own;
  vec2 shift = vec2(0.0);
  vec3 low9 = vec3(1.0);
  vec3 high9 = vec3(0.0);
  vec4 p = ${bias(BIAS.near, 0, 4)};
  vec4 q = ${bias(BIAS.near, 4, 4)};
${[-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => look(x, y))).join('\n')}
  if (away(nearest) >= 0.9 * away(own)) { nearest = own; shift = vec2(0.0); }
  vec2 place = (gl_FragCoord.xy + shift + jitter) / low * 2.0 - 1.0;
  vec4 there = back * vec4(place, nearest * 2.0 - 1.0, 1.0);
  there.xyz /= there.w;
  vec2 moved = clamp((there.xy - place) * 0.5, -4.0, 4.0);
  vec2 from = gl_FragCoord.xy / low + moved;
  float inside = all(greaterThan(from, vec2(0.0))) && all(lessThan(from, vec2(1.0))) ? kept : 0.0;
  float expected = away(there.z * 0.5 + 0.5);
  float gone = kept * clamp((abs(expected - texture(older, from).z) / max(abs(expected), 0.05) - 0.02) * 8.0, 0.0, 1.0);
  vec4 held = texture(past, from);
  held.a *= inside;
  vec3 off = abs(held.rgb - clamp(held.rgb, low9, high9));
  vec2 signs = vec2(gone, min(4.0 * max(off.r, max(off.g, off.b)), 1.0));
${HIDDEN.map((name, i) => `  ${name} = clamp(${name} + ${times(HELD, 6, 4, halves[i], four(0))} * held + ${times(HELD, 6, 4, halves[i], [4, 5])} * signs, 0.0, 1.0);`).join('\n')}
${HIDDEN.map((name, i) => `  vec4 ${name}2 = clamp(${bias(BIAS.mid, halves[i], 4)} + ${times(MID, 8, 4, halves[i], four(0))} * p + ${times(MID, 8, 4, halves[i], four(4))} * q, 0.0, 1.0);`).join('\n')}
  vec3 gates = clamp(${bias(BIAS.last, 0, 3)} + ${times(LAST, 8, 3, 0, four(0))} * p2 + ${times(LAST, 8, 3, 0, four(4))} * q2, 0.0, 1.0);
  motion = vec4(moved * full, away(nearest), gates.x);
  now = vec4(sqrt(clamp(texelFetch(frame, at, 0).rgb, 0.0, 1.0)), 1.0);
  least = vec4(low9, gates.y);
  most = vec4(high9, gates.z);
}
`;

const GATHER = `${HEAD}
uniform sampler2D now;
uniform sampler2D least;
uniform sampler2D most;
uniform sampler2D motion;
uniform sampler2D past;
uniform vec2 jitter;
uniform vec2 low;
uniform vec2 full;
uniform float kept;
out vec4 color;

vec4 sharp(vec2 at) {
  vec2 centre = floor(at - 0.5) + 0.5;
  vec2 f = at - centre;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 middle = (centre + w2 / w12) / full;
  vec2 low4 = (centre - 1.0) / full;
  vec2 high4 = (centre + 2.0) / full;
  vec3 up = vec3(middle.x, low4.y, w12.x * w0.y);
  vec3 left = vec3(low4.x, middle.y, w0.x * w12.y);
  vec3 mid = vec3(middle, w12.x * w12.y);
  vec3 right = vec3(high4.x, middle.y, w3.x * w12.y);
  vec3 down = vec3(middle.x, high4.y, w12.x * w3.y);
  vec4 sum = texture(past, up.xy) * up.z + texture(past, left.xy) * left.z + texture(past, mid.xy) * mid.z + texture(past, right.xy) * right.z + texture(past, down.xy) * down.z;
  return sum / (up.z + left.z + mid.z + right.z + down.z);
}

void main() {
  vec2 ratio = full / low;
  vec2 at = gl_FragCoord.xy / ratio;
  ivec2 last = ivec2(low) - 1;
  ivec2 cell = clamp(ivec2(floor(at - jitter)), ivec2(0), last);
  vec4 low9 = texelFetch(least, cell, 0);
  vec4 high9 = texelFetch(most, cell, 0);
  float slack = low9.a * low9.a;
  vec4 way = texture(motion, (at - jitter) / low);
  vec2 from = gl_FragCoord.xy + way.xy;
  float inside = step(0.0, from.x) * step(from.x, full.x) * step(0.0, from.y) * step(from.y, full.y);
  vec4 held = sharp(from);
  float count = clamp(held.a, 0.0, 1.0) * ${MOST_KEPT} * inside * way.w * kept;
  float sure = min(count / 8.0, 1.0);
  float beta = ${fixed(MIX.spread)} * (0.25 + 1.5 * high9.a) + ${fixed(MIX.spreadSure)} * sure;
  vec2 corner = floor(at - jitter - 0.5);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  float closest = 100.0;
  for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    vec2 spot = corner + vec2(x, y);
    vec2 apart = (spot + 0.5 + jitter) * ratio - gl_FragCoord.xy;
    float square = dot(apart, apart);
    float weight = exp(-beta * square);
    sum += texelFetch(now, clamp(ivec2(spot), ivec2(0), last), 0).rgb * weight;
    total += weight;
    closest = min(closest, square);
  }
  float fresh = exp(-(${fixed(MIX.reach)} + ${fixed(MIX.reachSure)} * sure) * closest);
  vec3 kind = clamp(held.rgb, low9.rgb - slack, high9.rgb + slack);
  vec3 mixed = (count * kind + fresh * sum / max(total, 1e-6)) / (count + fresh + 1e-4);
  color = vec4(clamp(mixed, 0.0, 1.0), min((count + fresh) / ${MOST_KEPT}, 1.0));
}
`;

const SHOW = `${HEAD}
uniform sampler2D past;
uniform vec2 full;
out vec4 color;
void main() {
  vec3 c = texelFetch(past, ivec2(gl_FragCoord.xy), 0).rgb;
  c *= c;
  c *= smoothstep(0.8, ${fixed(VIGNETTE.offset * 0.799)}, distance(gl_FragCoord.xy / full, vec2(0.5)) * ${fixed(VIGNETTE.darkness + VIGNETTE.offset)});
  color = vec4(mix(1.055 * pow(max(c, 1e-7), vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308))), 1.0);
}
`;

const halton = (index: number, base: number) => {
  let result = 0;
  for (let part = 1 / base, i = index; i > 0; i = Math.floor(i / base), part /= base) result += part * (i % base);
  return result;
};

function lookTarget() {
  const made = new WebGLRenderTarget(1, 1, { count: 4, type: HalfFloatType, depthBuffer: false });
  for (const texture of made.textures.slice(1)) {
    texture.type = UnsignedByteType;
    texture.minFilter = texture.magFilter = NearestFilter;
  }
  return made;
}

const pastTarget = () => new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });

class Upscaler {
  private readonly low = new Vector2(1, 1);
  private readonly full = new Vector2(1, 1);
  private readonly jitter = new Vector2();
  private readonly lens = new Vector2();
  private readonly back = new Matrix4();
  private readonly seen = new Matrix4();
  private readonly eye = new Vector3();
  private readonly spot = new Vector3();
  private readonly plain = new Matrix4();
  private readonly kept = { value: 0 };
  private looks = [lookTarget(), lookTarget()];
  private pasts = [pastTarget(), pastTarget()];
  private readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;
  private readonly scene = new Scene();
  private readonly passes: Record<'look' | 'gather' | 'show', RawShaderMaterial>;
  private step = 0;
  private burst = false;

  constructor() {
    const triangle = new BufferGeometry();
    triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const shared: Record<string, IUniform> = {
      low: { value: this.low },
      full: { value: this.full },
      jitter: { value: this.jitter },
      lens: { value: this.lens },
      back: { value: this.back },
      kept: this.kept,
    };
    const pass = (fragmentShader: string, textures: string[]) =>
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader: VERTEX,
        fragmentShader,
        uniforms: { ...shared, ...Object.fromEntries(textures.map((name) => [name, { value: null }])) },
        depthTest: false,
        depthWrite: false,
      });
    this.passes = {
      look: pass(LOOK, ['frame', 'depths', 'older', 'past']),
      gather: pass(GATHER, ['now', 'least', 'most', 'motion', 'past']),
      show: pass(SHOW, ['past']),
    };
    this.mesh = new Mesh(triangle, this.passes.show);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  private run(gl: WebGLRenderer, camera: Camera, name: keyof Upscaler['passes'], into: WebGLRenderTarget | null, textures: Record<string, Texture>) {
    const material = this.passes[name];
    for (const [key, texture] of Object.entries(textures)) material.uniforms[key].value = texture;
    this.mesh.material = material;
    const { autoClear } = gl;
    gl.autoClear = false;
    gl.setRenderTarget(into);
    gl.render(this.scene, camera);
    gl.autoClear = autoClear;
  }

  forget() {
    this.kept.value = 0;
  }

  draw(gl: WebGLRenderer, composer: Composer, camera: Camera, ratio: number, render: () => void) {
    const depths = (composer as unknown as { depthRenderTarget: WebGLRenderTarget }).depthRenderTarget;
    this.fit(gl, composer, depths, ratio);
    camera.updateMatrixWorld();
    camera.getWorldPosition(this.spot);
    if (this.spot.distanceTo(this.eye) > CUT_METRES) this.forget();
    this.eye.copy(this.spot);
    this.burst = !this.kept.value && !this.burst;
    for (let left = this.burst ? BURST : 1; left > 0; left--) this.add(gl, composer, depths, camera, render);
    this.run(gl, camera, 'show', null, { past: this.pasts[1].texture });
  }

  private fit(gl: WebGLRenderer, composer: Composer, depths: WebGLRenderTarget, ratio: number) {
    const { width, height } = gl.getDrawingBufferSize(new Vector2());
    const x = Math.round(width / ratio);
    const y = Math.round(height / ratio);
    if (this.full.x !== width || this.full.y !== height || this.low.x !== x || this.low.y !== y) {
      this.full.set(width, height);
      this.low.set(x, y);
      this.looks.forEach((each) => each.setSize(x, y));
      this.pasts.forEach((each) => each.setSize(width, height));
      this.forget();
    }
    if (composer.inputBuffer.width === x && composer.inputBuffer.height === y) return;
    [composer.inputBuffer, composer.outputBuffer, depths].forEach((buffer) => buffer.setSize(x, y));
    composer.passes.forEach((each) => each.setSize(x, y));
  }

  private add(gl: WebGLRenderer, composer: Composer, depths: WebGLRenderTarget, camera: Camera, render: () => void) {
    const { projectionMatrix, projectionMatrixInverse } = camera;
    this.plain.copy(projectionMatrix);
    const view = new Matrix4().multiplyMatrices(projectionMatrix, camera.matrixWorldInverse);
    this.back.copy(this.kept.value ? this.seen : view).multiply(view.clone().invert());
    this.seen.copy(view);
    this.lens.set(projectionMatrix.elements[14], projectionMatrix.elements[10]);

    this.step = (this.step + 1) % (STEPS * 2);
    const turn = (this.step % STEPS) + 1;
    this.jitter.set(halton(turn, 2) - 0.5, halton(turn, 3) - 0.5);
    projectionMatrix.elements[8] += (2 * this.jitter.x) / this.low.x;
    projectionMatrix.elements[9] += (2 * this.jitter.y) / this.low.y;
    projectionMatrixInverse.copy(projectionMatrix).invert();
    GRAIN.value = GRAIN_STEP * this.step;
    SHARPER.value = Math.log2(this.low.x / this.full.x);
    LOOSE.value = 1;
    composer.passes.at(-1)!.renderToScreen = false;
    render();
    GRAIN.value = SHARPER.value = LOOSE.value = 0;
    projectionMatrix.copy(this.plain);
    projectionMatrixInverse.copy(projectionMatrix).invert();

    const swaps = composer.passes.filter((each) => each.enabled && each.needsSwap).length;
    const frame = (swaps % 2 ? composer.outputBuffer : composer.inputBuffer).texture;
    const [look, older] = this.looks;
    const [next, past] = this.pasts;
    const [motion, now, least, most] = look.textures;
    this.run(gl, camera, 'look', look, { frame, depths: depths.depthTexture!, older: older.texture, past: past.texture });
    this.run(gl, camera, 'gather', next, { now, least, most, motion, past: past.texture });
    this.looks.reverse();
    this.pasts.reverse();
    this.kept.value = 1;
  }

  rest() {
    [...this.looks, ...this.pasts].forEach((each) => each.dispose());
  }

  dispose() {
    this.rest();
    Object.values(this.passes).forEach((each) => each.dispose());
    this.mesh.geometry.dispose();
  }
}

type Blur = BloomEffect['mipmapBlurPass'] & Record<'downsamplingMipmaps' | 'upsamplingMipmaps', WebGLRenderTarget[]>;

let upscaler: Upscaler | null = null;
let drawing = false;

function setLevels(blur: Blur, levels: number) {
  blur.dispose = () => [...blur.downsamplingMipmaps, ...blur.upsamplingMipmaps].forEach((each) => each.dispose());
  blur.levels = levels;
  delete (blur as Partial<Blur>).dispose;
}

function tune(composer: Composer, ratio: number, vignette: number) {
  const finer = Math.log2(ratio);
  for (const pass of composer.passes) {
    for (const effect of (pass as { effects?: Effect[] }).effects ?? []) {
      if (effect.name === 'VignetteEffect') (effect as VignetteEffect).darkness = vignette;
      if (effect.name !== 'BloomEffect') continue;
      const bloom = effect as BloomEffect;
      bloom.intensity = BLOOM.intensity * BLOOM.radius ** finer;
      setLevels(bloom.mipmapBlurPass as Blur, BLOOM.levels - Math.round(finer));
    }
  }
}

export function drawUpscaled(gl: WebGLRenderer, composer: Composer, camera: Camera, ratio: number, render: () => void) {
  upscaler ??= new Upscaler();
  if (!drawing) {
    composer.multisampling = 0;
    tune(composer, ratio, -VIGNETTE.offset);
    upscaler.forget();
  }
  drawing = true;
  upscaler.draw(gl, composer, camera, ratio, render);
}

export function dropUpscaler() {
  upscaler?.dispose();
  upscaler = null;
  drawing = false;
}

export function leaveUpscaling(composer: Composer, samples: number) {
  if (!drawing) return;
  drawing = false;
  upscaler?.rest();
  composer.multisampling = samples;
  composer.passes.at(-1)!.renderToScreen = true;
  tune(composer, 1, VIGNETTE.darkness);
}
