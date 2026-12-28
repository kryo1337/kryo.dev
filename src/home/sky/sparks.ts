import type { View } from './camera';
import { type Cloud, isFilled, ORIGIN, TALL } from './format';

const FALLING = 34;
const FLYING = 16;
const TRAIL = 16;
const TRAIL_STEP = 0.05;
const FIELDS = 6;
const ALOFT = 1.6;
const LOOK_UP = 5;
const TOUCH_EVERY = 0.09;

interface Spark {
  flying: boolean;
  rank: number;
  at: number[];
  heading: number;
  turn: number;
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
  far: number;
  share: number;
}

const between = (low: number, high: number) => low + (high - low) * Math.random();

export function createSparks(gl: WebGL2RenderingContext, { filled }: Cloud, light: (hit: readonly number[], radius: number, time: number) => void) {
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
    rank: (i * 0.618) % 1,
    at: [0, 0, 0],
    heading: 0,
    turn: 0,
    speed: 0,
    age: 0,
    life: 0,
    floor: 0,
    wait: between(0.5, 6),
    touched: 0,
    stepped: 0,
    trail: [],
  }));

  function floorBelow(spot: readonly number[]) {
    const [x, y, z] = spot.map((v, i) => Math.floor(v + ORIGIN[i]));
    for (let down = Math.min(y, TALL) - 1; down >= 0; down--) if (isFilled(filled, x, down, z)) return down + 1 - ORIGIN[1];
    return -Infinity;
  }

  function begin(spark: Spark, { view, far }: Flow) {
    const [u, v] = [between(-0.9, 0.9), between(-0.9, 0.5)];
    const across = (u + view.shift[0]) / view.focal[0];
    const along = (v + view.shift[1]) / view.focal[1];
    const away = far * between(0.18, 0.7);
    const at = view.eye.map((e, i) => e + (view.forward[i] + view.right[i] * across + view.up[i] * along) * away);
    const floor = floorBelow([at[0], at[1] + far * 0.12, at[2]]);
    if (floor === -Infinity) return false;
    spark.floor = floor;
    spark.at = [at[0], floor + (spark.flying ? ALOFT : far * between(0.06, 0.16)), at[2]];
    spark.heading = between(0, Math.PI * 2);
    spark.turn = between(-0.5, 0.5);
    spark.speed = away * (spark.flying ? between(0.05, 0.09) : between(0.03, 0.05)) + 0.6;
    spark.age = 0;
    spark.life = spark.flying ? between(5, 10) : Infinity;
    spark.trail = [];
    return true;
  }

  const rest = (spark: Spark) => {
    spark.life = 0;
    spark.wait = between(0.3, 2);
  };

  function step(spark: Spark, flow: Flow) {
    const { dt, time, view } = flow;
    if (!spark.life) {
      spark.wait -= dt;
      if (spark.wait > 0 || spark.rank > flow.share || begin(spark, flow)) return;
      spark.wait = 0.2;
      return;
    }
    const { at } = spark;
    spark.age += dt;
    spark.heading += (spark.turn + Math.sin(spark.age * 1.7 + spark.turn * 20) * 0.9) * dt;
    const pace = spark.speed * dt * (spark.flying ? 1 : 0.6);
    at[0] += Math.cos(spark.heading) * pace;
    at[2] += Math.sin(spark.heading) * pace;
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
      at[1] += (spark.floor + ALOFT - at[1]) * (1 - Math.exp(-dt * 6));
    } else {
      at[1] -= spark.speed * dt;
      if (at[1] <= spark.floor) {
        light([at[0], spark.floor - 0.5, at[2]], radius * 1.5, time);
        return rest(spark);
      }
    }
    const ahead = at.reduce((sum, v, i) => sum + (v - view.eye[i]) * view.forward[i], 0);
    if (spark.age > spark.life || ahead < 0 || away > flow.far * 1.3) rest(spark);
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
