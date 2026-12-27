import { type RefObject, useEffect, useEffectEvent, useRef } from 'react';
import type { Camera, Object3D, Vector3 } from 'three';
import { blockAt, type BlockId, genericId } from '../map';
import type { Box } from '../physics/types';
import { pieceBounds } from '../physics/world';
import { type RayTarget, raycastVoxel } from '../player/raycast';
import { breakTarget, isTrapdoor, placeAtTarget, toggleTrapdoor } from './placement';

const REACH = 7;
const HOLD_DELAY_MS = 250;
const HOLD_REPEAT_MS = 100;
const HOLD_RAMP_MS = 3000;
const LEFT = 0;
const MIDDLE = 1;
const RIGHT = 2;

export function useBlockEditing({
  buildMode,
  selectedBlock,
  lookDir,
  playerBox,
  highlightRef,
  onMapChange,
  onPickBlock,
}: {
  buildMode: boolean;
  selectedBlock: BlockId;
  lookDir: RefObject<Vector3>;
  playerBox: () => Box;
  highlightRef: RefObject<Object3D | null>;
  onMapChange: () => void;
  onPickBlock: (id: BlockId) => void;
}) {
  const target = useRef<RayTarget>(null);
  const hold = useRef<{ button: number; since: number; next: number } | null>(null);

  const edit = (button: number, repeat: boolean) => {
    const t = target.current;
    if (!t || t.machine) return;
    let changed: boolean;
    if (button === LEFT) changed = breakTarget(t, playerBox());
    else if (isTrapdoor(t)) changed = !repeat && toggleTrapdoor(t);
    else changed = placeAtTarget(selectedBlock, t, lookDir.current, playerBox());
    if (changed) onMapChange();
  };

  const onMouseDown = useEffectEvent((e: MouseEvent) => {
    if (!document.pointerLockElement || !buildMode) return;
    if (e.button === MIDDLE) {
      const t = target.current;
      if (!t || t.machine) return;
      e.preventDefault();
      const id = blockAt(...t.hit);
      if (id) onPickBlock(genericId(id));
    } else if (e.button === LEFT || e.button === RIGHT) {
      const now = performance.now();
      hold.current = { button: e.button, since: now, next: now + HOLD_DELAY_MS };
      edit(e.button, false);
    }
  });

  useEffect(() => {
    const mouseDown = (e: MouseEvent) => onMouseDown(e);
    const mouseUp = (e: MouseEvent) => {
      if (hold.current?.button === e.button) hold.current = null;
    };
    const auxClick = (e: MouseEvent) => {
      if (document.pointerLockElement && e.button === MIDDLE) e.preventDefault();
    };
    window.addEventListener('mousedown', mouseDown);
    window.addEventListener('mouseup', mouseUp);
    window.addEventListener('auxclick', auxClick);
    return () => {
      window.removeEventListener('mousedown', mouseDown);
      window.removeEventListener('mouseup', mouseUp);
      window.removeEventListener('auxclick', auxClick);
    };
  }, []);

  const repeatHeld = () => {
    const held = hold.current;
    const now = performance.now();
    if (!held || now < held.next) return;
    held.next = now - held.since < HOLD_RAMP_MS ? now + HOLD_REPEAT_MS : now;
    edit(held.button, true);
  };

  const moveHighlight = () => {
    const highlight = highlightRef.current;
    if (!highlight) return;
    const t = target.current;
    highlight.visible = t !== null && !t.machine;
    if (!t) return;
    const { center, size } = pieceBounds(t.hit);
    highlight.position.set(...center);
    highlight.scale.set(...size);
  };

  return (camera: Camera, active: boolean) => {
    if (buildMode && active) {
      target.current = raycastVoxel(camera.position, lookDir.current, REACH);
      repeatHeld();
    } else {
      target.current = null;
      hold.current = null;
    }
    moveHighlight();
  };
}
