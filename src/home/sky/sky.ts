import { createCamera, DRAWN, type Frame, type Place, trackOver, type View, viewOf } from './camera';
import { CHUNK, CHUNKS, type Cloud, FRAYED, LAYERS, ORIGIN, ROUNDING, ROWS, TEXELS } from './format';
import { createMesh, type Run } from './mesh';
import { placesOf } from './places';
import { LANDING_SPEED, LANDS_AFTER, OUTLINED, type Program, type Programs } from './programs';
import { MOST_DOTS } from './slots';
import { createSparks } from './sparks';
import { createTouch, ticksOf } from './touch';
import { createTunnel } from './tunnel';

const MAX_PIXELS = 3.7e6;
const ALL_LANDED = 8;
const FULL_FACE = 9;
const NEAR_POWER = 0.65;
const DROP = 21;
const LOOSE = 3;
const RISE = 6;
const SPLIT = 12;
const FIRST_LANDING = 0.85;
const NEXT_LANDING = 0.3;
const BEAM_DOTS = 2600;
const CONE_DOTS = 4000;
const BEAM_TALL = 130;
const NO_TUNNEL = new Float32Array(4);
export const TABLE_DROP = 0.14;
const MOTES = 260;
const BACKGROUND = [13 / 255, 10 / 255, 12 / 255] as const;

type Batch = [...Run, dots: number];

export interface Sky {
  resize: (width: number, height: number, ratio: number) => void;
  draw: (dt: number) => void;
  settle: () => void;
  aim: (project: number | null) => void;
  point: (x: number, y: number, move: boolean) => void;
  press: (x: number, y: number) => void;
  release: () => void;
  cancel: () => void;
  grab: () => boolean;
  drag: (turn: number, tilt: number) => void;
  drop: (turnSpeed: number) => void;
  arrival: () => number;
  out: () => void;
  leave: () => void;
  enter: () => void;
  anchor: readonly [number, number];
  span: number;
  scroll: number;
  shade: number;
  bare: boolean;
  dimmed: boolean;
  detail: number;
}

const approach = (rate: number, dt: number) => 1 - Math.exp(-dt * rate);
const insideRim = (x: number, z: number) => ROUNDING - Math.hypot(...[x, z].map((v) => Math.max(0, Math.abs(v) + ROUNDING - ORIGIN[0])));
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const smoothstep = (low: number, high: number, v: number) => {
  const t = clamp((v - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};

export function createSky(gl: WebGL2RenderingContext, programs: Programs, cloud: Cloud): Sky {
  const mesh = createMesh(gl, cloud);
  const touch = createTouch(mesh, cloud);
  const tunnel = createTunnel();
  const sparks = createSparks(gl, cloud, touch.light);
  const places = placesOf(cloud.tables);
  const camera = createCamera(trackOver(cloud.tops));
  const empty = gl.createVertexArray();
  const { canvas } = gl;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, TEXELS, TEXELS, cloud.textures.length / TEXELS ** 2, 0, gl.RED, gl.UNSIGNED_BYTE, cloud.textures);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  let time = 0;
  let landed = FIRST_LANDING;
  let left = -1;
  let scrolled = 0;
  let shaded = 0;
  let covered = 1;
  let dim = 0;
  let aimed: Place | null = null;
  let lit: Place | null = null;
  let glow = 0;
  let anchored = [0.5, 0];
  let grain = 1;

  function inSight({ matrix }: View, low: readonly number[], high: readonly number[]) {
    for (const [row, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [3, 0]]) {
      let most = 0;
      for (let k = 0; k < 4; k++) {
        const slope = matrix[k * 4 + 3] + sign * matrix[k * 4 + row];
        most += slope * (k === 3 ? 1 : slope > 0 ? high[k] : low[k]);
      }
      if (most < 0) return false;
    }
    return true;
  }

  function dotsAt(away: number, pixels: number) {
    const side = pixels / Math.max(1, away);
    const wanted = (side * side * sky.detail * OUTLINED) / FULL_FACE;
    const most = wanted > FULL_FACE ? FULL_FACE * (wanted / FULL_FACE) ** NEAR_POWER : Math.max(1, wanted);
    return Math.min(MOST_DOTS, Math.ceil(most + 0.5));
  }

  function batchesFor(view: View, pixels: number, reach: number, flying: boolean, lift: number): Batch[] {
    const batches: Batch[] = [];
    const [ex, ey, ez] = view.eye;
    for (let chunk = 0; chunk < CHUNKS * CHUNKS; chunk++) {
      const x = Math.floor(chunk / CHUNKS) * CHUNK - ORIGIN[0];
      const z = (chunk % CHUNKS) * CHUNK - ORIGIN[2];
      const [bottom, top] = [mesh.bottom(chunk), mesh.top(chunk)];
      const near = [clamp(ex, x, x + CHUNK), Math.min(ey, top), clamp(ez, z, z + CHUNK)];
      const far = Math.hypot(near[0] - ex, near[2] - ez);
      const rim = insideRim(x + CHUNK / 2, z + CHUNK / 2);
      if (far > reach || rim < -CHUNK || far > (landed - LANDS_AFTER) * LANDING_SPEED) continue;
      const drop = far > reach - 80 || rim < FRAYED + CHUNK || landed < ALL_LANDED || left >= 0 ? DROP : LOOSE;
      if (!inSight(view, [x - LOOSE, bottom - drop, z - LOOSE], [x + CHUNK + LOOSE, top + LOOSE + lift, z + CHUNK + LOOSE])) continue;
      const most = dotsAt(Math.hypot(far, near[1] - ey), pixels);
      if (most < SPLIT) {
        for (const run of mesh.runs(chunk, view.eye)) batches.push([...run, most]);
        continue;
      }
      for (let layer = 0; layer < LAYERS; layer++) {
        const low = layer * ROWS - ORIGIN[1];
        const high = low + ROWS;
        if (high < bottom || low > top) continue;
        if (!inSight(view, [x - LOOSE, low - drop, z - LOOSE], [x + CHUNK + LOOSE, high + RISE + lift, z + CHUNK + LOOSE])) continue;
        const dots = dotsAt(Math.hypot(far, clamp(ey, low, high) - ey), pixels);
        for (const run of mesh.runs(chunk, view.eye, { layer, sides: flying ? undefined : 0 })) batches.push([...run, dots]);
      }
    }
    return batches;
  }

  function shine(dt: number) {
    if (lit !== aimed) {
      glow *= Math.exp(-dt * 6);
      if (glow < 0.04) lit = aimed;
    } else if (lit) glow += (1 - glow) * approach(2.2, dt);
  }

  const sky: Sky = {
    anchor: [0.5, 0],
    span: 0.6,
    scroll: 0,
    shade: 0,
    bare: false,
    dimmed: false,
    detail: 1,
    resize(width, height, ratio) {
      const scale = Math.min(ratio, 2, Math.sqrt(MAX_PIXELS / (width * height)));
      grain = Math.max(1, scale);
      canvas.width = Math.max(1, Math.floor(width * scale));
      canvas.height = Math.max(1, Math.floor(height * scale));
    },
    settle() {
      landed = ALL_LANDED;
      scrolled = sky.scroll;
      shaded = sky.shade;
      covered = Number(!sky.bare);
      dim = Number(sky.dimmed);
      anchored = [...sky.anchor];
      lit = aimed;
      glow = lit ? 1 : 0;
      camera.settle();
      tunnel.forget();
    },
    aim(project) {
      aimed = project === null ? null : places[project];
      camera.aim(aimed, time);
    },
    point: touch.point,
    press: touch.press,
    release: touch.release,
    cancel: touch.cancel,
    grab: () => camera.grab(time),
    drag: camera.drag,
    drop: (turnSpeed) => camera.drop(turnSpeed, time),
    arrival: () => camera.flown(time),
    out: touch.out,
    leave() {
      left = 0;
    },
    enter() {
      left = -1;
      landed = NEXT_LANDING;
    },
    draw(dt) {
      time += dt;
      landed += dt;
      if (left >= 0) left += dt;
      scrolled += (sky.scroll - scrolled) * approach(3, dt);
      shaded += (sky.shade - shaded) * approach(3, dt);
      anchored = anchored.map((v, i) => v + (sky.anchor[i] - v) * approach(12, dt));
      covered += (Number(!sky.bare) - covered) * approach(6, dt);
      dim += (Number(sky.dimmed) - dim) * approach(9, dt);
      shine(dt);

      const { width, height } = canvas;
      const aspect = width / height;
      const frame: Frame = { wide: aspect > 1, aspect, scroll: scrolled, anchor: anchored };
      const pose = camera.sample(time, frame);
      const reach = pose[DRAWN];
      const view = viewOf(pose, aspect);
      const pixels = (height * view.focal[1]) / 2;
      const parted = dt > 0 ? tunnel.follow(time, camera.placeAt) : null;
      const away = lit ? Math.hypot(...lit.at.map((v, i) => v - view.eye[i])) : 0;

      const start = ({ program, at }: Program) => {
        gl.useProgram(program);
        gl.uniformMatrix4fv(at.view, false, view.matrix);
        gl.uniform3fv(at.eye, view.eye);
        gl.uniform1f(at.focal, pixels);
        gl.uniform1f(at.time, time);
        gl.uniform1f(at.landed, landed);
        gl.uniform1f(at.left, left);
        gl.uniform1f(at.reach, reach);
        gl.uniform1f(at.detail, sky.detail);
        gl.uniform1ui(at.now, ticksOf(time));
        gl.uniform4fv(at['rings[0]'], waves.rings);
        gl.uniform1fv(at['powers[0]'], waves.powers);
        gl.uniform4fv(at.charge, waves.charge);
        gl.uniform4fv(at.bounds, parted?.bounds ?? NO_TUNNEL);
        if (parted) {
          gl.uniform4fv(at['tunnel[0]'], parted.stops);
          gl.uniform1fv(at['embers[0]'], parted.embers);
        }
        gl.uniform4f(at.spot, (lit?.at[0] ?? 0) + 0.5, (lit?.at[2] ?? 0) + 0.5, clamp(80 / Math.max(1, away), 1, 3), glow);
      };

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);
      touch.read(view, time, reach);
      const waves = touch.waves(time);
      gl.viewport(0, 0, width, height);
      gl.clearColor(...BACKGROUND, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const batches = batchesFor(view, pixels, reach, parted !== null, waves.lift);

      start(programs.solid);
      gl.colorMask(false, false, false, false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(2, 4);
      for (const [first, count] of batches) {
        mesh.bind(first);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }

      start(programs.dots);
      gl.uniform4f(programs.dots.at.veil, covered, smoothstep(0.08, 0.75, shaded), dim * 0.2, aspect > 1 ? 0.95 : 1.7);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const [first, count, most] of batches) {
        mesh.bind(first);
        gl.drawArraysInstanced(gl.POINTS, 0, most, count);
      }

      if (left >= 0) return;
      const inside = aimed ? 1 - smoothstep(40, 120, away) : 0;
      if (dt > 0) sparks.move({ view, time, dt });
      start(programs.motes);
      const room = 150 - 110 * inside;
      const [mx, my, mz] = view.eye.map((v, i) => v + view.forward[i] * room * 0.55);
      gl.uniform1f(programs.motes.at.grain, grain);
      gl.uniform4f(programs.motes.at.room, mx, my, mz, room);
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.POINTS, 0, MOTES);
      start(programs.sparks);
      gl.uniform1f(programs.sparks.at.grain, grain);
      sparks.draw();
      if (!lit || glow < 0.01) return;
      const cone = 1 - smoothstep(38, 90, away);
      const screen = (2 * away) / view.focal[1];
      const tall = BEAM_TALL + (TABLE_DROP * screen - BEAM_TALL) * cone;
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(empty);
      start(programs.beam);
      gl.uniform4f(programs.beam.at.beam, lit.at[0] + 0.5, lit.at[1] + 1, lit.at[2] + 0.5, glow);
      gl.uniform1f(programs.beam.at.tall, tall);
      gl.uniform1f(programs.beam.at.cone, cone);
      gl.uniform1f(programs.beam.at.spread, (sky.span * screen) / 2);
      gl.drawArrays(gl.POINTS, 0, Math.round(BEAM_DOTS + (CONE_DOTS - BEAM_DOTS) * cone));
    },
  };
  return sky;
}
