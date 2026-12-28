import { Dispatch, SetStateAction, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { changedCells } from '../map';
import { BUILD_ENABLED } from './input';
import { getSettings } from './settings';
import { TOUCH } from './touch';

type KeyboardLock = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };

const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

function enterFullscreen() {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  else if (navigator.userActivation && !navigator.userActivation.isActive) return;
  const codes = new Set(['Escape', ...Object.values(getSettings().binds)]);
  keyboard()?.lock?.([...codes]).catch(() => {});
}

function enterLandscape() {
  const orientation = screen.orientation as ScreenOrientation & { lock?: (type: string) => Promise<void> };
  document.documentElement
    .requestFullscreen?.()
    .then(() => orientation.lock?.('landscape'))
    .catch(() => {});
}

export function usePointerLock(openTable: number | null, setOpenTable: Dispatch<SetStateAction<number | null>>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [locked, setLocked] = useState(false);
  const [resumeHint, setResumeHint] = useState(false);
  const lockChangeAt = useRef(0);
  const plainLock = useRef(false);

  const refuse = useCallback(() => {
    setResumeHint(true);
    setOpenTable(null);
  }, [setOpenTable]);

  const awaitRefusal = useCallback(() => document.addEventListener('pointerlockerror', refuse, { once: true }), [refuse]);

  const requestLock = useCallback(() => {
    if (TOUCH) {
      setLocked(true);
      setOpenTable(null);
      if (getSettings().fullscreenOnPlay && !document.fullscreenElement) enterLandscape();
      return;
    }
    const el = canvasRef.current;
    if (!el || document.pointerLockElement === el) return;
    const fullscreen = () => {
      if (getSettings().fullscreenOnPlay) enterFullscreen();
    };
    const plain = () => {
      let p: Promise<void> | undefined;
      try {
        p = el.requestPointerLock();
      } catch {
        refuse();
        return;
      }
      if (p?.then) p.then(fullscreen, refuse);
      else {
        awaitRefusal();
        fullscreen();
      }
    };
    if (plainLock.current) {
      plain();
      return;
    }
    let p: Promise<void> | undefined;
    try {
      p = el.requestPointerLock({ unadjustedMovement: true });
    } catch {
      plain();
      return;
    }
    if (!p?.then) {
      plainLock.current = true;
      awaitRefusal();
      fullscreen();
      return;
    }
    p.then(fullscreen, (error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotSupportedError') {
        plainLock.current = true;
        plain();
        return;
      }
      refuse();
    });
  }, [awaitRefusal, refuse, setOpenTable]);

  const releaseLock = useCallback(() => {
    if (TOUCH) setLocked(false);
    else document.exitPointerLock();
  }, []);

  useEffect(() => {
    if (!TOUCH) return;
    const onHide = () => {
      if (document.hidden) setLocked(false);
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) setLocked(false);
    };
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, []);

  const onLockChange = useEffectEvent(() => {
    lockChangeAt.current = performance.now();
    if (document.pointerLockElement) {
      setLocked(true);
      setOpenTable(null);
      setResumeHint(false);
    } else {
      setLocked(false);
    }
  });

  useEffect(() => {
    const lockChange = () => onLockChange();
    document.addEventListener('pointerlockchange', lockChange);
    return () => document.removeEventListener('pointerlockchange', lockChange);
  }, []);

  const relockPending = useRef(false);
  const escapeArmed = useRef(false);
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.code !== 'Escape') return;
    if (document.pointerLockElement) {
      e.preventDefault();
      escapeArmed.current = false;
      if (!e.repeat && performance.now() - lockChangeAt.current > 150) document.exitPointerLock();
      return;
    }
    if (openTable !== null) {
      setOpenTable(null);
      setResumeHint(true);
      relockPending.current = true;
      return;
    }
    if (!e.repeat) escapeArmed.current = true;
  });
  const onKeyUp = useEffectEvent((e: KeyboardEvent) => {
    if (e.code !== 'Escape') return;
    if (relockPending.current) {
      relockPending.current = false;
      requestLock();
      return;
    }
    const armed = escapeArmed.current;
    escapeArmed.current = false;
    if (armed && !locked && openTable === null && performance.now() - lockChangeAt.current > 300) requestLock();
  });

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    const keyUp = (e: KeyboardEvent) => onKeyUp(e);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, []);

  useEffect(() => {
    const onContextMenu = (e: Event) => {
      if (document.pointerLockElement) e.preventDefault();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const unsaved = BUILD_ENABLED && changedCells() > 0;
      if (!document.pointerLockElement && !unsaved) return;
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      keyboard()?.unlock?.();
    };
  }, []);

  return { canvasRef, locked, resumeHint, requestLock, releaseLock };
}
