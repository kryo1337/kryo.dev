import type { View } from './camera';
import { CHUNK, CHUNKS, type Cloud, FACES, isFilled, ORIGIN, SIDE, TALL } from './format';

const FALLING = 10;
const FLYING = 6;
const TRAIL = 16;
const TRAIL_STEP = 0.07;
const FIELDS = 6;
const ALOFT = 1.6;
const LEAST_FALL = 10;
const LOOK_UP = 5;
const FLUTTER = 5;
const CALM = 1.4;
const SPREAD = 130;
const UP = 2;
const TOUCH_EVERY = 0.09;

interface Spark {
  flying: boolean;
  at: number[];
  heading: number;
  drift: number[];
  speed: number;
  age: number;
  life: number;
  floor: number;
  wait: number;
  touched: number;
  stepped: number;
  trail: number[][];
}

export interface Flow {
  view: View;
  time: number;
  dt: number;
}

const between = (low: number, high: number) => low + (high - low) * Math.random();

export function createSparks(gl: WebGL2RenderingContext, { quads, starts, filled }: Cloud, light: (hit: readonly number[], radius: number, time: number) => void) {
  const places = new Uint16Array(quads.buffer);
  const data = new Float32Array((FALLING + FLYING) * TRAIL * FIELDS);
  const buffer = gl.createBuffer();
  const layout = gl.createVertexArray();
  gl.bindVertexArray(layout);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, FIELDS * 4, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, FIELDS * 4, 16);

  const sparks: Spark[] = Array.from({ length: FALLING + FLYING }, (_, i) => ({
    flying: i >= FALLING,
    at: [0, 0, 0],
    heading: 0,
    drift: [0, 0, 0],
    speed: 0,
    age: 0,
    life: 0,
    floor: 0,
    wait: between(0.5, 4),
    touched: 0,
    stepped: 0,
    trail: [],
  }));

  function floorBelow(spot: readonly number[]) {
    const [x, y, z] = spot.map((v, i) => Math.floor(v + ORIGIN[i]));
    for (let down = Math.min(y, TALL) - 1; down >= 0; down--) if (isFilled(filled, x, down, z)) return down + 1 - ORIGIN[1];
    return -Infinity;
  }

  function anyFloor() {
    const [cx, cz] = [0, 2].map((axis) => Math.floor((between(-SPREAD, SPREAD) + ORIGIN[axis]) / CHUNK));
    const run = (cx * CHUNKS + cz) * FACES + UP;
    const quad = Math.floor(between(starts[run], starts[run + 1]));
    return quad < starts[run + 1] ? [0, 1, 2].map((axis) => (places[quad * 6 + axis] >> 4) - ORIGIN[axis]) : null;
  }

  function begin(spark: Spark) {
    const place = anyFloor();
    if (!place) return false;
    const [x, floor, z] = place;
    const wanted = spark.flying ? ALOFT : between(12, 26);
    let headroom = 1;
    while (headroom < wanted && !isFilled(filled, x + ORIGIN[0], floor + headroom + ORIGIN[1], z + ORIGIN[2])) headroom++;
    if (!spark.flying && headroom < LEAST_FALL) return false;
    spark.floor = floor;
    spark.at = [x + 0.5, floor + Math.min(headroom, wanted) - 0.2, z + 0.5];
    spark.heading = between(0, Math.PI * 2);
    spark.drift = [0, 0, 0];
    spark.speed = spark.flying ? between(4, 7) : between(2.5, 4.5);
    spark.age = 0;
    spark.life = spark.flying ? between(9, 18) : Infinity;
    spark.trail = [];
    return true;
  }

  const rest = (spark: Spark) => {
    spark.life = 0;
    spark.wait = between(0.2, 1.5);
  };

  function step(spark: Spark, flow: Flow) {
    const { dt, time, view } = flow;
    if (!spark.life) {
      spark.wait -= dt;
      if (spark.wait > 0 || begin(spark)) return;
      spark.wait = 0.2;
      return;
    }
    const { at } = spark;
    spark.age += dt;
    spark.heading += between(-1, 1) * 3 * Math.sqrt(dt);
    spark.drift = spark.drift.map((v) => v * Math.exp(-dt * CALM) + between(-1, 1) * FLUTTER * Math.sqrt(dt));
    const pace = spark.speed * (spark.flying ? 1 : 0.35);
    at[0] += (Math.cos(spark.heading) * pace + spark.drift[0]) * dt;
    at[1] += spark.drift[1] * 0.6 * dt;
    at[2] += (Math.sin(spark.heading) * pace + spark.drift[2]) * dt;
    const away = Math.hypot(...at.map((v, i) => v - view.eye[i]));
    const radius = Math.min(2.2, Math.max(1.05, away * 0.012));
    if (spark.flying) {
      if (time - spark.touched > TOUCH_EVERY) {
        spark.touched = time;
        const floor = floorBelow([at[0], at[1] + LOOK_UP, at[2]]);
        if (floor === -Infinity) return rest(spark);
        spark.floor = floor;
        if (Math.abs(at[1] - floor) < ALOFT * 2) light([at[0], floor - 0.5, at[2]], radius, time);
      }
      at[1] += (spark.floor + ALOFT - at[1]) * (1 - Math.exp(-dt * 4));
    } else {
      at[1] -= spark.speed * dt;
      if (at[1] <= spark.floor) {
        light([at[0], spark.floor - 0.5, at[2]], radius * 1.5, time);
        return rest(spark);
      }
    }
    const lost = [0, 2].some((axis) => Math.abs(at[axis] + ORIGIN[axis] - SIDE / 2) > SIDE / 2);
    if (spark.age > spark.life || lost) rest(spark);
  }

  return {
    move(flow: Flow) {
      sparks.forEach((spark, i) => {
        step(spark, flow);
        const alive = spark.life > 0;
        if (flow.time - spark.stepped > TRAIL_STEP) {
          spark.stepped = flow.time;
          if (alive) spark.trail.unshift([...spark.at]);
          if (!alive || spark.trail.length > TRAIL) spark.trail.pop();
        }
        const fade = Math.min(1, spark.age * 2, (spark.life - spark.age) * 2);
        for (let k = 0; k < TRAIL; k++) {
          const spot = k ? spark.trail[k - 1] : alive ? spark.at : undefined;
          data.set(spot ? [...spot, alive ? fade : 0.7, k / TRAIL, 0] : [0, 0, 0, 0, 1, 0], (i * TRAIL + k) * FIELDS);
        }
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    },
    draw() {
      gl.bindVertexArray(layout);
      gl.drawArrays(gl.POINTS, 0, sparks.length * TRAIL);
    },
  };
}
