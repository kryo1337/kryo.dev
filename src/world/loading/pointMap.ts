import { CHUNKS } from '../map/size';

export const CHUNK_CELLS = 10;
export const MAP_CELLS = CHUNKS * CHUNK_CELLS;

const FRAME_MS = 1000 / 60 - 1;
const FIELDS = 4;
const SETTLES = 2.2;

const VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D chunks;
uniform sampler2D relief;
uniform float time;
uniform float still;
uniform vec2 room;
uniform vec4 box;
flat out vec3 ink;

uint mixBits(uint x) { x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u; return x; }
float random(uint seed) { return float(mixBits(seed)) / 4294967296.0; }

void main() {
  ivec2 cell = ivec2(gl_VertexID / ${MAP_CELLS}, gl_VertexID % ${MAP_CELLS});
  vec4 chunk = texelFetch(chunks, cell / ${CHUNK_CELLS}, 0);
  uint id = uint(gl_VertexID) * 4u;
  vec4 seed = vec4(random(id), random(id + 1u), random(id + 2u), random(id + 3u));
  float since = time - chunk.x - seed.z * 0.5;
  float flown = still > 0.5 ? step(0.0, since) : clamp(since / 0.75, 0.0, 1.0);
  float eased = 1.0 - pow(1.0 - flown, 3.0);
  vec2 fall = vec2(-0.006 + 0.004 * sin(time * 0.5 + seed.w * 40.0), 0.008 + 0.014 * seed.z) * time * (1.0 - still);
  vec2 loose = (fract(seed.xy + fall) * 1.1 - 0.05) * room;
  vec2 home = box.xy + (vec2(cell) + 0.5 + (seed.yw - 0.5) * 0.9) * box.z / ${MAP_CELLS.toFixed(1)};
  vec2 path = home - loose;
  vec2 bend = vec2(-path.y, path.x) * (seed.w - 0.5) * 0.7 * sin(eased * 3.14159);
  vec2 at = loose + path * eased + bend;
  float shape = texelFetch(relief, cell, 0).r;
  float hit = exp(-max(0.0, since - 0.7) * 3.2) * step(1.0, flown);
  float again = time - chunk.z - seed.z * 0.2;
  float wave = step(0.0, again) * exp(-max(0.0, again) * 4.5) * 0.8;
  vec3 dust = vec3(0.86, 0.82, 0.84) * (0.12 + 0.3 * seed.w) * step(0.62, seed.z);
  shape = seed.x < 0.35 + shape * 1.6 ? shape : 0.0;
  vec3 landed = vec3(1.0, 0.95, 0.96) * min(1.0, shape * mix(0.7, 1.7, chunk.y / 3.0));
  vec3 hot = vec3(1.0, 0.133, 0.278) * (0.35 + 0.65 * shape);
  ink = mix(mix(dust, hot, min(1.0, flown * 3.0)), mix(landed, hot, max(hit, wave)), step(1.0, flown));
  bool shown = dot(ink, vec3(1.0)) > 0.02;
  gl_Position = shown ? vec4(at / room * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = mix(box.w, max(box.w, floor(box.z / ${MAP_CELLS.toFixed(1)})), step(1.0, flown));
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
flat in vec3 ink;
out vec4 color;
void main() { color = vec4(ink, 1.0); }`;

export interface PointMap {
  canvas: HTMLCanvasElement;
  place: (box: DOMRect) => void;
  land: (chunk: number, step: number, shape?: Uint8Array) => void;
  stop: () => void;
}

function build(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

function texture(gl: WebGL2RenderingContext, unit: number, upload: () => void) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  upload();
}

function createPointMap(): PointMap | null {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false });
  if (!gl) return null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const program = build(gl);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [timeAt, stillAt, roomAt, boxAt] = ['time', 'still', 'room', 'box'].map(at);
  const chunks = new Float32Array(CHUNKS * CHUNKS * FIELDS).fill(1e6);
  const relief = new Uint8Array(MAP_CELLS * MAP_CELLS);
  let box = new DOMRect();
  let changed = true;
  let frame = 0;
  let before = 0;
  let loose = CHUNKS * CHUNKS;
  let moving = 0;

  for (let i = 0; i < chunks.length; i += FIELDS) chunks[i + 1] = 0;
  gl.useProgram(program);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.clearColor(13 / 255, 10 / 255, 12 / 255, 1);
  texture(gl, 0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, CHUNKS, CHUNKS, 0, gl.RGBA, gl.FLOAT, chunks));
  texture(gl, 1, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, MAP_CELLS, MAP_CELLS, 0, gl.RED, gl.UNSIGNED_BYTE, relief));
  gl.uniform1i(at('chunks'), 0);
  gl.uniform1i(at('relief'), 1);

  function upload() {
    if (!changed) return;
    changed = false;
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, CHUNKS, CHUNKS, gl!.RGBA, gl!.FLOAT, chunks);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.texSubImage2D(gl!.TEXTURE_2D, 0, 0, 0, MAP_CELLS, MAP_CELLS, gl!.RED, gl!.UNSIGNED_BYTE, relief);
  }

  const wake = () => {
    moving = performance.now() / 1000 + SETTLES;
  };

  function fit() {
    const ratio = Math.min(2, devicePixelRatio);
    const [width, height] = [Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio)];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      wake();
    }
    return ratio;
  }

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - before < FRAME_MS || !canvas.isConnected) return;
    before = now;
    const ratio = fit();
    if (!loose && now / 1000 > moving) return;
    upload();
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.uniform1f(timeAt, now / 1000);
    gl!.uniform1f(stillAt, Number(still));
    gl!.uniform2f(roomAt, canvas.width, canvas.height);
    gl!.uniform4f(boxAt, box.x * ratio, box.y * ratio, box.width * ratio, Math.max(1, Math.round(ratio)));
    gl!.drawArrays(gl!.POINTS, 0, MAP_CELLS * MAP_CELLS);
  }
  frame = requestAnimationFrame(draw);

  return {
    canvas,
    place(next) {
      box = next;
      wake();
    },
    land(chunk, step, shape) {
      const now = performance.now() / 1000;
      const [cx, cz] = [Math.floor(chunk / CHUNKS), chunk % CHUNKS];
      const i = (cz * CHUNKS + cx) * FIELDS;
      if (!chunks[i + 1]) {
        chunks[i] = now;
        loose--;
      }
      chunks[i + 1] = step;
      chunks[i + 2] = step > 1 ? now : 1e6;
      wake();
      changed = true;
      if (!shape) return;
      for (let row = 0; row < CHUNK_CELLS; row++) {
        relief.set(shape.subarray(row * CHUNK_CELLS, (row + 1) * CHUNK_CELLS), (cz * CHUNK_CELLS + row) * MAP_CELLS + cx * CHUNK_CELLS);
      }
    },
    stop() {
      cancelAnimationFrame(frame);
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

let open: PointMap | null = null;

export const openPointMap = () => (open ??= createPointMap());

export function closePointMap() {
  open?.stop();
  open = null;
}
