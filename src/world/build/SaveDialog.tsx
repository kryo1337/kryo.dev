import { useEffect, useState } from 'react';
import { Button } from '@/ui/Button';
import { checkpointWorld, EDITS, resetWorld } from '../map';
import { MenuOverlay, MenuTitle } from '../ui/Menu';
import { editExport, saveRows } from './saving';

export default function SaveDialog({
  onLeave,
  onKeepBuilding,
  onMapChange,
}: {
  onLeave: () => void;
  onKeepBuilding: () => void;
  onMapChange: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = editExport(EDITS);

  useEffect(() => {
    if (!saving) return;
    const holdEscape = (e: KeyboardEvent) => {
      if (e.code === 'Escape') e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', holdEscape, true);
    window.addEventListener('keyup', holdEscape, true);
    return () => {
      window.removeEventListener('keydown', holdEscape, true);
      window.removeEventListener('keyup', holdEscape, true);
    };
  }, [saving]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const commit = checkpointWorld();
    try {
      await saveRows(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      return;
    }
    commit();
    onLeave();
  };

  const discard = () => {
    resetWorld();
    onMapChange();
    onLeave();
  };

  return (
    <MenuOverlay>
      <div role="dialog" aria-modal="true" aria-label="Unsaved changes" className="my-auto flex flex-col items-center gap-9">
        <MenuTitle note={`${rows.length} changed ${rows.length === 1 ? 'block' : 'blocks'}`}>Save changes?</MenuTitle>
        <div className="flex w-[400px] max-w-full flex-col gap-2">
          <Button onClick={save} disabled={saving} autoFocus className="w-full">
            {saving ? 'Saving' : 'Save'}
          </Button>
          <Button onClick={discard} disabled={saving} danger className="w-full">
            Discard
          </Button>
          <Button onClick={onKeepBuilding} disabled={saving} className="w-full">
            Keep building
          </Button>
        </div>
        {error && (
          <p role="alert" className="max-w-[400px] text-center font-tui text-[22px] leading-tight text-[#ff6b6b] [text-shadow:2px_2px_0_#000]">
            Not saved: {error}
          </p>
        )}
      </div>
    </MenuOverlay>
  );
}
