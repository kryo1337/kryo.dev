import { useSyncExternalStore } from 'react';
import type { WebGLRenderer } from 'three';
import { getSettings, subscribeSettings } from '../player/settings';
import { LOW_END, usualDpr } from '../quality';

export interface Plan {
  dpr: number;
  ratio: number;
}

const PIXELS = 2_200_000;
const SHARPEST = 3;
const LEAST = 1.5;
const MOST = 1.75;
const RACE_FRAMES = 4;
const RACE_MS = 80;
const CLEAR_WIN = 0.85;

let chosen: Plan | null = null;
let plan: Plan | null = null;
let share = 1;
let ready = false;
let slow = false;
const listeners = new Set<() => void>();

function planned(): Plan {
  const today = usualDpr();
  const fits = Math.min(SHARPEST, window.devicePixelRatio, Math.sqrt(PIXELS / (window.screen.width * window.screen.height)));
  const dpr = LOW_END ? Math.max(today, fits) : today;
  return { dpr, ratio: Math.min(MOST, Math.max(LEAST, (LEAST * dpr) / today)) };
}

const inUltra = () => !LOW_END && getSettings().ultra;

function decide() {
  const { upscaling } = getSettings();
  const helps = LOW_END ? share <= 1 : slow && share < CLEAR_WIN;
  const wanted = ready && !inUltra() && (upscaling === 'on' || (upscaling === 'auto' && helps));
  if (wanted === (chosen !== null)) return;
  chosen = plan = wanted ? planned() : null;
  listeners.forEach((listener) => listener());
}

subscribeSettings(decide);

export function resetUpscaling() {
  chosen = plan = null;
  share = 1;
  ready = slow = false;
}

export function allowUpscaling() {
  ready = true;
  decide();
}

export function reportSlow() {
  if (inUltra()) return;
  slow = true;
  decide();
}

export const currentPlan = () => plan;

export const drawnRatio = () => plan?.ratio ?? 1;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useUpscaling = () => useSyncExternalStore(subscribe, () => chosen, () => null);

export function rehearse(draw: () => void) {
  plan = planned();
  try {
    draw();
  } finally {
    plan = chosen;
  }
}

export function* race(gl: WebGLRenderer, draw: () => void): Generator<'slice', void, void> {
  const context = gl.getContext();
  const pixel = new Uint8Array(4);
  const finish = () => context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
  const dpr = gl.getPixelRatio();
  const times: number[] = [];
  try {
    for (const next of [null, planned()]) {
      plan = next;
      gl.setPixelRatio(next?.dpr ?? usualDpr());
      draw();
      finish();
      yield 'slice';
      const from = performance.now();
      let spent = 0;
      let frames = 0;
      for (; frames < RACE_FRAMES && spent < RACE_MS; frames++) {
        draw();
        finish();
        spent = performance.now() - from;
      }
      times.push(spent / frames);
      yield 'slice';
    }
    share = times[1] / times[0];
  } finally {
    plan = chosen;
    gl.setPixelRatio(dpr);
  }
}
