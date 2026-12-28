import { useSyncExternalStore } from 'react';
import { BufferAttribute, BufferGeometry, type Camera, CustomBlending, GLSL3, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, RawShaderMaterial, Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Composer } from './Effects';
import { allowUpscaling } from './upscaling';

const DELAY = 0.2;
const SECONDS = 1.5;
const WIDEST = 720;
const GROWTH = 3.1;

const VERTEX = `
in vec3 position;
void main() { gl_Position = vec4(position, 1.0); }
`;

const FRAGMENT = `
precision highp float;
precision highp int;
uniform highp sampler2D depths;
uniform mat4 unproject;
uniform vec3 eye;
uniform vec3 origin;
uniform vec2 size;
uniform float spread;
uniform float radius;
out vec4 color;

const vec3 DARK = vec3(0.051, 0.039, 0.047);
const vec3 PALE = vec3(0.93, 0.88, 0.89);
const vec3 RED = vec3(1.0, 0.133, 0.278);

float depthAt(ivec2 at) { return texelFetch(depths, at, 0).r; }

vec3 placeOf(ivec2 at, float depth) {
  vec4 p = unproject * vec4((vec2(at) + 0.5) / size * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

vec3 placeAt(ivec2 at) { return placeOf(at, depthAt(at)); }

float random(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }

vec3 shorter(vec3 a, vec3 b) { return dot(a, a) < dot(b, b) ? a : b; }

void main() {
  ivec2 at = clamp(ivec2(gl_FragCoord.xy), ivec2(1), ivec2(size) - 2);
  float depth = depthAt(at);
  vec3 p = placeOf(at, depth);
  float far = distance(p, eye);
  float behind;
  float edge = 0.0;
  float light = 0.0;
  if (depth >= 1.0) {
    vec3 ray = normalize(p - eye);
    behind = radius - 330.0 - 260.0 * max(0.0, ray.y) - 14.0 * random(floor(ray * 90.0));
  } else {
    vec3 left = p - placeAt(at - ivec2(1, 0));
    vec3 right = placeAt(at + ivec2(1, 0)) - p;
    vec3 below = p - placeAt(at - ivec2(0, 1));
    vec3 above = placeAt(at + ivec2(0, 1)) - p;
    vec3 normal = normalize(cross(shorter(left, right), shorter(below, above)));
    vec3 flat3 = step(0.94, abs(normal));
    float texel = far * spread;
    vec3 near = abs(fract(p + 0.5) - 0.5);
    vec3 lines = (1.0 - smoothstep(texel * 0.4, texel * 1.5, near)) * (1.0 - flat3);
    float square = step(0.5, flat3.x + flat3.y + flat3.z);
    edge = max(lines.x, max(lines.y, lines.z)) * square * (1.0 - smoothstep(0.03, 0.16, texel)) * 0.42;
    float bend = max(length(right - left), length(above - below));
    edge = max(edge, smoothstep(1.4, 5.0, bend / max(texel, 0.002)) * 0.95);
    edge *= exp(-far / 260.0);
    light = 0.5 + 0.5 * dot(normal, vec3(0.35, 0.8, 0.45));
    vec3 block = floor(p - normal * 0.05);
    float reach = distance(block + 0.5, origin);
    behind = radius - reach + (random(block) - 0.5) * min(7.0, 1.0 + reach * 0.08);
  }
  float width = 2.2 + radius * 0.12;
  float veil = 1.0 - smoothstep(0.0, width, behind);
  float ring = behind < 0.0 ? exp(behind / (width * 0.22)) : exp(-behind / (width * 0.6));
  ring *= smoothstep(0.0, 1.5, radius);
  vec3 shape = DARK * (0.55 + 0.9 * light) + PALE * edge;
  color = vec4(shape * veil + RED * ring * (0.6 + 1.2 * edge + 0.5 * light), veil);
}
`;

type Phase = 'dark' | 'opening' | 'open';

let phase: Phase = 'dark';
let startedAt = 0;
let overlay: { scene: Scene; material: RawShaderMaterial } | null = null;
const listeners = new Set<() => void>();

function enter(next: Phase) {
  phase = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useOpening = () => useSyncExternalStore<Phase>(subscribe, () => phase, () => 'dark');

export function resetOpening() {
  phase = 'dark';
}

export function startOpening() {
  if (phase !== 'dark') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  startedAt = performance.now();
  enter('opening');
}

function finish() {
  overlay?.material.dispose();
  overlay = null;
  enter('open');
  setTimeout(allowUpscaling);
}

function createOverlay() {
  const triangle = new BufferGeometry();
  triangle.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      depths: { value: null },
      unproject: { value: new Matrix4() },
      eye: { value: new Vector3() },
      origin: { value: new Vector3() },
      size: { value: new Vector2() },
      spread: { value: 0 },
      radius: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const mesh = new Mesh(triangle, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  return { scene, material };
}

export function drawOpening(gl: WebGLRenderer, composer: Composer, camera: Camera) {
  if (phase === 'open') return;
  const seconds = phase === 'opening' ? (performance.now() - startedAt) / 1000 - DELAY : 0;
  if (seconds > SECONDS) return finish();
  overlay ??= createOverlay();
  const { depths, unproject, eye, origin, size, spread, radius } = overlay.material.uniforms;
  depths.value = composer.passes.map((pass) => pass.getDepthTexture()).find(Boolean);
  unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  eye.value.setFromMatrixPosition(camera.matrixWorld);
  if (seconds <= 0) origin.value.copy(eye.value);
  gl.getDrawingBufferSize(size.value);
  spread.value = 2 / (camera.projectionMatrix.elements[5] * size.value.y);
  radius.value = WIDEST * Math.max(0, seconds / SECONDS) ** GROWTH;
  const { autoClear } = gl;
  gl.autoClear = false;
  gl.setRenderTarget(null);
  gl.render(overlay.scene, camera);
  gl.autoClear = autoClear;
}
