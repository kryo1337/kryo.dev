import { GENERATED, WORLD } from '../map';
import type { Voxels } from '../map/voxels';
import type { Part } from '../worldgen/parts';

export const SAVE_URL = '/__world-edits';

export async function editsText(generated: Voxels | null = GENERATED.voxels, parts?: readonly Part[]): Promise<string> {
  if (!generated) throw new Error('This page shows the baked world. Open /world without baked=1 to save.');
  const { diffEdits, formatEdits } = await import('../worldgen/edits');
  return formatEdits(diffEdits(generated, WORLD.voxels, parts ?? (await import('../worldgen/blueprint')).BLUEPRINT.parts));
}

export async function saveWorld() {
  const response = await fetch(SAVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: await editsText() }),
  });
  if (!response.ok) throw new Error((await response.text()) || `The dev server answered ${response.status}`);
}
