import { voxelIndex, type WorldEdit } from '../map';
import type { WorldEditRow } from '../worldgen/edits';

export const SAVE_URL = '/__world-edits';

export function editExport(edits: WorldEdit[]): WorldEditRow[] {
  const first = new Map<number, WorldEdit['op']>();
  const last = new Map<number, WorldEdit>();
  for (const e of edits) {
    const k = voxelIndex(e.x, e.y, e.z);
    if (!first.has(k)) first.set(k, e.op);
    last.set(k, e);
  }
  return Array.from(last)
    .filter(([k, e]) => e.op === 'place' || first.get(k) === 'remove')
    .map(([, { x, y, z, op, id }]) => [x, y, z, op === 'place' ? id! : null]);
}

export async function saveRows(rows: WorldEditRow[]) {
  const response = await fetch(SAVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rows),
  });
  if (!response.ok) throw new Error((await response.text()) || `The dev server answered ${response.status}`);
}
