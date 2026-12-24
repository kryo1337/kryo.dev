import { isDeepStrictEqual } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url, { interopDefault: false });
const W = new URL('../../src/components/world', import.meta.url).pathname;
const { WORLD } = await jiti.import(W + '/map.ts');
const { generateWorld } = await jiti.import(W + '/generate.ts');
const { decodeWorld, encodeWorld } = await jiti.import(W + '/bake.ts');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const same = (a, b) => Buffer.compare(a, b) === 0;

for (const steps = generateWorld(); !steps.next().done; );
const bytes = encodeWorld(WORLD);
const times = [];
let world;
for (let i = 0; i < 5; i++) {
  const t = performance.now();
  world = decodeWorld(bytes);
  times.push(performance.now() - t);
}
console.log(`decoded in ${times.map((t) => t.toFixed(1)).join(', ')} ms`);

{
  const { generated, ...source } = WORLD;
  check('the decoded world has every field of the generated one', generated && isDeepStrictEqual(Object.keys(world).sort(), Object.keys(source).sort()), Object.keys(world).join(' '));
  check('voxel codes are byte-identical', same(world.voxels.codes, WORLD.voxels.codes), `${world.voxels.codes.length} cells`);
  check('decor is deep-equal, in the same order', isDeepStrictEqual(world.decor, WORLD.decor), Object.entries(world.decor).map(([kind, spots]) => `${kind} ${spots.length}`).join(', '));
  check('machines and their boxes are deep-equal', isDeepStrictEqual(world.machines, WORLD.machines) && isDeepStrictEqual(world.machineBoxes, WORLD.machineBoxes), `${world.machines.length} machines`);
  check('machine cells and decor cells are equal', isDeepStrictEqual(world.machineCells, WORLD.machineCells) && isDeepStrictEqual(world.decorCells, WORLD.decorCells), `${world.machineCells.size} and ${world.decorCells.size}`);
}

{
  check('encoding is deterministic and survives a round trip', same(encodeWorld(WORLD), bytes) && same(encodeWorld(world), bytes));
  const shifted = new Uint8Array(bytes.length + 3);
  shifted.set(bytes, 3);
  check('a view at an unaligned offset decodes the same', isDeepStrictEqual(decodeWorld(shifted.subarray(3)), world));
}

{
  const error = (input) => { try { decodeWorld(input); return ''; } catch (e) { return e.message; } };
  const flipped = (offset) => { const copy = bytes.slice(); copy[offset] ^= 1; return copy; };
  const cases = [
    ['a wrong magic', flipped(0), /not a baked world/],
    ['a wrong version', flipped(4), /format version/],
    ['a wrong fingerprint', flipped(8), /block id table/],
    ['a truncated file', bytes.subarray(0, bytes.length - 1), /expected/],
    ['an empty file', new Uint8Array(0), /too short/],
  ];
  for (const [name, input, expected] of cases) {
    const message = error(input);
    check(`${name} throws`, expected.test(message), message);
  }
}

{
  const gzip = gzipSync(bytes, { level: 9 }).length;
  const brotli = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  check('at most 4 MB raw and 300 KB after brotli', bytes.length <= 4e6 && brotli <= 300e3, `raw ${bytes.length}, gzip ${gzip}, brotli ${brotli}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
