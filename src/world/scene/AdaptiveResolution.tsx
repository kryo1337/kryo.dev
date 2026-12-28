import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { TOUCH } from '../player/touch';
import { reportSlow } from './upscaling';

const SCALES = [1, 0.85, 0.7];
const WINDOW = 2;
const SLOW_FPS = 45;
const FAST_FPS = 57;
const SLOW_WINDOWS = 2;
const FAST_WINDOWS = 5;
const PAUSE = 1;

export default function AdaptiveResolution({ active, onScale }: { active: boolean; onScale: (scale: number) => void }) {
  const sample = useRef({ time: 0, frames: 0, slow: 0, fast: 0 });
  const quality = useRef({ level: 0, best: 0, raised: false });

  useFrame((_, delta) => {
    const s = sample.current;
    if (!active || delta > PAUSE) {
      sample.current = { time: 0, frames: 0, slow: 0, fast: 0 };
      return;
    }
    s.time += delta;
    s.frames++;
    if (s.time < WINDOW) return;
    const fps = s.frames / s.time;
    s.time = 0;
    s.frames = 0;
    s.slow = fps < SLOW_FPS ? s.slow + 1 : 0;
    s.fast = fps > FAST_FPS ? s.fast + 1 : 0;

    if (!TOUCH) {
      if (s.slow >= SLOW_WINDOWS) reportSlow();
      return;
    }
    const q = quality.current;
    if (s.slow >= SLOW_WINDOWS && q.level < SCALES.length - 1) {
      q.level++;
      if (q.raised) q.best = q.level;
      q.raised = false;
    } else if (s.fast >= FAST_WINDOWS && q.level > q.best) {
      q.level--;
      q.raised = true;
    } else return;
    s.slow = 0;
    s.fast = 0;
    onScale(SCALES[q.level]);
  });

  return null;
}
