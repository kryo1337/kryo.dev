import type { Cloud } from './format';
import url from './points.bin?url';
import { createPrograms } from './programs';
import { createSky, type Sky } from './sky';

const FRAME_MS = 1000 / 120 - 0.9;
const LONGEST_STEP = 0.1;
const WARM_UP_MS = 1200;
const WINDOW_MS = 800;
const SMOOTH_MS = 1000 / 45;
const POOR_MS = 1000 / 24;
const LEAST_DETAIL = 0.2;
const HELPED = 0.9;
const PHONE = { detail: 0.5, ratio: 1.6 };

function loadCloud(signal: AbortSignal): Promise<Cloud> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
    const stop = () => worker.terminate();
    signal.addEventListener('abort', stop, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Cloud>) => {
      stop();
      resolve(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      stop();
      reject(new Error(event.message || 'the points did not load'));
    };
    worker.postMessage(url);
  });
}

export interface Show {
  setPlaying: (playing: boolean) => void;
  stop: () => void;
}

export function startSky(canvas: HTMLCanvasElement, playing: boolean): Show | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const context = gl;
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const ended = new AbortController();
  const { signal } = ended;
  let sky: Sky | null = null;
  const fullDetail = phone ? PHONE.detail : 1;
  let detail = fullDetail;
  let tooSlow = false;
  let settled = false;
  let tried: { detail: number; each: number } | null = null;
  let frame = 0;
  let before = 0;
  let measured = { from: 0, frames: 0 };

  const moving = () => playing && !tooSlow;

  function fit() {
    const ratio = phone ? Math.min(devicePixelRatio, PHONE.ratio) : devicePixelRatio;
    sky?.resize(canvas.clientWidth, canvas.clientHeight, ratio);
  }

  function follow() {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (sky && moving()) sky.scroll = Math.min(1, Math.max(0, window.scrollY / Math.max(1, room)));
  }

  function hold() {
    if (!sky) return;
    sky.land();
    sky.detail = fullDetail;
    sky.draw(0);
    sky.detail = detail;
  }

  function measure(now: number) {
    if (now - measured.from < WINDOW_MS) {
      measured.frames++;
      return;
    }
    const each = (now - measured.from) / Math.max(1, measured.frames);
    measured = { from: now, frames: 1 };
    if (!sky || settled || each < SMOOTH_MS) return;
    if (tried && each > tried.each * HELPED && each < POOR_MS) {
      sky.detail = detail = tried.detail;
      settled = true;
    } else if (detail > LEAST_DETAIL) {
      tried = { detail, each };
      sky.detail = detail = Math.max(LEAST_DETAIL, detail * Math.max(0.35, SMOOTH_MS / each));
    } else if (each > POOR_MS) tooSlow = true;
  }

  function tick(now: number) {
    if (!moving()) return hold();
    frame = requestAnimationFrame(tick);
    if (now - before < FRAME_MS) return;
    const dt = Math.min(LONGEST_STEP, (now - before) / 1000);
    before = now;
    sky!.draw(dt);
    measure(now);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (!sky || !moving()) return;
    before = performance.now();
    measured = { from: before + WARM_UP_MS, frames: 0 };
    frame = requestAnimationFrame(tick);
  }

  async function build() {
    try {
      const [programs, cloud] = await Promise.all([createPrograms(context), loadCloud(signal)]);
      if (signal.aborted || context.isContextLost()) return;
      sky = createSky(context, programs, cloud);
      sky.detail = detail;
      fit();
      follow();
      if (moving()) run();
      else hold();
    } catch (error) {
      if (!signal.aborted) console.warn('The world of light did not start.', error);
    }
  }

  function redraw() {
    fit();
    if (moving()) sky?.draw(0);
    else hold();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    sky = null;
  }, { signal });
  canvas.addEventListener('webglcontextrestored', build, { signal });
  window.addEventListener('scroll', follow, { signal, passive: true });
  document.addEventListener('visibilitychange', () => !document.hidden && run(), { signal });
  const size = new ResizeObserver(redraw);
  size.observe(canvas);
  build();

  return {
    setPlaying(next) {
      if (playing === next) return;
      playing = next;
      follow();
      if (next) run();
    },
    stop() {
      cancelAnimationFrame(frame);
      size.disconnect();
      ended.abort();
      sky = null;
    },
  };
}
