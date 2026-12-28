import { createCamera, DRAWN, orbitHeights, type View, viewOf } from './camera';
import { CHUNK, CHUNKS, type Cloud, FACES, ORIGIN, QUAD_BYTES, TEXELS, UNIT } from './format';
import type { Program, Programs } from './programs';
import { MOST_DOTS, spreadSlots } from './slots';

const MAX_PIXELS = 3.7e6;
const MARGIN = 9;
const ALL_LANDED = 8;
const FULL_FACE = 9;
const NEAR_POWER = 0.65;
const BACKGROUND = [13 / 255, 10 / 255, 12 / 255] as const;

type Run = [start: number, count: number];
type Batch = [...Run, dots: number];

export interface Sky {
  resize: (width: number, height: number, ratio: number) => void;
  draw: (dt: number) => void;
  land: () => void;
  scroll: number;
  detail: number;
}

const approach = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
const beyond = (distance: number, half: number) => Math.max(0, Math.abs(distance) - half);

export function createSky(gl: WebGL2RenderingContext, { solid, dots }: Programs, { quads, starts, spans, tops, textures }: Cloud): Sky {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, quads, gl.STATIC_DRAW);
  const slots = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, slots);
  gl.bufferData(gl.ARRAY_BUFFER, spreadSlots(), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, TEXELS, TEXELS, textures.length / TEXELS ** 2, 0, gl.RED, gl.UNSIGNED_BYTE, textures);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  const layouts = new Map<number, WebGLVertexArrayObject>();
  const camera = createCamera(orbitHeights(tops));
  const canvas = gl.canvas;
  let time = 0;
  let landed = 0;
  let scrolled = 0;

  function layoutAt(start: number) {
    let layout = layouts.get(start);
    if (layout) return layout;
    layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [index, size, type, offset] of [
      [0, 3, gl.UNSIGNED_SHORT, 0],
      [1, 4, gl.UNSIGNED_BYTE, 6],
      [2, 2, gl.UNSIGNED_BYTE, 10],
    ]) {
      gl.enableVertexAttribArray(index);
      gl.vertexAttribIPointer(index, size, type, QUAD_BYTES, start * QUAD_BYTES + offset);
      gl.vertexAttribDivisor(index, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, slots);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
    layouts.set(start, layout);
    return layout;
  }

  function runsOf(chunk: number, eye: readonly number[]): Run[] {
    const x = Math.floor(chunk / CHUNKS) * CHUNK - ORIGIN[0];
    const z = (chunk % CHUNKS) * CHUNK - ORIGIN[2];
    const low = spans[chunk * 2] / UNIT - ORIGIN[1];
    const high = spans[chunk * 2 + 1] / UNIT - ORIGIN[1];
    const facing = [eye[0] > x - MARGIN, eye[0] < x + CHUNK + MARGIN, eye[1] > low - MARGIN, eye[1] < high + MARGIN, eye[2] > z - MARGIN, eye[2] < z + CHUNK + MARGIN];
    const runs: Run[] = [];
    for (let face = 0; face < FACES; face++) {
      const start = starts[chunk * FACES + face];
      const count = starts[chunk * FACES + face + 1] - start;
      if (!count || !facing[face]) continue;
      const last = runs[runs.length - 1];
      if (last && last[0] + last[1] === start) last[1] += count;
      else runs.push([start, count]);
    }
    return runs;
  }

  function batchesFor({ eye, forward, focal, shift }: View, pixels: number, reach: number): Batch[] {
    const batches: Batch[] = [];
    const half = Math.atan((1 + Math.abs(shift[0])) / focal[0]) + 0.05;
    const level = Math.hypot(forward[0], forward[2]);
    for (let chunk = 0; chunk < CHUNKS * CHUNKS; chunk++) {
      const dx = (Math.floor(chunk / CHUNKS) + 0.5) * CHUNK - ORIGIN[0] - eye[0];
      const dz = ((chunk % CHUNKS) + 0.5) * CHUNK - ORIGIN[2] - eye[2];
      const far = Math.hypot(dx, dz);
      if (far > reach + 12) continue;
      if (far > 40) {
        const turn = Math.acos(Math.min(1, (dx * forward[0] + dz * forward[2]) / (far * level)));
        if (turn > half + Math.asin(Math.min(1, 30 / far)) + 0.12) continue;
      }
      const above = Math.max(0, eye[1] - spans[chunk * 2 + 1] / UNIT + ORIGIN[1]);
      const side = pixels / Math.max(1, Math.hypot(beyond(dx, CHUNK / 2), beyond(dz, CHUNK / 2), above));
      const wanted = (side * side * sky.detail) / 9;
      const most = wanted > FULL_FACE ? FULL_FACE * (wanted / FULL_FACE) ** NEAR_POWER : Math.max(1, wanted);
      for (const run of runsOf(chunk, eye)) batches.push([...run, Math.min(MOST_DOTS, Math.ceil(most + 0.5))]);
    }
    return batches;
  }

  function start({ program, at }: Program, view: View, pixels: number, reach: number) {
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.view, false, view.matrix);
    gl.uniform3fv(at.eye, view.eye);
    gl.uniform1f(at.focal, pixels);
    gl.uniform1f(at.time, time);
    gl.uniform1f(at.landed, landed);
    gl.uniform1f(at.reach, reach);
    gl.uniform1f(at.detail, sky.detail);
  }

  const sky: Sky = {
    scroll: 0,
    detail: 1,
    land() {
      landed = ALL_LANDED;
      scrolled = sky.scroll;
    },
    resize(width, height, ratio) {
      const scale = Math.min(ratio, 2, Math.sqrt(MAX_PIXELS / (width * height)));
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
    },
    draw(dt) {
      time += dt;
      landed += dt;
      scrolled += (sky.scroll - scrolled) * approach(3, dt);
      const { width, height } = canvas;
      const aspect = width / height;
      const pose = camera(time, { wide: aspect > 1, aspect, scroll: scrolled });
      const reach = pose[DRAWN];
      const view = viewOf(pose, aspect);
      const pixels = (height * view.focal[1]) / 2;
      const batches = batchesFor(view, pixels, reach);

      gl.viewport(0, 0, width, height);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.clearColor(...BACKGROUND, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      start(solid, view, pixels, reach);
      gl.disable(gl.BLEND);
      gl.colorMask(false, false, false, false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      for (const [first, count] of batches) {
        gl.bindVertexArray(layoutAt(first));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }

      start(dots, view, pixels, reach);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const [first, count, most] of batches) {
        gl.bindVertexArray(layoutAt(first));
        gl.drawArraysInstanced(gl.POINTS, 0, most, count);
      }
    },
  };
  return sky;
}
