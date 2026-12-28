import { useSyncExternalStore } from 'react';

const KEY = 'kryo:motion';
const STILL = '(prefers-reduced-motion: reduce)';

const listeners = new Set<() => void>();
let chosen: boolean | null = null;

function stored() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function playing() {
  if (chosen !== null) return chosen;
  const saved = stored();
  return saved ? saved === 'play' : !window.matchMedia(STILL).matches;
}

function subscribe(notify: () => void) {
  const media = window.matchMedia(STILL);
  listeners.add(notify);
  media.addEventListener('change', notify);
  return () => {
    listeners.delete(notify);
    media.removeEventListener('change', notify);
  };
}

function choose(next: boolean) {
  chosen = next;
  try {
    localStorage.setItem(KEY, next ? 'play' : 'pause');
  } catch {
    chosen = next;
  }
  listeners.forEach((notify) => notify());
}

export function useMotion() {
  const moving = useSyncExternalStore(subscribe, playing, () => true);
  return [moving, () => choose(!moving)] as const;
}
