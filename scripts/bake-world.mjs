import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url, { interopDefault: false });
const W = fileURLToPath(new URL('../src/components/world', import.meta.url));
const OUT = new URL('../public/world/', import.meta.url);
const { WORLD } = await jiti.import(W + '/map.ts');
const { generateWorld } = await jiti.import(W + '/generate.ts');
const { encodeWorld } = await jiti.import(W + '/bake.ts');

const start = performance.now();
for (const steps = generateWorld(); !steps.next().done; );
const generated = performance.now();
const bytes = encodeWorld(WORLD);
const encoded = performance.now();

await mkdir(OUT, { recursive: true });
await writeFile(new URL('world.bin', OUT), bytes);
console.log(`public/world/world.bin ${(bytes.length / 1024).toFixed(0)} KB, generated in ${(generated - start).toFixed(0)} ms, encoded in ${(encoded - generated).toFixed(0)} ms`);
