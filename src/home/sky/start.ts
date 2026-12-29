import type { Cloud } from './format';
import { fetchPoints } from './points';
import { createPrograms } from './programs';
import { createSky, type Sky, TABLE_DROP } from './sky';

const LONGEST_STEP = 0.1;
const WARM_UP_MS = 1200;
const WINDOW_MS = 800;
const SMOOTH_MS = 1000 / 45;
const POOR_MS = 1000 / 24;
const LEAST_DETAIL = 0.2;
const HELPED = 0.9;
const CAPPED_MS = 1000 / 30;
const FEWEST_FRAMES = 3;
const AIM_DELAY = 110;
const SCROLLED_MS = 150;
const RETRY_MS = 3000;
const LEAVE_MS = 1550;
const CONTROLS = 'a, button, [role=dialog]';
const SLACK = { mouse: 6, touch: 10 };
const TURN_REACH = 1.9;
const TILT_REACH = 1.6;
const FLICK_MS = 90;
const LOWEST_ANCHOR = 0.7;
const PHONE = { detail: 0.5, ratio: 1.6, frameMs: 10 };
const DESK = { detail: 1, ratio: Infinity, frameMs: 7.4 };

function unpack(points: Promise<ArrayBuffer>, signal: AbortSignal): Promise<Cloud> {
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
    points.then(
      (bytes) => worker.postMessage(bytes, [bytes]),
      (error) => {
        stop();
        reject(error);
      }
    );
  });
}

const loadCloud = (points: Promise<ArrayBuffer>, signal: AbortSignal) =>
  unpack(points, signal).catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    return unpack(fetchPoints(signal), signal);
  });

const holdsText = ({ childNodes }: Element) => [...childNodes].some((node) => node instanceof Text && node.data.trim());

interface Press {
  id: number;
  mouse: boolean;
  trail: { x: number; y: number; at: number }[];
  turning: boolean;
}

export interface Show {
  setPlaying: (playing: boolean) => void;
  setView: (view: { bare: boolean; dimmed: boolean }) => void;
  aim: (project: number | null) => void;
  arrival: (project: number) => number | null;
  leave: () => number;
  enter: () => void;
  stop: () => void;
}

export interface Stage {
  canvas: HTMLCanvasElement;
  hologram: () => Element | null;
  playing: boolean;
  onHalt: () => void;
  points: Promise<ArrayBuffer>;
}

export function startSky({ canvas, hologram, playing, onHalt, points }: Stage): Show | null {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const context = gl;
  const limits = window.matchMedia('(pointer: coarse)').matches ? PHONE : DESK;
  const ended = new AbortController();
  const { signal } = ended;
  let sky: Sky | null = null;
  let detail = limits.detail;
  let settled = false;
  let tried: { detail: number; each: number } | null = null;
  let frame = 0;
  let before = 0;
  let measured = { from: 0, frames: 0, longest: 0, stalled: false };
  let leaving = false;
  let scrolled = 0;
  let aimed: number | null = null;
  let waiting = 0;
  let pressed: Press | null = null;
  let view = { bare: false, dimmed: false };

  const moving = () => playing;

  function fit() {
    sky?.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, limits.ratio));
  }

  function anchor() {
    const box = hologram()?.getBoundingClientRect();
    if (!sky || !box) return;
    const x = ((box.left + box.right) / canvas.clientWidth) - 1;
    const y = 1 - 2 * (box.bottom / canvas.clientHeight + TABLE_DROP);
    sky.span = box.width / canvas.clientHeight;
    sky.anchor = [x, Math.min(LOWEST_ANCHOR, Math.max(-LOWEST_ANCHOR, y))];
  }

  function follow() {
    window.clearTimeout(scrolled);
    if (!sky) return;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    sky.shade = Math.min(1, Math.max(0, window.scrollY / Math.max(1, room)));
    if (!moving()) {
      scrolled = window.setTimeout(hold, SCROLLED_MS);
      return;
    }
    sky.scroll = sky.shade;
    anchor();
  }

  function hold() {
    if (!sky) return;
    anchor();
    sky.settle();
    sky.detail = limits.detail;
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
    if (now - before < limits.frameMs) return;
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
      const [programs, cloud] = await Promise.all([createPrograms(context), loadCloud(points, signal)]);
      if (signal.aborted || context.isContextLost()) return;
      sky = createSky(context, programs, cloud);
      sky.detail = detail;
      Object.assign(sky, view);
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
  canvas.addEventListener('webglcontextrestored', () => {
    points = fetchPoints(signal);
    build();
  }, { signal });
  window.addEventListener('scroll', follow, { signal, passive: true });
  window.addEventListener('pointermove', (event) => event.pointerType !== 'touch' && point(event, true), { signal, passive: true });
  window.addEventListener('pointerdown', (event) => event.pointerType === 'touch' && point(event, false), { signal, passive: true });
  document.documentElement.addEventListener('pointerleave', () => sky?.out(), { signal });
  document.addEventListener('pointerdown', ({ target, clientX: x, clientY: y, button, isPrimary, pointerId, pointerType, timeStamp }) => {
    if (!sky || !moving() || leaving || button || !isPrimary) return;
    if (!(target instanceof Element) || target.closest(CONTROLS) || holdsText(target)) return;
    pressed = { id: pointerId, mouse: pointerType === 'mouse', trail: [{ x, y, at: timeStamp }], turning: false };
    sky.press(x / canvas.clientWidth, y / canvas.clientHeight);
  }, { signal, passive: true });
  window.addEventListener('pointermove', ({ clientX: x, clientY: y, pointerId, timeStamp: at }) => {
    if (!sky || !pressed || pressed.id !== pointerId || leaving) return;
    const { trail, mouse } = pressed;
    const last = trail[trail.length - 1];
    if (!pressed.turning) {
      if (!mouse && !view.bare) return;
      if (Math.hypot(x - last.x, y - last.y) < (mouse ? SLACK.mouse : SLACK.touch) || !sky.grab()) return;
      pressed.turning = true;
      pressed.trail = [{ x, y, at }];
      sky.cancel();
      canvas.setPointerCapture(pointerId);
      canvas.style.cursor = 'grabbing';
      return;
    }
    const [turn, tilt] = swept(x - last.x, y - last.y);
    sky.drag(turn, tilt);
    pressed.trail = [...trail.filter((spot) => at - spot.at < FLICK_MS), { x, y, at }];
  }, { signal, passive: true });

  function swept(x: number, y: number) {
    const size = Math.min(canvas.clientHeight, canvas.clientWidth * 1.6);
    return [(x / size) * TURN_REACH, (y / size) * TILT_REACH] as const;
  }

  const free = (released: boolean) => (event: Event) => {
    if (!pressed || (event instanceof PointerEvent && event.pointerId !== pressed.id)) return;
    const { turning, trail } = pressed;
    pressed = null;
    if (!turning) {
      if (released) sky?.release();
      else sky?.cancel();
      return;
    }
    canvas.style.cursor = '';
    const recent = trail.filter((spot) => event.timeStamp - spot.at < FLICK_MS);
    if (!released || recent.length < 2) return sky?.drop(0);
    const last = recent[recent.length - 1];
    const seconds = Math.max(16, event.timeStamp - recent[0].at) / 1000;
    const [turn] = swept(last.x - recent[0].x, 0);
    sky?.drop(turn / seconds);
  };
  window.addEventListener('pointerup', free(true), { signal });
  window.addEventListener('pointercancel', free(false), { signal });
  window.addEventListener('blur', free(false), { signal });
  for (const type of ['selectstart', 'contextmenu', 'dragstart']) document.addEventListener(type, (event) => pressed && event.preventDefault(), { signal });
  document.addEventListener('visibilitychange', () => !document.hidden && run(), { signal });
  const size = new ResizeObserver(redraw);
  size.observe(canvas);
  watchRatio();
  build();

  return {
    setPlaying(next) {
      if (playing === next) return;
      playing = next;
      follow();
      if (next) run();
    },
    setView(next) {
      view = next;
      if (sky) Object.assign(sky, view);
      if (!moving()) hold();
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
    arrival(project) {
      if (!sky || !moving()) return null;
      return aimed === project ? sky.arrival() : 0;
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
