import { useSyncExternalStore } from 'react';

export const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

const subscribe = () => () => {};

export const useTouch = () => useSyncExternalStore(subscribe, () => TOUCH, () => false);
