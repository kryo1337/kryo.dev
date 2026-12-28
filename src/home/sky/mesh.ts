import { CHUNK, CHUNKS, type Cloud, FACES, LAYERS, ORIGIN, QUAD_BYTES, ROWS, UNIT } from './format';
import { spreadSlots } from './slots';

const MARGIN = 9;
const TOUCH_BYTES = 8;

export type Run = [start: number, count: number];

export interface Mesh {
  touched: Uint16Array<ArrayBuffer>;
  upload: (start: number, count: number) => void;
  bind: (start: number) => void;
  bottom: (chunk: number) => number;
  top: (chunk: number) => number;
  runs: (chunk: number, eye: readonly number[], part?: { layer: number; sides?: number }) => Run[];
}

export function createMesh(gl: WebGL2RenderingContext, { quads, count, starts, layers, spans }: Cloud): Mesh {
  const touched = new Uint16Array(count * 4);
  const [faces, touches, slots] = [quads, touched, spreadSlots()].map((data, i) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, i === 1 ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    return buffer;
  });
  const layouts = new Map<number, WebGLVertexArrayObject>();

  function layoutAt(start: number) {
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    for (const [index, buffer, size, type, stride, offset] of [
      [0, faces, 3, gl.UNSIGNED_SHORT, QUAD_BYTES, 0],
      [1, faces, 4, gl.UNSIGNED_BYTE, QUAD_BYTES, 6],
      [2, faces, 2, gl.UNSIGNED_BYTE, QUAD_BYTES, 10],
      [4, touches, 4, gl.UNSIGNED_SHORT, TOUCH_BYTES, 0],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribIPointer(index, size, type, stride, start * stride + offset);
      gl.vertexAttribDivisor(index, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, slots);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
    layouts.set(start, layout);
    return layout;
  }

  const bottom = (chunk: number) => spans[chunk * 2] / UNIT - ORIGIN[1];
  const top = (chunk: number) => spans[chunk * 2 + 1] / UNIT - ORIGIN[1];

  return {
    touched,
    upload(start, length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, touches);
      gl.bufferSubData(gl.ARRAY_BUFFER, start * TOUCH_BYTES, touched, start * 4, length * 4);
    },
    bind: (start) => gl.bindVertexArray(layouts.get(start) ?? layoutAt(start)),
    bottom,
    top,
    runs(chunk, eye, part) {
      const { layer, sides = MARGIN } = part ?? {};
      const x = Math.floor(chunk / CHUNKS) * CHUNK - ORIGIN[0];
      const z = (chunk % CHUNKS) * CHUNK - ORIGIN[2];
      const [low, high] = layer === undefined ? [bottom(chunk), top(chunk)] : [layer * ROWS - ORIGIN[1], (layer + 1) * ROWS - ORIGIN[1]];
      const facing = [
        eye[0] > x - sides,
        eye[0] < x + CHUNK + sides,
        eye[1] > low - MARGIN,
        eye[1] < high + MARGIN,
        eye[2] > z - sides,
        eye[2] < z + CHUNK + sides,
      ];
      const runs: Run[] = [];
      for (let face = 0; face < FACES; face++) {
        const column = chunk * FACES + face;
        const [start, end] = layer === undefined ? [starts[column], starts[column + 1]] : [layers[column * LAYERS + layer], layers[column * LAYERS + layer + 1]];
        if (start === end || !facing[face]) continue;
        const last = runs[runs.length - 1];
        if (last && last[0] + last[1] === start) last[1] += end - start;
        else runs.push([start, end - start]);
      }
      return runs;
    },
  };
}
