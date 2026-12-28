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
const CAPPED_MS = 1000 / 30;
const FEWEST_FRAMES = 3;
const AIM_DELAY = 140;
const SCROLLED_MS = 150;
const RETRY_MS = 3000;
const LEAVE_MS = 1450;
const CONTROLS = 'a, button, [role=dialog]';
const TABLE_DROP = 0.14;
const LOWEST_ANCHOR = 0.7;
const PHONE = { detail: 0.5, ratio: 1.6 };

function loadCloud(signal: AbortSignal): Promise<Cloud> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
    const stop = () => worker.terminate();
    signal.addEventListener('abort', stop, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Cloud | string>) => {
      stop();
      if (typeof data === 'string') reject(new Error(data));
      else resolve(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      stop();
      reject(new Error(event.message || 'the points did not load'));
    };
    worker.postMessage(url);
  });
}

const loadTwice = (signal: AbortSignal) =>
  loadCloud(signal).catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return loadCloud(signal);
  });

export interface Show {
  setPlaying: (playing: boolean) => void;
  aim: (project: number | null) => void;
  leave: () => number;
  enter: () => void;
  stop: () => void;
}

export function startSky(canvas: HTMLCanvasElement, hologram: () => Element | null, playing: boolean, onHalt: () => void): Show | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const context = gl;
  const phone = window.matchMedia('(pointer: coarse)').matches;
  const ended = new AbortController();
  const { signal } = ended;
  let sky: Sky | null = null;
  const fullDetail = phone ? PHONE.detail : 1;
  let detail = fullDetail;
  let settled = false;
  let tried: { detail: number; each: number } | null = null;
  let frame = 0;
  let before = 0;
  let measured = { from: 0, frames: 0, longest: 0, stalled: false };
  let leaving = false;
  let scrolled = 0;
  let aimed: number | null = null;
  let waiting = 0;

  const moving = () => playing;

  function fit() {
    const ratio = phone ? Math.min(devicePixelRatio, PHONE.ratio) : devicePixelRatio;
    sky?.resize(canvas.clientWidth, canvas.clientHeight, ratio);
  }

  function anchor() {
    const box = hologram()?.getBoundingClientRect();
    if (!sky || !box) return;
    const x = ((box.left + box.right) / canvas.clientWidth) - 1;
    const y = 1 - 2 * (box.bottom / canvas.clientHeight + TABLE_DROP);
    sky.anchor = [x, Math.min(LOWEST_ANCHOR, Math.max(-LOWEST_ANCHOR, y))];
  }

  function follow() {
    window.clearTimeout(scrolled);
    if (!sky) return;
    if (!moving()) {
      if (aimed !== null) scrolled = window.setTimeout(hold, SCROLLED_MS);
      return;
    }
    const room = document.documentElement.scrollHeight - window.innerHeight;
    sky.scroll = Math.min(1, Math.max(0, window.scrollY / Math.max(1, room)));
    anchor();
  }

  function hold() {
    if (!sky) return;
    anchor();
    sky.settle();
    sky.detail = fullDetail;
    sky.draw(0);
    sky.detail = detail;
  }

  const capped = (each: number) => Math.abs(each - CAPPED_MS) < 1.5;

  function measure(now: number, gap: number) {
    if (now < measured.from || leaving) return;
    if (measured.frames) measured.longest = Math.max(measured.longest, gap);
    if (now - measured.from < WINDOW_MS) {
      measured.frames++;
      return;
    }
    const { from, frames, longest, stalled } = measured;
    const few = frames < FEWEST_FRAMES;
    measured = { from: now, frames: 1, longest: 0, stalled: few };
    if (few && !stalled) return;
    const each = few ? (now - from) / Math.max(1, frames) : (now - from - longest) / (frames - 1);
    if (!sky || settled || each < SMOOTH_MS) return;
    if (tried && each > tried.each * HELPED && capped(each) && capped(tried.each)) {
      sky.detail = detail = tried.detail;
      settled = true;
    } else if (detail > LEAST_DETAIL) {
      tried = { detail, each };
      sky.detail = detail = Math.max(LEAST_DETAIL, detail * Math.max(0.35, SMOOTH_MS / each));
    } else if (each > POOR_MS) {
      playing = false;
      onHalt();
    }
  }

  function tick(now: number) {
    if (!moving()) return hold();
    frame = requestAnimationFrame(tick);
    if (now - before < FRAME_MS) return;
    const gap = now - before;
    before = now;
    sky!.draw(Math.min(LONGEST_STEP, gap / 1000));
    measure(now, gap);
  }

  function run() {
    cancelAnimationFrame(frame);
    if (!sky || !moving()) return;
    before = performance.now();
    measured = { from: before + WARM_UP_MS, frames: 0, longest: 0, stalled: false };
    frame = requestAnimationFrame(tick);
  }

  async function build() {
    try {
      const [programs, cloud] = await Promise.all([createPrograms(context), loadTwice(signal)]);
      if (signal.aborted || context.isContextLost()) return;
      sky = createSky(context, programs, cloud);
      sky.detail = detail;
      sky.aim(aimed);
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
    follow();
    if (moving()) sky?.draw(0);
    else hold();
  }

  function watchRatio() {
    const ratio = window.matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    ratio.addEventListener('change', () => {
      redraw();
      watchRatio();
    }, { signal, once: true });
  }

  function point(event: PointerEvent, move: boolean) {
    if (sky && moving()) sky.point(event.clientX / canvas.clientWidth, event.clientY / canvas.clientHeight, move);
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    sky = null;
  }, { signal });
  canvas.addEventListener('webglcontextrestored', build, { signal });
  window.addEventListener('scroll', follow, { signal, passive: true });
  window.addEventListener('pointermove', (event) => event.pointerType !== 'touch' && point(event, true), { signal, passive: true });
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && point(event, false), { signal, passive: true });
  document.documentElement.addEventListener('pointerleave', () => sky?.out(), { signal });
  document.addEventListener('click', ({ target, clientX, clientY }) => {
    if (!sky || !moving() || !(target instanceof Element) || target.closest(CONTROLS)) return;
    sky.ring(clientX / canvas.clientWidth, clientY / canvas.clientHeight);
  }, { signal });
  document.addEventListener('visibilitychange', () => !document.hidden && run(), { signal });
  const size = new ResizeObserver(redraw);
  size.observe(canvas);
  watchRatio();
  build();

  return {
    setPlaying(next) {
      if (playing === next) return;
      playing = next;
      if (next && detail < fullDetail) {
        detail = fullDetail;
        settled = false;
        tried = null;
        if (sky) sky.detail = detail;
      }
      follow();
      if (next) run();
    },
    aim(project) {
      window.clearTimeout(waiting);
      waiting = window.setTimeout(() => {
        if (aimed === project) return;
        aimed = project;
        tried = null;
        anchor();
        sky?.aim(project);
        if (!moving()) hold();
      }, AIM_DELAY);
    },
    leave() {
      if (!sky || !moving()) return 0;
      leaving = true;
      sky.leave();
      return LEAVE_MS;
    },
    enter() {
      leaving = false;
      sky?.enter();
      if (moving()) run();
      else hold();
    },
    stop() {
      window.clearTimeout(waiting);
      window.clearTimeout(scrolled);
      cancelAnimationFrame(frame);
      size.disconnect();
      ended.abort();
      sky = null;
    },
  };
}
