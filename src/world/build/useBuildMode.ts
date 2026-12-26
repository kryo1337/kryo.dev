import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { type BlockId, EDITS, PLAYER_STATE } from '../map';
import { BUILD_ENABLED } from '../player/input';
import { PALETTE } from './palette';
import { editExport } from './saving';

function exportEdits() {
  const { json, pos } = editExport(EDITS, PLAYER_STATE);
  console.log(pos);
  console.log('Append these rows to src/world/worldgen/world-edits.json:\n' + json);
  navigator.clipboard?.writeText(json).catch(() => {});
}

export function useBuildMode(locked: boolean) {
  const [building, setBuilding] = useState(false);
  const [selected, setSelected] = useState(0);

  const pickBlock = useCallback((id: BlockId) => {
    const i = PALETTE.indexOf(id);
    if (i >= 0) setSelected(i);
  }, []);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (!locked) return;
    if (e.code === 'KeyB') setBuilding((b) => !b);
    if (e.code === 'KeyG') exportEdits();
  });

  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!locked || !building) return;
    setSelected((s) => (s + (e.deltaY > 0 ? 1 : PALETTE.length - 1)) % PALETTE.length);
  });

  useEffect(() => {
    if (!BUILD_ENABLED) return;
    const keyDown = (e: KeyboardEvent) => onKeyDown(e);
    const wheel = (e: WheelEvent) => onWheel(e);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('wheel', wheel);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('wheel', wheel);
    };
  }, []);

  return { building, selected, pickBlock };
}
