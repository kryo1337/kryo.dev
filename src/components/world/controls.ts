import { useSyncExternalStore } from 'react';
import { Action, ACTIONS, getSettings } from './settings';

export type InputState = {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sneak: boolean;
  sprint: boolean;
};

export const INPUT: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  sneak: false,
  sprint: false,
};

const FLY_TAP_MS = 300;

const held = new Set<Action>();
const latchListeners = new Set<() => void>();
let sprintLatch = false;
let flying = false;
let flyAllowed = false;
let lastJumpTap = -Infinity;

function setSprintLatch(value: boolean) {
  sprintLatch = value;
  latchListeners.forEach((listener) => listener());
}

function setFlying(value: boolean) {
  flying = value;
  lastJumpTap = -Infinity;
  latchListeners.forEach((listener) => listener());
}

function subscribeLatches(listener: () => void) {
  latchListeners.add(listener);
  return () => {
    latchListeners.delete(listener);
  };
}

export function useSprintLatch() {
  return useSyncExternalStore(subscribeLatches, () => sprintLatch, () => false);
}

export function useFlying() {
  return useSyncExternalStore(subscribeLatches, () => flying, () => false);
}

export function isFlying() {
  return flying;
}

export function isZooming() {
  return held.has('zoom');
}

export function setFlyAllowed(value: boolean) {
  flyAllowed = value;
  if (!value && flying) setFlying(false);
}

export function isBound(action: Action, code: string) {
  return getSettings().binds[action] === code;
}

function boundActions(code: string) {
  const { binds } = getSettings();
  return ACTIONS.filter((action) => binds[action] === code);
}

function sync() {
  INPUT.forward = held.has('forward');
  INPUT.back = held.has('back');
  INPUT.left = held.has('left');
  INPUT.right = held.has('right');
  INPUT.jump = held.has('jump');
  INPUT.sneak = held.has('sneak');
  INPUT.sprint = getSettings().toggleSprint ? sprintLatch : held.has('sprint');
}

export function clearInput() {
  held.clear();
  sync();
}

export function installControls() {
  const onKeyDown = (e: KeyboardEvent) => {
    if (!document.pointerLockElement) return;
    const actions = boundActions(e.code);
    if (actions.length === 0) return;
    e.preventDefault();
    for (const action of actions) {
      if (action === 'sprint' && !e.repeat) setSprintLatch(!sprintLatch);
      if (action === 'jump' && !e.repeat && flyAllowed) {
        if (e.timeStamp - lastJumpTap < FLY_TAP_MS) setFlying(!flying);
        else lastJumpTap = e.timeStamp;
      }
      held.add(action);
    }
    sync();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const actions = boundActions(e.code);
    if (actions.length === 0) return;
    for (const action of actions) held.delete(action);
    sync();
  };
  const onWheel = (e: WheelEvent) => {
    if (document.pointerLockElement && e.ctrlKey) e.preventDefault();
  };
  const onLockChange = () => {
    if (!document.pointerLockElement) clearInput();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('blur', clearInput);
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('visibilitychange', clearInput);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('blur', clearInput);
    document.removeEventListener('pointerlockchange', onLockChange);
    document.removeEventListener('visibilitychange', clearInput);
    setSprintLatch(false);
    setFlying(false);
    clearInput();
  };
}
