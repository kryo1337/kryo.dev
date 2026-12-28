import { TOUCH } from './player/touch';
import type { Plan } from './scene/upscaling';

export const LOW_END =
  TOUCH ||
  (typeof navigator !== 'undefined' &&
    ((navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4));

const TOUCH_PIXELS = 1_100_000;
const ULTRA_SCALE = 1.25;

const touchDpr = () =>
  Math.max(1, Math.min(2, window.devicePixelRatio, Math.sqrt(TOUCH_PIXELS / (window.screen.width * window.screen.height))));

export const usualDpr = () => (TOUCH ? touchDpr() : LOW_END ? 1 : Math.min(1.5, Math.max(1, window.devicePixelRatio)));

export const canvasDpr = (scale: number, ultra: boolean, plan: Plan | null): number | [number, number] => {
  if (LOW_END) return (plan?.dpr ?? usualDpr()) * scale;
  return ultra ? Math.min(2, Math.max(1, window.devicePixelRatio) * ULTRA_SCALE) : [1, 1.5];
};
