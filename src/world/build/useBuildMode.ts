import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { type BlockId, changedCells } from '../map';
import { BUILD_ENABLED } from '../player/input';
import { PALETTE } from './palette';
import { buildProblems } from './saving';

export function useBuildMode(locked: boolean) {
  const [building, setBuilding] = useState(false);
  const [dialog, setDialog] = useState<'save' | 'problems' | null>(null);
  const [selected, setSelected] = useState(0);

  const pickBlock = useCallback((id: BlockId) => {
    const i = PALETTE.indexOf(id);
    if (i >= 0) setSelected(i);
  }, []);

  const leave = useCallback(() => {
    setBuilding(false);
    setDialog(null);
  }, []);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (!locked || e.code !== 'KeyB' || e.repeat) return;
    const unsaved = building && changedCells() > 0;
    if (unsaved || (!building && buildProblems().length)) {
      setDialog(unsaved ? 'save' : 'problems');
      document.exitPointerLock();
    } else {
      setBuilding(!building);
    }
  });

  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!locked || !building) return;
    setSelected((s) => (s + (e.deltaY > 0 ? 1 : PALETTE.length - 1)) % PALETTE.length);
  });

  useEffect(() => {
    if (!BUILD_ENABLED) return;
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    const wheel = (e: WheelEvent) => onWheel(e);
    const lockChange = () => {
      if (document.pointerLockElement) setDialog(null);
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('wheel', wheel);
    document.addEventListener('pointerlockchange', lockChange);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('wheel', wheel);
      document.removeEventListener('pointerlockchange', lockChange);
    };
  }, []);

  return { building, dialog: locked ? null : dialog, selected, pickBlock, leave };
}
