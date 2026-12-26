import { useSyncExternalStore } from 'react';
import { MathUtils } from 'three';
import { Action, ACTIONS, getSettings } from './settings';

export type InputState = {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  sneak: boolean;
  sprint: boolean;
  heading: number;
};

export const INPUT: InputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  sneak: false,
  sprint: false,
  heading: 0,
};

const held = new Set<Action>();
const inputListeners = new Set<() => void>();
let sprintLatch = false;
let flying = false;
let restartPressed = false;
let jumpPressed = false;
let tap: Tap | null = null;

export type Tap = { x: number; y: number };

type Stick = Pick<InputState, 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'heading'>;

const IDLE_STICK: Stick = { forward: false, back: false, left: false, right: false, sprint: false, heading: 0 };
const OCTANT = 45;

let stick = IDLE_STICK;

function setSprintLatch(value: boolean) {
  sprintLatch = value;
  inputListeners.forEach((listener) => listener());
}

export function setFlying(value: boolean) {
  if (value === flying) return;
  flying = value;
  inputListeners.forEach((listener) => listener());
}

function subscribeInput(listener: () => void) {
  inputListeners.add(listener);
  return () => {
    inputListeners.delete(listener);
  };
}

export function useSprintLatch() {
  return useSyncExternalStore(subscribeInput, () => sprintLatch, () => false);
}

export function useFlying() {
  return useSyncExternalStore(subscribeInput, () => flying, () => false);
}

export function useHeld(action: Action) {
  return useSyncExternalStore(subscribeInput, () => held.has(action), () => false);
}

export function setHeld(action: Action, down: boolean) {
  if (held.has(action) === down) return;
  if (down) held.add(action);
  else held.delete(action);
  sync();
}

export function pressJump() {
  jumpPressed = true;
  setHeld('jump', true);
}

export function settleJump() {
  if (!jumpPressed) return;
  jumpPressed = false;
  sync();
}

export function moveStick(x: number, y: number, sprint: boolean) {
  const angle = MathUtils.radToDeg(Math.atan2(x, -y));
  const octant = Math.round(angle / OCTANT);
  const side = Math.abs(octant);
  stick = {
    forward: side < 2,
    back: side > 2,
    left: octant < 0 && side < 4,
    right: octant > 0 && side < 4,
    sprint: sprint && side < 2,
    heading: angle - octant * OCTANT,
  };
  sync();
}

export function releaseStick() {
  stick = IDLE_STICK;
  sync();
}

export function pressRestart() {
  restartPressed = true;
}

export function pressTap(at: Tap) {
  tap = at;
}

export function takeTap() {
  const at = tap;
  tap = null;
  return at;
}

export function takeRestart() {
  const pressed = restartPressed;
  restartPressed = false;
  return pressed;
}

export function isZooming() {
  return held.has('zoom');
}

export function isBound(action: Action, code: string) {
  return getSettings().binds[action] === code;
}

function boundActions(code: string) {
  const { binds } = getSettings();
  return ACTIONS.filter((action) => binds[action] === code);
}

function sync() {
  INPUT.forward = held.has('forward') || stick.forward;
  INPUT.back = held.has('back') || stick.back;
  INPUT.left = held.has('left') || stick.left;
  INPUT.right = held.has('right') || stick.right;
  INPUT.jump = jumpPressed || held.has('jump');
  INPUT.sneak = held.has('sneak');
  INPUT.sprint = stick.sprint || (getSettings().toggleSprint ? sprintLatch : held.has('sprint'));
  INPUT.heading = stick.heading;
  inputListeners.forEach((listener) => listener());
}

export function clearInput() {
  held.clear();
  stick = IDLE_STICK;
  tap = null;
  jumpPressed = false;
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
      if (action === 'restart' && !e.repeat) restartPressed = true;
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
