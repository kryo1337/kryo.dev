import { useSyncExternalStore } from 'react';

export type Action = 'forward' | 'back' | 'left' | 'right' | 'jump' | 'sprint' | 'sneak' | 'interact' | 'zoom' | 'restart';

export type Binds = Record<Action, string>;

export const UPSCALINGS = ['auto', 'on', 'off'] as const;

export type Upscaling = (typeof UPSCALINGS)[number];

export type Settings = {
  binds: Binds;
  toggleSprint: boolean;
  sensitivity: number;
  fullscreenOnPlay: boolean;
  viewBobbing: boolean;
  ultra: boolean;
  upscaling: Upscaling;
};

export const ACTIONS: Action[] = ['forward', 'back', 'left', 'right', 'jump', 'sprint', 'sneak', 'interact', 'zoom', 'restart'];

export const ACTION_LABELS: Record<Action, string> = {
  forward: 'Forward',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  jump: 'Jump',
  sprint: 'Sprint',
  sneak: 'Sneak',
  interact: 'Inspect',
  zoom: 'Zoom',
  restart: 'Restart',
};

export const DEFAULT_BINDS: Binds = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  sneak: 'ControlLeft',
  interact: 'KeyE',
  zoom: 'KeyX',
  restart: 'KeyR',
};

const DEFAULT_SETTINGS: Settings = {
  binds: DEFAULT_BINDS,
  toggleSprint: true,
  sensitivity: 30,
  fullscreenOnPlay: true,
  viewBobbing: true,
  ultra: false,
  upscaling: 'auto',
};

const STORAGE_KEY = 'kryo.world.settings';
const VERSION = 1;

let current: Settings | null = null;
const listeners = new Set<() => void>();

const clampSensitivity = (value: number) => Math.min(200, Math.max(1, Math.round(value)));

function pick<T>(value: unknown, fallback: T): T {
  return typeof value === typeof fallback ? (value as T) : fallback;
}

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (raw?.version !== VERSION) return DEFAULT_SETTINGS;
    const binds = { ...DEFAULT_BINDS };
    for (const action of ACTIONS) {
      const code = pick(raw.binds?.[action], '');
      if (code) binds[action] = code;
    }
    const sensitivity = pick(raw.sensitivity, DEFAULT_SETTINGS.sensitivity);
    return {
      binds,
      toggleSprint: pick(raw.toggleSprint, DEFAULT_SETTINGS.toggleSprint),
      sensitivity: Number.isFinite(sensitivity) ? clampSensitivity(sensitivity) : DEFAULT_SETTINGS.sensitivity,
      fullscreenOnPlay: pick(raw.fullscreenOnPlay, DEFAULT_SETTINGS.fullscreenOnPlay),
      viewBobbing: pick(raw.viewBobbing, DEFAULT_SETTINGS.viewBobbing),
      ultra: pick(raw.ultra, DEFAULT_SETTINGS.ultra),
      upscaling: UPSCALINGS.find((mode) => mode === raw.upscaling) ?? DEFAULT_SETTINGS.upscaling,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function getSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  return (current ??= load());
}

export function updateSettings(patch: Partial<Settings>) {
  const next = { ...getSettings(), ...patch };
  next.binds = { ...next.binds };
  next.sensitivity = clampSensitivity(next.sensitivity);
  current = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, ...next }));
  } catch {}
  listeners.forEach((listener) => listener());
}

export function subscribeSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, () => DEFAULT_SETTINGS);
}

export function degPerCount(percent: number) {
  const k = (percent / 200) * 0.6 + 0.2;
  return k * k * k * 1.2;
}

export function keyLabel(code: string) {
  const modifier = code.match(/^(Shift|Control|Alt|Meta)(Left|Right)$/);
  if (modifier) return `${modifier[2][0]}-${modifier[1] === 'Control' ? 'Ctrl' : modifier[1]}`;
  return code.replace(/^(Key|Digit|Arrow)/, '').replace(/^Numpad/, 'Num ');
}
