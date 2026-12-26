import { mkdir, writeFile } from 'node:fs/promises';
import { encodeWorld } from '../src/components/world/bake';
import { generateWorld } from '../src/components/world/generate';
import { WORLD } from '../src/components/world/map';

const OUT = new URL('../public/world/', import.meta.url);

const start = performance.now();
for (const steps = generateWorld(); !steps.next().done; );
const generated = performance.now();
const bytes = encodeWorld(WORLD);
const encoded = performance.now();

await mkdir(OUT, { recursive: true });
await writeFile(new URL('world.bin', OUT), bytes);
console.log(`public/world/world.bin ${(bytes.length / 1024).toFixed(0)} KB, generated in ${(generated - start).toFixed(0)} ms, encoded in ${(encoded - generated).toFixed(0)} ms`);
