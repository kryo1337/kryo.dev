import { GENERATED, type GeneratedWorld, WORLD } from '../map';

export const SAVE_URL = '/__world-edits';

export const buildProblems = (): readonly string[] =>
  GENERATED.world?.problems ?? ['This page shows the baked world. Open /world without baked=1 to build.'];

export async function editsText(generated: GeneratedWorld | null = GENERATED.world): Promise<string> {
  if (!generated) throw new Error('This page shows the baked world. Open /world without baked=1 to save.');
  const { voxels, parts, machineCells, builders, text, problems } = generated;
  if (problems.length) throw new Error(`edits.txt does not fit the generated world, fix it first. ${problems.join('. ')}`);
  const { diffEdits, formatEdits, parseEdits } = await import('../worldgen/edits');
  return formatEdits(diffEdits(voxels, WORLD.voxels, parts, { saved: parseEdits(text), machineCells, builders }));
}

export async function saveWorld() {
  const generated = GENERATED.world;
  const text = await editsText(generated);
  const response = await fetch(SAVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, base: generated?.text }),
  });
  if (!response.ok) throw new Error((await response.text()) || `The dev server answered ${response.status}`);
  if (generated) generated.text = text;
}
