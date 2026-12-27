import { isDeepStrictEqual } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
const W = new URL('../../src/world', import.meta.url).pathname;
const { CODES, WORLD, decorSupportY, voxelIndex } = await import(W + '/map/index.ts');
const { BLUEPRINT } = await import(W + '/worldgen/blueprint.ts');
const { applyEdits } = await import(W + '/worldgen/edits.ts');
const { checkBlueprint, generateWorld } = await import(W + '/worldgen/generate.ts');
const { decodeWorld, encodeWorld } = await import(W + '/worldgen/bake.ts');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const same = (a, b) => Buffer.compare(a, b) === 0;

const FIXTURE = {
  ground(voxels) {
    for (let x = -20; x <= 20; x++) for (let z = -20; z <= 20; z++) for (let y = -8; y <= 0; y++) voxels.codes[voxelIndex(x, y, z)] = CODES[y < 0 ? 'stone' : 'sand'];
  },
  parts: [
    {
      name: 'hall',
      origin: [4, 1, -6],
      min: [-6, 0, -6],
      max: [6, 86, 6],
      build(at) {
        at.fill([-6, 0, -6], [6, 5, -6], 'brick');
        at.fill([-6, 5, -5], [6, 5, 6], 'slabSmoothTop');
        at.fill([6, 0, 6], [6, 86, 6], 'darkStone');
        at.set(0, 4, 0, 'lantern');
        at.set(2, 0, -5, 'stairBrickN');
        at.machine({ x: -3, y: 0, z: -4, rotationY: 0, projectIndex: 1 });
        at.machine({ x: 4, y: 0, z: 1, rotationY: -Math.PI / 2, projectIndex: 0 });
      },
    },
    {
      name: 'far-corner',
      origin: [199, -8, 199],
      min: [-2, 0, -2],
      max: [0, 95, 0],
      build(at) {
        at.fill([0, 0, 0], [0, 95, 0], 'glowstone');
        at.set(-2, 95, -2, 'water');
        at.set(-1, 0, 0, 'lava3');
      },
    },
  ],
};
const DECOR = {
  tufts: [{ x: -20, z: -20, v: 0 }, { x: 5, z: 12, v: 3 }, { x: 150, z: -200, v: 1, y: 12 }],
  flowers: [{ x: -9, z: 9, v: 2, y: 0.5 }, { x: 199, z: 199, v: 1, y: 7.9375 }],
  mushrooms: [{ x: 0, z: 14, v: 1, y: -3 }],
  rocks: [{ x: 11, z: -11, v: 255, y: 1 }, { x: -12, z: 3, v: 0, y: 1.25 }],
};

for (const steps = generateWorld(FIXTURE, 'hall 0 3 0 air > chain\nworld -15 1 -15 air > barrel\n'); !steps.next().done; );
for (const [kind, spots] of Object.entries(DECOR)) {
  for (const spot of spots) {
    WORLD.decor[kind].push(spot);
    const support = decorSupportY(spot);
    for (const y of [support, support + 1]) WORLD.decorCells.add(voxelIndex(spot.x, y, spot.z));
  }
}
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
  const { world: real, edits } = checkBlueprint();
  applyEdits(real.voxels, edits, BLUEPRINT.parts);
  const baked = encodeWorld(real);
  const gzip = gzipSync(baked, { level: 9 }).length;
  const brotli = brotliCompressSync(baked, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  check('the real world is at most 4 MB raw and 300 KB after brotli', baked.length <= 4e6 && brotli <= 300e3, `raw ${baked.length}, gzip ${gzip}, brotli ${brotli}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
