import { ORIGIN, SIDE } from './format';

const TURN = Math.PI * 2;
const STEPS = 360;
const CENTER = [14, 0] as const;
const RADII = [196, 178] as const;
const LOWEST = 64;
const CLEARANCE = 14;
const ORBIT_SPEED = 0.062;
const START_ANGLE = 3.72;
const WIDER = 0.24;
const HIGHER = 62;
const NEAR = 1;
const FAR = 900;

const REACH = [262, 332] as const;

const X = 0;
const YAW = 3;
const PITCH = 4;
const SHIFT_X = 5;
const SHIFT_Y = 6;
const FIELD = 7;
export const DRAWN = 8;

export type Pose = number[];

export interface Frame {
  wide: boolean;
  aspect: number;
  scroll: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const lens = (field: number) => 1 / Math.tan((field * Math.PI) / 360);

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
  const target = [CENTER[0] + 22 * Math.cos(angle + 0.9), 30 - scroll * 22, 20 * Math.sin(angle + 0.9)];
  return [x, y, z, ...aimed([x, y, z], target), wide ? mix(-0.16, -0.42, scroll) : 0, mix(0.2, 0.1, scroll), 50, mix(REACH[0], REACH[1], scroll)];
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

export function createCamera(heights: number[]) {
  return (time: number, frame: Frame): Pose => orbitPose(heights, START_ANGLE + time * ORBIT_SPEED, frame);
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
  const eye = pose.slice(X, YAW);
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
