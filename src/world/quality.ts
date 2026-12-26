import { TOUCH } from './player/touch';

export const LOW_END =
  TOUCH ||
  (typeof navigator !== 'undefined' &&
    ((navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4));

const TOUCH_PIXELS = 1_100_000;

const touchDpr = () =>
  Math.max(1, Math.min(2, window.devicePixelRatio, Math.sqrt(TOUCH_PIXELS / (window.screen.width * window.screen.height))));

export const canvasDpr = (scale: number): number | [number, number] => {
  if (TOUCH) return touchDpr() * scale;
  return LOW_END ? 1 : [1, 1.5];
};
