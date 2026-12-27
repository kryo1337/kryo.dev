import { mkdir, writeFile } from 'node:fs/promises';
import './check-edits';
import { WORLD } from '../src/world/map';
import { encodeWorld } from '../src/world/worldgen/bake';
import { generateWorld } from '../src/world/worldgen/generate';

const OUT = new URL('../public/world/', import.meta.url);

for (const steps = generateWorld(); !steps.next().done; );
const bytes = encodeWorld(WORLD);
await mkdir(OUT, { recursive: true });
await writeFile(new URL('world.bin', OUT), bytes);
console.log(`public/world/world.bin ${(bytes.length / 1024).toFixed(0)} KB`);
