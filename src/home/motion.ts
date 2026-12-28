import { useSyncExternalStore } from 'react';

const STILL = '(prefers-reduced-motion: reduce)';

function subscribe(notify: () => void) {
  const media = window.matchMedia(STILL);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export const useMotion = () => useSyncExternalStore(subscribe, () => !window.matchMedia(STILL).matches, () => true);
