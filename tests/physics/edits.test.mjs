import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
process.env.NODE_ENV = 'development';
const W = new URL('../../src/world', import.meta.url).pathname;
const { CODES, GENERATED, WORLD, blockAt, changedCells, placeBlock, removeBlock, setVoxel, voxelAt, voxelIndex } = await import(W + '/map/index.ts');
const { applyEdits, checkEdits, diffEdits, formatEdits, mergeEdits, parseEdits } = await import(W + '/worldgen/edits.ts');
const { generateWorld } = await import(W + '/worldgen/generate.ts');
const { buildParts } = await import(W + '/worldgen/parts.ts');
const { editsText } = await import(W + '/build/saving.ts');

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const blueprint = ({ origin = [10, 1, 10], wall = 'brick' } = {}) => ({
  ground(voxels) {
    for (let x = -40; x <= 60; x++) for (let z = -40; z <= 60; z++) voxels.codes[voxelIndex(x, 0, z)] = CODES.sand;
  },
  parts: [
    {
      name: 'hall',
      origin,
      min: [-5, 0, -5],
      max: [5, 6, 5],
      build(at) {
        at.fill([-5, 0, -5], [5, 0, 5], 'smoothStone');
        if (wall) at.fill([-5, 1, -5], [5, 6, -5], wall);
      },
    },
    {
      name: 'tower',
      origin: [-20, 1, -20],
      min: [-2, 0, -2],
      max: [2, 12, 2],
      build(at) {
        at.fill([-2, 0, -2], [2, 12, 2], 'stone');
        at.fill([-1, 1, -1], [1, 12, 1], null);
      },
    },
  ],
});
const PLAN = blueprint();
const base = buildParts(PLAN).voxels;
const edited = (cells) => {
  const voxels = { codes: base.codes.slice() };
  for (const [x, y, z, id] of cells) setVoxel(voxels, x, y, z, id);
  return diffEdits(base, voxels, PLAN.parts);
};
const lines = (edits) => formatEdits(edits).split('\n').filter((line) => line && !line.startsWith('#'));
const fits = (text, plan = PLAN) => checkEdits(buildParts(plan).voxels, parseEdits(text), plan.parts);
const show = (list) => list.join(' | ') || 'no problems';
const thrown = (text) => { try { parseEdits(text); return ''; } catch (e) { return e.message; } };

const LANTERNS = [[8, 4, 6, 'lantern'], [9, 4, 6, 'lantern']];
const SAVED = edited([...LANTERNS, [30, 1, 30, 'barrel'], [10, 1, 10, 'glowstone'], [-20, 13, -18, undefined], [-22, 14, -22, 'lamp']]);
const TEXT = formatEdits(SAVED);

{
  const expected = [
    'hall -2 3 -4 air > lantern',
    'hall -1 3 -4 air > lantern',
    'hall 0 0 0 smoothStone > glowstone',
    'tower 0 12 2 stone > air',
    'world -22 14 -22 air > lamp',
    'world 30 1 30 air > barrel',
  ];
  check('edits are one sorted line per cell, in the coordinates of their part', isDeepStrictEqual(lines(SAVED), expected), show(lines(SAVED)));
  const shuffled = [3, 0, 5, 1, 4, 2].map((i) => SAVED[i]);
  check('format and parse survive a round trip and do not depend on the order', isDeepStrictEqual(parseEdits(TEXT), SAVED) && formatEdits(parseEdits(TEXT)) === TEXT && formatEdits(shuffled) === TEXT);
  const again = { codes: base.codes.slice() };
  applyEdits(again, SAVED, PLAN.parts);
  check('applying the edits and comparing again gives the same file, which fits', formatEdits(diffEdits(base, again, PLAN.parts)) === TEXT && fits(TEXT).length === 0, show(fits(TEXT)));
}

{
  for (const steps = generateWorld(PLAN, TEXT); !steps.next().done; );
  const save = () => formatEdits(diffEdits(GENERATED.world.voxels, WORLD.voxels, PLAN.parts));
  const untouched = save() === TEXT && GENERATED.world.voxels.codes !== WORLD.voxels.codes && blockAt(8, 4, 6) === 'lantern';
  const placed = placeBlock(12, 2, 12, 'planks') && lines(parseEdits(save())).length === SAVED.length + 1;
  const removed = removeBlock(12, 2, 12) && save() === TEXT;
  check('placing a block and removing it again leaves the file unchanged', untouched && placed && removed && changedCells() === 0);
  const own = removeBlock(8, 4, 6) && save() !== TEXT && placeBlock(8, 4, 6, 'lantern') && save() === TEXT;
  const wall = removeBlock(10, 3, 5) && save() !== TEXT && placeBlock(10, 3, 5, 'brick') && save() === TEXT;
  check('so does taking away a saved or a generated block and putting it back', own && wall && changedCells() === 0);
  for (const id of ['stone', 'planks', 'cobble']) { placeBlock(0, 1, 0, id); if (id !== 'cobble') removeBlock(0, 1, 0); }
  const extra = lines(parseEdits(save())).filter((line) => !TEXT.includes(line));
  check('a cell changed several times has one entry', isDeepStrictEqual(extra, ['world 0 1 0 air > cobble']), show(extra));
}

{
  const moved = blueprint({ origin: [35, 1, -15] });
  const { voxels } = buildParts(moved);
  applyEdits(voxels, parseEdits(TEXT), moved.parts);
  const at = (...cell) => voxelAt(voxels, ...cell);
  check('moving a part moves the edits in it', at(33, 4, -19) === 'lantern' && at(34, 4, -19) === 'lantern' && at(35, 1, -15) === 'glowstone' && at(8, 4, 6) === undefined && at(10, 1, 10) === undefined);
  check('an edit outside every part stays where it is', at(30, 1, 30) === 'barrel' && at(-22, 14, -22) === 'lamp');
  check('and every edit still fits', fits(TEXT, moved).length === 0, show(fits(TEXT, moved)));
}

{
  const text = formatEdits(edited(LANTERNS));
  const open = fits(text, blueprint({ wall: null }));
  check(
    'losing the wall behind two lanterns names the part, the coordinates and the blocks',
    open.length === 1 && /^2 added blocks hang in the air: /.test(open[0]) && open[0].includes('hall -2 3 -4 lantern') && open[0].includes('hall -1 3 -4 lantern'),
    show(open)
  );
  const swapped = fits(formatEdits(edited([[10, 3, 5, 'glowstone']])), blueprint({ wall: 'cobble' }));
  check('a changed remembered block is reported with both names', swapped.length === 1 && /^hall 0 2 -5 \(world 10 3 5\): .*\bbrick\b.*\bcobble\b/.test(swapped[0]), show(swapped));
}

{
  const floating = edited([[0, 20, 0, 'glowstone'], [0, 21, 0, 'lantern'], [1, 1, 0, 'barrel']]);
  const text = formatEdits(floating);
  const marked = ['world 0 20 0 air > glowstone floating', 'world 0 21 0 air > lantern floating', 'world 1 1 0 air > barrel'];
  check('a group built in the air is marked floating and passes', isDeepStrictEqual(lines(floating), marked) && isDeepStrictEqual(parseEdits(text), floating) && fits(text).length === 0, show(lines(floating)));
  const unmarked = fits(text.replaceAll(' floating', ''));
  check('the same group without the mark is reported', unmarked.length === 1 && /^2 added blocks hang/.test(unmarked[0]), show(unmarked));
}

{
  const reports = [
    ['a duplicate cell', 'hall 0 1 0 air > lantern\nhall 0 1 0 air > barrel', /^hall 0 1 0 .*more than one entry/],
    ['a cell written for its part and for the world', 'hall 0 1 0 air > lantern\nworld 10 2 10 air > lantern', /^world 10 2 10 .*more than one entry/],
    ['an unknown part', 'cellar 0 1 0 air > lantern', /^cellar 0 1 0: .*no part called cellar/],
    ['a cell outside the map', 'world 200 1 0 air > lantern', /^world 200 1 0 .*outside the map/],
    ['a cell above the map', 'hall 0 87 0 air > lantern', /^hall 0 87 0 .*outside the map/],
  ];
  for (const [name, text, expected] of reports) {
    const problems = fits(text);
    check(`${name} is reported`, problems.length === 1 && expected.test(problems[0]), show(problems));
  }
  const unknown = 'world 0 1 0 air > latern\nhall 0 1 0 toString > lantern\nworld 30 1 30 clay > plasterWhite';
  const listed = fits(unknown);
  const names = [/^world 0 1 0 \(world 0 1 0\): .*latern$/, /^hall 0 1 0 \(world 10 2 10\): .*toString$/, /^world 30 1 30 .*clay or plasterWhite$/];
  check('every unknown block is reported with its coordinates', listed.length === 3 && names.every((name, i) => name.test(listed[i])), show(listed));
  const skipped = { codes: base.codes.slice() };
  applyEdits(skipped, parseEdits(`${unknown}\nworld 0 2 0 air > lantern`), PLAN.parts);
  check('and only its line is left out of the world', lines(diffEdits(base, skipped, PLAN.parts)).join() === 'world 0 2 0 air > lantern floating' && formatEdits(parseEdits(unknown)).includes('air > latern\n'));
  check('a line that is no edit is reported', /<<<<<<< ours/.test(thrown('<<<<<<< ours\nworld 0 1 0 air > lantern')));
}

{
  const mine = [[7, 4, 6, 'lantern'], [31, 1, 30, 'barrel'], [40, 1, 40, 'cobble']];
  const theirs = [[12, 2, 12, 'planks'], [-20, 13, -22, undefined], [40, 1, 42, 'cobble'], [0, 30, 0, 'glowstone']];
  const all = [...LANTERNS, [30, 1, 30, 'barrel']];
  const dir = mkdtempSync(join(tmpdir(), 'edits-'));
  const file = (name, cells) => {
    const path = join(dir, name);
    writeFileSync(path, formatEdits(edited(cells)));
    return path;
  };
  const paths = [file('mine', [...all, ...mine]), file('base', all), file('theirs', [...all, ...theirs])];
  const merge = spawnSync('git', ['merge-file', '--union', '-p', ...paths], { encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  const merged = merge.status === 0 ? parseEdits(merge.stdout) : [];
  const expected = formatEdits(edited([...all, ...mine, ...theirs]));
  check('edits of two people in different places merge into one file with all of them', merged.length === 10 && formatEdits(merged) === expected, `${merged.length} edits ${merge.stderr}`);
  check('and the merged file fits', merged.length > 0 && fits(merge.stdout).length === 0, show(fits(merge.stdout)));
}

{
  const world = GENERATED.world;
  const rejected = (over) => editsText({ ...world, ...over }).then(() => '', (e) => e.message);
  check('the save uses the parts the page was built from', (await editsText()).includes('hall -2 3 -4 air > lantern'));
  check('a file that does not fit is never overwritten', /fix it first.*cellar/.test(await rejected({ problems: ['there is no part called cellar'] })));
}

{
  const machineCells = new Set([voxelIndex(10, 2, 10), voxelIndex(10, 3, 10)]);
  const inside = checkEdits(base, parseEdits('hall 0 1 0 air > lantern'), PLAN.parts, machineCells);
  check('a block inside a project table is reported', inside.length === 1 && /inside a project table/.test(inside[0]), show(inside));
  const above = parseEdits('hall 0 3 0 air > lantern');
  check('a project table holds a block', checkEdits(base, above, PLAN.parts, machineCells).length === 0 && checkEdits(base, above, PLAN.parts).length === 1);
  const wet = fits('hall 0 4 0 air > lantern\nhall 0 3 0 air > water');
  check('water holds no block', wet.length === 1 && /hall 0 4 0 lantern/.test(wet[0]), show(wet));
}

{
  const covering = [...PLAN.parts, { name: 'yard', origin: [0, 1, 0], min: [-30, 0, -30], max: [30, 20, 30], build() {} }];
  const voxels = { codes: base.codes.slice() };
  const saved = parseEdits(TEXT);
  applyEdits(voxels, saved, PLAN.parts);
  const kept = formatEdits(diffEdits(base, voxels, covering, { saved }));
  check('a saved edit stays with its part when another box covers it', kept === TEXT);
}

{
  const wing = ({ shift = 0, table = true } = {}) => ({
    ground: PLAN.ground,
    parts: [
      { name: 'keep', origin: [shift, 1, 0], min: [-6, 0, -6], max: [6, 8, 6], build(at) { at.fill([-6, 0, -6], [6, 8, -6], 'brick'); if (table) at.set(-1, 0, 3, 'stoneTableN'); } },
      { name: 'yard', origin: [0, 1, 0], min: [-12, 0, -12], max: [12, 10, 12], build(at) { at.set(10, 0, 10, 'barrel'); } },
    ],
  });
  const plan = wing();
  const built = buildParts(plan);
  const save = (cells, saved) => {
    const voxels = { codes: built.voxels.codes.slice() };
    for (const [x, y, z, id] of cells) setVoxel(voxels, x, y, z, id);
    return diffEdits(built.voxels, voxels, plan.parts, { saved, builders: built.builders });
  };
  const shelf = save([[2, 5, -5, 'planks'], [2, 5, -4, 'planks'], [2, 6, -4, 'lantern'], [6, 1, -6, undefined], [-10, 1, 8, 'barrel'], [10, 2, 10, 'lantern']]);
  const expected = ['keep 2 4 -5 air > planks', 'keep 2 4 -4 air > planks', 'keep 2 5 -4 air > lantern', 'keep 6 0 -6 brick > air', 'yard -10 0 8 air > barrel', 'yard 10 1 10 air > lantern'];
  check('an edit goes to the part that built what it hangs on, not to the last box around it', isDeepStrictEqual(lines(shelf), expected), show(lines(shelf)));
  const moved = wing({ shift: 1 });
  const after = buildParts(moved).voxels;
  applyEdits(after, shelf, moved.parts);
  check('so it moves with that part', voxelAt(after, 3, 5, -5) === 'planks' && voxelAt(after, 3, 6, -4) === 'lantern' && voxelAt(after, -10, 1, 8) === 'barrel' && fits(formatEdits(shelf), moved).length === 0, show(fits(formatEdits(shelf), moved)));

  const onTable = save([[0, 2, 3, 'lantern']]);
  const bare = fits(formatEdits(onTable), wing({ table: false }));
  check('a wide piece holds a block over any of its cells, and the block is reported when the piece goes', lines(onTable).join() === 'keep 0 1 3 air > lantern' && fits(formatEdits(onTable), plan).length === 0 && bare.length === 1 && /hang/.test(bare[0]), `${show(lines(onTable))}; ${show(bare)}`);
}

{
  const text = (...cells) => formatEdits(edited(cells));
  const [a, b, c, d] = [[8, 4, 6, 'lantern'], [30, 1, 30, 'barrel'], [12, 2, 12, 'planks'], [40, 1, 40, 'cobble']];
  check('a save on an unchanged file writes the text of the page', mergeEdits(text(a, b), text(a, b), text(b, c)) === text(b, c));
  check('a save keeps what was added and removed in the file meanwhile', mergeEdits(text(b, d), text(a, b), text(a, b, c)) === text(b, c, d));
  const clash = (() => { try { return mergeEdits(text(a, [30, 1, 30, 'cobble']), text(a, b), text(a, c, [30, 1, 30, 'urn'])); } catch (e) { return e.message; } })();
  check('a cell changed on both sides is named and nothing is written', /same cells: world 30 1 30\./.test(clash), clash);
}

{
  const script = spawnSync(process.execPath, [new URL('../../scripts/check-edits.ts', import.meta.url).pathname], { encoding: 'utf8' });
  check('scripts/check-edits.ts accepts the real map', script.status === 0, (script.stdout + script.stderr).trim());
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
