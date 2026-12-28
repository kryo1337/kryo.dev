import { ORIGIN, SIDE } from './format';

const TURN = Math.PI * 2;
const STEPS = 360;
const CENTER = [14, 0] as const;
const RADII = [196, 178] as const;
const LOWEST = 64;
const CLEARANCE = 14;
const ORBIT_SPEED = 0.062;
const START_ANGLE = 3.72;
const WIDER = 0.26;
const HIGHER = 64;
const NEAR = 0.3;
const FAR = 900;

const REACH = [262, 420] as const;

const X = 0;
const Y = 1;
const Z = 2;
const YAW = 3;
const PITCH = 4;
const SHIFT_X = 5;
const SHIFT_Y = 6;
const FIELD = 7;
export const DRAWN = 8;

type Pose = number[];

export interface Place {
  at: readonly [number, number, number];
  facing: number;
  distance: number;
  height: number;
  side: number;
  sway: number;
  pitch: number;
  field: number;
  reach: number;
}

export interface Frame {
  wide: boolean;
  aspect: number;
  scroll: number;
  anchor: readonly number[];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const lens = (field: number) => 1 / Math.tan((field * Math.PI) / 360);
const nearest = (angle: number) => angle - Math.round(angle / TURN) * TURN;

const change = (to: Pose, from: Pose): Pose => to.map((v, i) => (i === YAW ? nearest(v - from[i]) : v - from[i]));

const ringAt = (angle: number, wider = 1): [number, number] => [
  CENTER[0] + RADII[0] * wider * Math.cos(angle),
  CENTER[1] + RADII[1] * wider * Math.sin(angle),
];

function smoothed(values: number[], reach: number, blend: (window: { value: number; k: number }[]) => number) {
  return values.map((_, i) =>
    blend(Array.from({ length: reach * 2 + 1 }, (_, n) => ({ value: values[(i + n - reach + values.length) % values.length], k: n - reach })))
  );
}

export function orbitHeights(tops: Uint8Array): number[] {
  const needed = Array.from({ length: STEPS }, (_, i) => {
    let highest = 0;
    for (const wider of [1, 1.12]) {
      const [x, z] = ringAt((i / STEPS) * TURN, wider);
      for (let dx = -9; dx <= 9; dx += 3) {
        for (let dz = -9; dz <= 9; dz += 3) {
          const cx = Math.floor(x + dx + ORIGIN[0]);
          const cz = Math.floor(z + dz + ORIGIN[2]);
          if (cx >= 0 && cz >= 0 && cx < SIDE && cz < SIDE) highest = Math.max(highest, tops[cx * SIDE + cz] - ORIGIN[1]);
        }
      }
    }
    return Math.max(LOWEST, highest + CLEARANCE);
  });
  const held = smoothed(needed, 14, (window) => Math.max(...window.map(({ value }) => value)));
  return smoothed(held, 22, (window) => {
    const weights = window.map(({ k }) => Math.exp((-k * k) / 150));
    return window.reduce((sum, { value }, i) => sum + value * weights[i], 0) / weights.reduce((a, b) => a + b);
  });
}

function aimed(from: readonly number[], to: readonly number[]): [number, number] {
  const [dx, dy, dz] = to.map((v, i) => v - from[i]);
  return [Math.atan2(dx, dz), Math.atan2(dy, Math.hypot(dx, dz))];
}

function orbitPose(heights: number[], angle: number, { wide, scroll }: Frame): Pose {
  const [x, z] = ringAt(angle, 1 + scroll * WIDER);
  const step = (((angle / TURN) % 1) + 1) % 1 * STEPS;
  const before = Math.floor(step);
  const y = mix(heights[before % STEPS], heights[(before + 1) % STEPS], step - before) + scroll * HIGHER;
  const aside = 1 - scroll;
  const target = [CENTER[0] * aside + 22 * aside * Math.cos(angle + 0.9), 30 - scroll * 22, 20 * aside * Math.sin(angle + 0.9)];
  return [x, y, z, ...aimed([x, y, z], target), wide ? -0.16 * aside : 0, mix(0.2, 0.1, scroll), 50, mix(REACH[0], REACH[1], scroll)];
}

function basis(yaw: number, pitch: number) {
  const forward = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  return { forward, right, up };
}

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const SWAY_SPEED = 0.22;

function placePose({ at, facing, distance, height, side, sway, pitch, field, reach }: Place, time: number, { anchor, aspect }: Frame): Pose {
  const angle = facing + side + (Math.sin(time * SWAY_SPEED) * sway) / distance;
  const target = [at[0] + 0.5, at[1] + 1, at[2] + 0.5];
  const eye = [target[0] + Math.sin(angle) * distance, target[1] + height + Math.sin(time * 0.31) * 0.15, target[2] + Math.cos(angle) * distance];
  const [yaw] = aimed(eye, target);
  const { forward, right, up } = basis(yaw, pitch);
  const to = target.map((v, i) => v - eye[i]);
  const depth = dot(to, forward);
  const zoom = lens(field);
  return [...eye, yaw, pitch, ((zoom / aspect) * dot(to, right)) / depth - anchor[0], (zoom * dot(to, up)) / depth - anchor[1], field, reach];
}

const SHORTEST = 1.6;
const LONGEST = 2.7;
const flightTime = (distance: number) => clamp(mix(SHORTEST, LONGEST, (distance - 30) / 170), SHORTEST, LONGEST);

const fade = (s: number) => 1 - s ** 3 * (10 - 15 * s + 6 * s * s);
const glide = (s: number) => s - s ** 3 * (6 - 8 * s + 3 * s * s);
const ease = (s: number) => 0.5 * s * s * (1 - s) ** 3;
const hump = (s: number, peak: number) => {
  const at = s ** (Math.log(0.5) / Math.log(peak));
  return 64 * (at * (1 - at)) ** 3;
};

type Target = Place | null;

interface Flight {
  start: number;
  length: number;
  offset: Pose;
  speed: Pose;
  push: Pose;
  back: { forward: number[]; reach: number; peak: number }[];
}

const RETREAT = 26;
const APPROACH = 38;

interface Camera {
  aim: (target: Target, time: number) => void;
  settle: () => void;
  placeAt: (time: number) => number[];
  flown: (time: number) => number;
  sample: (time: number, frame: Frame) => Pose;
}

export function createCamera(heights: number[]): Camera {
  let target: Target = null;
  let angle = START_ANGLE;
  let since = 0;
  let flight: Flight | null = null;
  let latest: Frame = { wide: true, aspect: 1.6, scroll: 0, anchor: [0, 0] };

  const goal = (to: Target, time: number) => (to ? placePose(to, time, latest) : orbitPose(heights, angle + (time - since) * ORBIT_SPEED, latest));

  function poseAt(time: number): Pose {
    const pose = goal(target, time);
    if (!flight || time >= flight.start + flight.length) return pose;
    const s = clamp((time - flight.start) / flight.length, 0, 1);
    const [a, b, c] = [fade(s), glide(s) * flight.length, ease(s) * flight.length ** 2];
    for (let i = 0; i < pose.length; i++) pose[i] += flight.offset[i] * a + flight.speed[i] * b + flight.push[i] * c;
    for (const { forward, reach, peak } of flight.back) {
      const pull = reach * hump(s, peak);
      for (let i = X; i <= Z; i++) pose[i] -= forward[i] * pull;
      pose[Y] += pull * 0.3;
    }
    return pose;
  }

  const H = 1 / 240;
  function motion(time: number) {
    const [p0, p1, p2] = [0, H, 2 * H].map((back) => poseAt(Math.max(flight?.start ?? 0, time - back)));
    const [last, prior] = [change(p0, p1), change(p1, p2)];
    return { pose: p0, speed: last.map((v) => v / H), push: last.map((v, i) => (v - prior[i]) / (H * H)) };
  }

  return {
    aim(next, time) {
      if (next === target) return;
      const { pose, speed, push } = motion(time);
      const left = target;
      target = next;
      if (!next) {
        angle = Math.atan2((pose[Z] - CENTER[1]) / RADII[1], (pose[X] - CENTER[0]) / RADII[0]) + 0.25;
        since = time;
      }
      const ends = goal(next, time + 3);
      const distance = Math.hypot(...[X, Y, Z].map((i) => ends[i] - pose[i]));
      const length = flightTime(distance);
      const begin = goal(next, time);
      const pace = change(goal(next, time + H), begin);
      const still = !flight || time >= flight.start + flight.length;
      const near = Math.min(1, distance / 70);
      flight = {
        start: time,
        length,
        offset: change(pose, begin),
        speed: speed.map((v, i) => v - pace[i] / H),
        push: still ? push.map(() => 0) : push,
        back: [
          ...(left && still ? [{ forward: basis(pose[YAW], pose[PITCH]).forward, reach: RETREAT * near, peak: 0.36 }] : []),
          ...(next ? [{ forward: basis(ends[YAW], ends[PITCH]).forward, reach: APPROACH * near, peak: 0.6 }] : []),
        ],
      };
    },
    settle() {
      flight = null;
    },
    placeAt: (time) => poseAt(time).slice(X, Z + 1),
    flown: (time) => (flight ? clamp((time - flight.start) / flight.length, 0, 1) : 1),
    sample(time, frame) {
      latest = frame;
      return poseAt(time);
    },
  };
}

export interface View {
  matrix: Float32Array;
  eye: number[];
  forward: number[];
  right: number[];
  up: number[];
  focal: readonly [number, number];
  shift: readonly [number, number];
}

export function viewOf(pose: Pose, aspect: number): View {
  const eye = pose.slice(X, Z + 1);
  const { forward, right, up } = basis(pose[YAW], pose[PITCH]);
  const zoom = lens(pose[FIELD]);
  const [fx, fy, sx, sy] = [zoom / aspect, zoom, pose[SHIFT_X], pose[SHIFT_Y]];
  const [ex, ey, ez] = [dot(right, eye), dot(up, eye), dot(forward, eye)];
  const depth = (FAR + NEAR) / (FAR - NEAR);
  const matrix = new Float32Array(16);
  for (let i = 0; i < 3; i++) {
    matrix[i * 4] = fx * right[i] - sx * forward[i];
    matrix[i * 4 + 1] = fy * up[i] - sy * forward[i];
    matrix[i * 4 + 2] = depth * forward[i];
    matrix[i * 4 + 3] = forward[i];
  }
  matrix[12] = -fx * ex + sx * ez;
  matrix[13] = -fy * ey + sy * ez;
  matrix[14] = -depth * ez - (2 * FAR * NEAR) / (FAR - NEAR);
  matrix[15] = -ez;
  return { matrix, eye, forward, right, up, focal: [fx, fy], shift: [sx, sy] };
}
