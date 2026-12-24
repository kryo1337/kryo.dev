import { createHash } from 'node:crypto';
import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url, { interopDefault: false });
const W = new URL('../../src/components/world', import.meta.url).pathname;
const map = { ...(await jiti.import(W + '/map.ts')), ...(await jiti.import(W + '/worldgen.ts')), ...(await jiti.import(W + '/generate.ts')) };
const terrain = await jiti.import(W + '/worldgen-terrain.ts');
const { WORLD_EDITS } = await jiti.import(W + '/world-edits.ts');
const { editExport } = await jiti.import(W + '/build.ts');
const { FRONTIER } = await jiti.import(W + '/ui/chunks.ts');
const { settleFluids } = await jiti.import(W + '/fluids.ts');
const { WORLD, EDITS, CODES, SIZE_Y, Y0, X0, Z0, buildWorld, generateWorld, applyWorldEdits, placeBlock, removeBlock, resetWorld, visibleDecor, mapVersions, decorSupportY, PLAYER_STATE, SEA_LEVEL } = map;
const { SURFACE, LIQUID, PLANTS, OPEN_SEA, ROW_ORDER, LAVA_SOURCE, terrainSteps } = terrain;

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const hash = (codes) => createHash('sha256').update(codes).digest('hex').slice(0, 16);
const TOP = Y0 + SIZE_Y - 1;
const inArena = (x, z) => Math.abs(x) <= 37 && Math.abs(z) <= 37;
const column = (x, z) => (x - X0) * 400 + z - Z0;
const { LIQUID_KIND, LIQUID_LEVEL } = map;
const LIQUIDS = new Set(map.LIQUID_CODES.flat());
const TERRAIN_IDS = new Set(['grass', 'grassFull', 'dirt', 'stone', 'snowCap'].map((id) => CODES[id]));
const FOOT = { x0: -14, x1: 23, z0: -37, z1: -12 };
const inFoot = (x, z) => x >= FOOT.x0 && x <= FOOT.x1 && z >= FOOT.z0 && z <= FOOT.z1;

const arena = buildWorld();
applyWorldEdits(arena.voxels, WORLD_EDITS);
let longest = 0, steps = 0;
{
  const gen = generateWorld(FRONTIER);
  for (;;) {
    const t = performance.now();
    const done = gen.next().done;
    longest = Math.max(longest, performance.now() - t);
    if (done) break;
    steps++;
  }
}
const codes = WORLD.voxels.codes;
const generated = hash(codes);
const surface = SURFACE.slice();
const liquid = LIQUID.slice();
const at = (x, y, z) => (x < X0 || x >= X0 + 400 || z < Z0 || z >= Z0 + 400 || y < Y0 || y > TOP ? 0 : codes[column(x, z) * SIZE_Y + y - Y0]);
const GROUND = new Set(['grass', 'dirt', 'stone', 'snowCap', 'path', 'sand'].map((id) => CODES[id]));
for (const [x, , z] of WORLD_EDITS) {
  if (inArena(x, z)) continue;
  let y = TOP;
  while (y > Y0 && !GROUND.has(at(x, y, z))) y--;
  surface[column(x, z)] = y;
  let top = TOP;
  while (top >= Y0 && !LIQUID_KIND[at(x, top, z)]) top--;
  liquid[column(x, z)] = top < Y0 ? -128 : top;
}
console.log(`generated in ${steps} steps, longest ${longest.toFixed(1)} ms, store ${generated}`);

{
  let diff = 0, flows = 0;
  for (let x = -37; x <= 37; x++) for (let z = -37; z <= 37; z++) for (let y = 0; y <= TOP; y++) {
    const code = at(x, y, z), own = map.voxelCode(arena.voxels, x, y, z);
    if (code === own) continue;
    if (!own && LIQUID_KIND[code] === 1 && LIQUID_LEVEL[code] && inFoot(x, z)) flows++;
    else diff++;
  }
  const trunks = [[-18, 14], [-18, 18], [25, -22], [14, -18]].filter(([x, z]) => [1, 2, 3, 4].some((y) => [CODES.log, CODES.logBirch].includes(at(x, y, z))));
  check('arena: every cell at y >= 0 equals the arena generator except the empty stream bed in the footprint that the stream fills with flowing water, the four cleared trees stay cleared', diff === 0 && flows > 0 && trunks.length === 0, `differing cells ${diff}, flowing cells added ${flows}, trunks left ${trunks.length}`);
}

{
  const cells = [];
  const pristine = buildWorld();
  for (let x = -37; x <= 37; x++) for (let z = -37; z <= 37; z++) if (!inFoot(x, z)) for (let y = 0; y <= TOP; y++) cells.push(map.voxelCode(pristine.voxels, x, y, z));
  const decor = Object.entries(pristine.decor).map(([kind, spots]) => [kind, spots.filter((s) => !inFoot(s.x, s.z))]);
  const outside = createHash('sha256').update(Uint8Array.from(cells)).update(JSON.stringify(decor)).digest('hex').slice(0, 16);
  check(`arena: cells and decor outside the lake and stream footprint x ${FOOT.x0}..${FOOT.x1}, z ${FOOT.z0}..${FOOT.z1} match the recorded arena`, outside === 'd3ee2f02b43b58d7', outside);
}

{
  let voids = 0, sample = '';
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    const top = inArena(x, z) ? 0 : surface[column(x, z)];
    for (let y = Y0; y <= top; y++) {
      const c = at(x, y, z);
      if (!c || (LIQUIDS.has(c) && !inArena(x, z))) { voids++; sample ||= `(${x},${y},${z})`; }
    }
  }
  check('no void: every column is solid from the bottom of the store to its surface', voids === 0, `holes ${voids} ${sample}`);
}

{
  let water = 0, lava = 0, mixed = 0, cells = 0, flows = 0, sample = '';
  const firstBelow = (x, y, z) => { for (let k = y; k >= Y0; k--) if (at(x, k, z)) return at(x, k, z); return 0; };
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    if (inArena(x, z) && !inFoot(x, z)) continue;
    for (let y = Y0; y <= TOP; y++) {
      const code = at(x, y, z);
      if (!LIQUIDS.has(code)) continue;
      cells++;
      if (LIQUID_LEVEL[code]) flows++;
      const kind = LIQUID_KIND[code];
      const below = at(x, y - 1, z);
      if (!below) { if (kind === 1) water++; else lava++; sample ||= `(${x},${y},${z}) below`; continue; }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < X0 || nx >= X0 + 400 || nz < Z0 || nz >= Z0 + 400) continue;
        const n = at(nx, y, nz);
        if (LIQUIDS.has(n) && LIQUID_KIND[n] !== kind) mixed++;
        if (n || LIQUID_LEVEL[code]) continue;
        if (kind === 1 && !(LIQUIDS.has(below) && LIQUIDS.has(firstBelow(nx, y, nz)))) { water++; sample ||= `(${x},${y},${z}) side`; }
        if (kind === 2 && !LIQUIDS.has(below)) { lava++; sample ||= `(${x},${y},${z}) side`; }
      }
    }
  }
  check('liquids outside the arena and in the lake and stream footprint are contained: nothing floats, still water only spills over a step onto more water, still lava only falls over its own column, they never touch', water === 0 && lava === 0 && mixed === 0, `${cells} liquid cells (${flows} flowing), water leaks ${water}, lava leaks ${lava}, lava-water contacts ${mixed} ${sample}`);
}

{
  let bad = 0;
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    if (Math.min(x - X0, X0 + 399 - x, z - Z0, Z0 + 399 - z) >= OPEN_SEA) continue;
    const c = column(x, z);
    if (liquid[c] !== SEA_LEVEL || surface[c] > -3 || at(x, SEA_LEVEL, z) !== CODES.water || at(x, SEA_LEVEL + 1, z)) bad++;
  }
  check(`outer ${OPEN_SEA}-block ring is open sea at least 3 deep with nothing above the water`, bad === 0, `bad columns ${bad}`);
}

{
  const arenaTop = (x, z) => { for (let y = 30; y >= 0; y--) if (TERRAIN_IDS.has(at(x, y, z))) return y; return 0; };
  const steps = { E: 0, W: 0, S: 0, N: 0 };
  for (let i = -37; i <= 37; i++) {
    steps.E = Math.max(steps.E, Math.abs(surface[column(38, i)] - arenaTop(37, i)));
    steps.W = Math.max(steps.W, Math.abs(surface[column(-38, i)] - arenaTop(-37, i)));
    steps.S = Math.max(steps.S, Math.abs(surface[column(i, 38)] - arenaTop(i, 37)));
    steps.N = Math.max(steps.N, Math.abs(surface[column(i, -38)] - arenaTop(i, -37)));
  }
  check('seam: the terrain meets the arena edge with at most a one-block step on every side', Object.values(steps).every((s) => s <= 1), JSON.stringify(steps));
}

{
  let worst = 0, sample = '';
  for (const [dx, dz] of [[1, 0], [0, 1]]) for (let a = X0; a < X0 + 399; a++) {
    let run = 0, sign = 0;
    for (let b = Z0; b < Z0 + 400; b++) {
      const [x, z] = dx ? [a, b] : [b, a];
      const d = inArena(x, z) || inArena(x + dx, z + dz) ? 0 : surface[column(x, z)] - surface[column(x + dx, z + dz)];
      run = Math.abs(d) < 8 ? 0 : Math.sign(d) === sign ? run + 1 : 1;
      sign = Math.sign(d);
      if (run > worst) { worst = run; sample = `(${x},${z})`; }
    }
  }
  check('no straight sheer cliffs: outside the arena never 7 or more neighbouring columns drop 8 or more blocks across the same grid line', worst < 7, `longest run ${worst} ending at ${sample}`);
}

const topAt = (x, z) => (x < X0 || x >= X0 + 400 || z < Z0 || z >= Z0 + 400 ? -Infinity : Math.max(surface[column(x, z)], liquid[column(x, z)]));
const groundAround = (x, z) => Math.max(topAt(x, z), topAt(x + 1, z), topAt(x - 1, z), topAt(x, z + 1), topAt(x, z - 1));

const LOGS = new Set([CODES.log, CODES.logBirch]);
const LEAVES = new Set([CODES.leaves, CODES.leavesOrange, CODES.leavesPine, CODES.leavesPink]);
const SPAWN_EYE = [map.SPAWN[0], map.SPAWN[1] + 1.62, map.SPAWN[2]];
const seen = (x, y, z) => {
  const d = [x + 0.5 - SPAWN_EYE[0], y + 0.5 - SPAWN_EYE[1], z + 0.5 - SPAWN_EYE[2]];
  const n = Math.ceil(Math.hypot(...d) * 8);
  for (let i = 1; i < n; i++) {
    const px = Math.floor(SPAWN_EYE[0] + (d[0] * i) / n), py = Math.floor(SPAWN_EYE[1] + (d[1] * i) / n), pz = Math.floor(SPAWN_EYE[2] + (d[2] * i) / n);
    if (px === x && py === y && pz === z) return true;
    if (at(px, py, pz) && !LIQUID_KIND[at(px, py, pz)]) return false;
  }
  return true;
};

{
  const ground = (x, z) => {
    if (!inArena(x, z)) return surface[column(x, z)];
    let y = 30;
    while (y > 0 && !TERRAIN_IDS.has(at(x, y, z))) y--;
    return y;
  };
  const trunks = new Map();
  let low = 0, bushes = 0, sample = '';
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    const h = ground(x, z);
    let run = 0;
    while (LOGS.has(at(x, h + 1 + run, z))) run++;
    if (run >= 3) trunks.set(column(x, z), run);
    if (inArena(x, z)) continue;
    const bush = LEAVES.has(at(x, h + 1, z)) && !at(x, h + 2, z) && at(x, h, z) === CODES.grass;
    if (bush) bushes++;
    for (let y = h + (bush ? 2 : 1); y < groundAround(x, z) + 3; y++) if (LEAVES.has(at(x, y, z))) { low++; sample ||= `(${x},${y},${z})`; }
  }
  check('trees: every leaf outside the arena hangs at least 3 blocks above the ground or water of its column and its four neighbours, except single bushes standing on grass, and there are bushes', low === 0 && bushes > 200, `low leaf cells ${low}, bushes ${bushes} ${sample}`);
  const coords = (c) => [Math.floor(c / 400) + X0, (c % 400) + Z0];
  let rim = 0, close = 0, crowded = 0;
  for (const c of trunks.keys()) {
    const [x, z] = coords(c);
    if (!inArena(x, z) && Math.max(Math.abs(x), Math.abs(z)) - 37 < 4) rim++;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if ((dx || dz) && trunks.has(column(x + dx, z + dz))) { close++; sample ||= `(${x},${z})`; }
  }
  const oaks = map.BIG_OAKS.filter(([x, z]) => trunks.get(column(x, z)) >= 9);
  for (const [x, z] of oaks) for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) if ((dx || dz) && trunks.has(column(x + dx, z + dz))) crowded++;
  check('trees: trunks on the island and in the arena stand at least 4 apart, none within 3 of the arena edge outside it, at least 8 big oaks with trunks of 9 or more and no other trunk within 6 of them', trunks.size > 1500 && rim === 0 && close === 0 && oaks.length >= 8 && crowded === 0, `${trunks.size} trees, near the rim ${rim}, closer than 4 ${close / 2}, big oaks ${oaks.length}, trunks near a big oak ${crowded} ${sample}`);
  let side = 0, floating = 0;
  sample = '';
  for (let x = X0 + 1; x < X0 + 399; x++) for (let z = Z0 + 1; z < Z0 + 399; z++) {
    for (let y = Y0 + 1; y <= TOP; y++) {
      if (!LOGS.has(at(x, y, z))) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => LOGS.has(at(x + dx, y, z + dz)))) { side++; sample ||= `(${x},${y},${z})`; }
      const below = at(x, y - 1, z);
      if (!LOGS.has(below) && !GROUND.has(below) && !TERRAIN_IDS.has(below) && ![[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([dx, dz]) => LOGS.has(at(x + dx, y - 1, z + dz)))) { floating++; sample ||= `(${x},${y},${z})`; }
    }
  }
  check('trees: no log lies beside another log, every log rests on the ground or a log under it, and branch and fork logs on a log diagonally under them', side === 0 && floating === 0, `side by side ${side}, floating ${floating} ${sample}`);
  const groves = map.GROVES.map((g) => [...trunks.keys()].map(coords).filter(([x, z]) => Math.hypot((x - g.x) / g.rx, (z - g.z) / g.rz) < 1));
  let packed = 0;
  for (const grove of groves) for (const [x, z] of grove) for (const [ox, oz] of grove) if ((x !== ox || z !== oz) && Math.max(Math.abs(x - ox), Math.abs(z - oz)) < 6) packed++;
  const counts = groves.map((g) => g.length);
  let pink = 0, stray = 0, visible = 0;
  for (let x = X0 + 5; x < X0 + 395; x++) for (let z = Z0 + 5; z < Z0 + 395; z++) for (let y = Y0; y <= TOP; y++) {
    if (at(x, y, z) !== CODES.leavesPink) continue;
    pink++;
    let near = false;
    for (let dx = -5; dx <= 5 && !near; dx++) for (let dz = -5; dz <= 5 && !near; dz++) near = map.inGrove(x + dx, z + dz);
    if (!near) { stray++; sample ||= `(${x},${y},${z})`; }
    if (Math.abs(x + 0.5 - SPAWN_EYE[0]) <= SPAWN_EYE[2] - z - 0.5 && seen(x, y, z)) visible++;
  }
  check('groves: pink leaves grow only in the groves, the first grove has at least 28 trees and every other at least 12, grove trees stand at least 6 apart, and at least 176 pink leaves are seen from the spawn eye looking north within 45 degrees', counts.length >= 2 && counts[0] >= 28 && counts.every((n) => n >= 12) && packed === 0 && pink > 0 && stray === 0 && visible >= 176, `pink trees per grove ${counts.join('/')}, closer than 6 ${packed / 2}, ${pink} pink leaves, outside the groves ${stray}, seen from the spawn ${visible} ${sample}`);
  let cells = 0;
  const columns = new Set();
  for (let x = 8; x <= 36; x++) for (let z = -79; z <= -20; z++) for (let y = Y0; y <= TOP; y++) {
    if (LIQUID_KIND[at(x, y, z)] === 1 && seen(x, y, z)) { cells++; columns.add(column(x, z)); }
  }
  check('waterfall: from the spawn eye at least as much of the stream and waterfall is seen as before the trees moved, 287 water cells in 168 columns', cells >= 287 && columns.size >= 168, `${cells} water cells in ${columns.size} columns`);
}

{
  const bare = buildWorld();
  for (const run = terrainSteps(bare.voxels); !run.next().done; );
  const VEG = new Set([...LOGS, ...LEAVES]);
  const edited = new Set(WORLD_EDITS.slice(0, map.ROWS_BEFORE_TREES).map(([x, , z]) => column(x, z)));
  const named = new Set(WORLD_EDITS.slice(map.ROWS_BEFORE_TREES).map(([x, y, z]) => map.voxelIndex(x, y, z)));
  let inEdited = 0, changed = 0, buried = 0, sample = '';
  for (let i = 0; i < codes.length; i++) {
    const veg = VEG.has(codes[i]);
    if ((veg || VEG.has(bare.voxels.codes[i])) && codes[i] !== bare.voxels.codes[i] && !named.has(i)) changed++;
    if (!veg) continue;
    const y = (i % SIZE_Y) + Y0, c = (i - (i % SIZE_Y)) / SIZE_Y, x = Math.floor(c / 400) + X0, z = (c % 400) + Z0;
    if (edited.has(c)) { inEdited++; sample ||= `(${x},${y},${z})`; }
    if (LEAVES.has(codes[i]) && (GROUND.has(codes[i + 1]) || TERRAIN_IDS.has(codes[i + 1]) || (!inArena(x, z) && y <= surface[c]))) { buried++; sample ||= `(${x},${y},${z})`; }
  }
  check('trees: no log or leaf in a column touched by a world edit row made before the trees were planted, logs and leaves are the same with and without the rows except in cells a later row names, and no leaf lies inside the ground', inEdited === 0 && changed === 0 && buried === 0, `in edited columns ${inEdited}, changed by the rows ${changed}, buried leaves ${buried} ${sample}`);
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const topId = (x, z) => at(x, surface[column(x, z)], z);
const groundY = (x, z) => {
  let y = TOP;
  while (y > Y0 && !GROUND.has(at(x, y, z)) && !TERRAIN_IDS.has(at(x, y, z))) y--;
  return y;
};
const wetTop = (x, z) => {
  for (let y = TOP; y > groundY(x, z); y--) if (LIQUIDS.has(at(x, y, z))) return { y, kind: LIQUID_KIND[at(x, y, z)], flowing: LIQUID_LEVEL[at(x, y, z)] > 0 };
  return null;
};
const edited = new Set(WORLD_EDITS.map(([x, , z]) => column(x, z)));
const components = (fits, keep = () => true) => {
  const seen = new Uint8Array(400 * 400);
  const small = [];
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    if (seen[column(x, z)] || !fits(x, z)) continue;
    seen[column(x, z)] = 1;
    const stack = [[x, z]];
    let size = 0, kept = false;
    while (stack.length) {
      const [px, pz] = stack.pop();
      size++;
      kept ||= keep(px, pz);
      for (const [dx, dz] of N8) {
        const nx = px + dx, nz = pz + dz;
        if (nx < X0 || nx >= X0 + 400 || nz < Z0 || nz >= Z0 + 400 || seen[column(nx, nz)] || !fits(nx, nz)) continue;
        seen[column(nx, nz)] = 1;
        stack.push([nx, nz]);
      }
    }
    if (kept) small.push([x, z, size]);
  }
  return small;
};

for (const [name, kind, box, keep] of [
  ['stream', 1, { x0: 2, x1: 34, z0: -59, z1: -22 }, (x, z, w) => !(inArena(x, z) && w.y <= 0 && !w.flowing)],
  ['lava', 2, { x0: -50, x1: -30, z0: 40, z1: 66 }, () => true],
]) {
  const stream = new Set();
  for (let x = box.x0; x <= box.x1; x++) for (let z = box.z0; z <= box.z1; z++) {
    const w = wetTop(x, z);
    if (w && w.kind === kind && keep(x, z, w)) stream.add(column(x, z));
  }
  const bank = new Map();
  for (let x = box.x0; x <= box.x1; x++) for (let z = box.z0; z <= box.z1; z++) {
    const c = column(x, z);
    if (wetTop(x, z) || (inArena(x, z) && !inFoot(x, z)) || (kind === 2 && edited.has(c))) continue;
    let d = 99;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (stream.has(column(x + dx, z + dz))) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dz)));
    if (d <= 4 && !(kind === 2 && d > 2 && terrain.flags[c] & terrain.ROCK)) bank.set(c, [x, z, d, groundY(x, z)]);
  }
  let next = 0, sum = 0, high = 0, steps = 0, small = 0, big = 0, top = 0, sample = '';
  for (const [, [x, z, d, h]] of bank) {
    const level = Math.max(...N4.map(([dx, dz]) => wetTop(x + dx, z + dz)?.y ?? -Infinity));
    if (level > -Infinity) {
      next++;
      sum += h - level;
      if (h - level > 2) { high++; sample ||= `(${x},${z}) high`; }
    }
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const n = bank.get(column(x + dx, z + dz));
      if (!n) continue;
      steps++;
      if (Math.abs(h - n[3]) <= 1) small++;
      if (Math.abs(h - n[3]) > 2) { big++; sample ||= `(${x},${z}) step`; }
    }
    const id = at(x, h, z);
    if (id !== CODES.grass && !(kind === 2 && d <= 2 && (id === CODES.stone || id === CODES.path))) { top++; sample ||= `(${x},${z}) top`; }
  }
  check(`${name} banks: within 4 columns of the ${name} the ground next to it is at most 2 above it and 1.5 on average, no step over 2, 80% of steps at most 1, grass on top${kind === 2 ? ' or stone and gravel within 2 columns' : ''}`, next > 0 && high === 0 && sum / next <= 1.5 && big === 0 && small >= 0.8 * steps && top === 0, `${bank.size} bank columns, ${next} next to it averaging ${(sum / next).toFixed(2)}, too high ${high}, steps over 2 ${big}, small steps ${small}/${steps}, other tops ${top} ${sample}`);
}

{
  const lava = new Set();
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    const c = column(x, z);
    if ((liquid[c] > -100 || edited.has(c)) && wetTop(x, z)?.kind === 2) lava.add(c);
  }
  let islands = 0, sample = '';
  for (let x = X0 + 1; x < X0 + 399; x++) for (let z = Z0 + 1; z < Z0 + 399; z++) {
    const c = column(x, z);
    if (lava.has(c) || inArena(x, z)) continue;
    const [e, w, s, n] = N4.map(([dx, dz]) => lava.has(column(x + dx, z + dz)));
    if (e + w + s + n >= 3 || (e && w) || (s && n)) { islands++; sample ||= `(${x},${z})`; }
  }
  check('lava: no land column outside the arena has lava on 3 or 4 sides or on two opposite sides', lava.size > 100 && islands === 0, `${lava.size} lava columns, islands ${islands} ${sample}`);
}

{
  let pillars = 0, pits = 0, sample = '';
  for (let x = X0 + 2; x < X0 + 398; x++) for (let z = Z0 + 2; z < Z0 + 398; z++) {
    if (N8.some(([dx, dz]) => inArena(x + dx, z + dz)) || inArena(x, z)) continue;
    const c = column(x, z);
    if (liquid[c] > surface[c]) continue;
    const tops = N8.map(([dx, dz]) => topAt(x + dx, z + dz));
    if (surface[c] >= Math.max(...tops) + 2) { pillars++; sample ||= `(${x},${z}) pillar`; }
    if (surface[c] <= Math.min(...tops) - 2) { pits++; sample ||= `(${x},${z}) pit`; }
  }
  check('no pillars or pits: no land column outside the arena stands 2 or more above or below all of its 8 neighbours', pillars === 0 && pits === 0, `pillars ${pillars}, pits ${pits} ${sample}`);
}

{
  const untouched = (x, z) => !edited.has(column(x, z));
  const stone = components((x, z) => !inArena(x, z) && topId(x, z) === CODES.stone, untouched).filter(([, , size]) => size < 8);
  check('stone tops: every patch of stone ground outside the arena covers at least 8 columns unless world edit rows made all of it', stone.length === 0, `small patches ${stone.length} ${stone.slice(0, 4).map((s) => `(${s})`).join(' ')}`);
  let count = 0;
  const gravel = components((x, z) => !inArena(x, z) && topId(x, z) === CODES.path && ++count, untouched).filter(([, , size]) => size < 6);
  check('gravel: outside the arena gravel only lies in patches of at least 6 columns unless world edit rows made all of it', count > 5000 && gravel.length === 0, `${count} gravel columns, small patches ${gravel.length} ${gravel.slice(0, 4).map((s) => `(${s})`).join(' ')}`);
}

{
  const land = (x, z) => !inArena(x, z) && liquid[column(x, z)] <= surface[column(x, z)] && topId(x, z) === CODES.sand && !(terrain.flags[column(x, z)] & terrain.BEACH);
  const placed = new Set(WORLD_EDITS.filter((row) => row[3] === 'sand').map(([x, , z]) => column(x, z)));
  let cells = 0, high = 0, steep = 0, sample = '';
  for (let x = X0 + 3; x < X0 + 397; x++) for (let z = Z0 + 3; z < Z0 + 397; z++) {
    if (!land(x, z)) continue;
    cells++;
    const h = surface[column(x, z)];
    let level = -Infinity;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const w = wetTop(x + dx, z + dz);
      if (w?.kind === 1) level = Math.max(level, w.y);
    }
    if (!placed.has(column(x, z)) && h > level + 1) { high++; sample ||= `(${x},${z}) high`; }
    if (!placed.has(column(x, z)) && N4.some(([dx, dz]) => liquid[column(x + dx, z + dz)] <= surface[column(x + dx, z + dz)] && Math.abs(surface[column(x + dx, z + dz)] - h) > 1)) { steep++; sample ||= `(${x},${z}) steep`; }
  }
  const sandy = (x, z) => !inArena(x, z) && topId(x, z) === CODES.sand && !(terrain.flags[column(x, z)] & terrain.BEACH);
  const small = components(sandy, land).filter(([x, z, size]) => size < 4 && !placed.has(column(x, z)));
  check('sand: away from the sea beaches sand only lies at most 1 above water within 3 columns, on flat shore and in patches of at least 4 columns unless a world edit row placed it', cells > 0 && high === 0 && steep === 0 && small.length === 0, `${cells} shore sand columns, too high ${high}, steep ${steep}, small patches ${small.length} ${sample}`);
}

{
  const SY = SIZE_Y, N = 400, LIM = map.WORLD_EDGE;
  const solid = (i) => map.SOLID[codes[i]] === 1 || WORLD.machineCells.has(i);
  const wet = (i) => LIQUIDS.has(codes[i]);
  const free = (i) => i % SY === SY - 1 || !solid(i);
  const valid = (i) => i % SY >= 1 && i % SY < SY - 2 && !solid(i) && !solid(i + 1);
  const cell = (x, z, k) => ((x - X0) * N + z - Z0) * SY + k;
  const ceiling = new Int16Array(N * N);
  for (let x = X0; x < X0 + N; x++) for (let z = Z0; z < Z0 + N; z++) ceiling[column(x, z)] = Math.max(Math.abs(x), Math.abs(z)) <= 38 ? SY : groundAround(x, z) + 3 - Y0;
  const moves = (i) => {
    const out = [];
    const k = i % SY, c = (i - k) / SY, x = Math.floor(c / N) + X0, z = (c % N) + Z0;
    const below = solid(i - 1), inLiquid = wet(i), surfaceCell = inLiquid && !wet(i + 1);
    if (!below) out.push(i - 1);
    if (!below && !inLiquid) return out;
    if (inLiquid && wet(i + 1) && free(i + 2)) out.push(i + 1);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (Math.abs(x + dx + 0.5) > LIM || Math.abs(z + dz + 0.5) > LIM) continue;
      const j = cell(x + dx, z + dz, k);
      if (!solid(j) && !solid(j + 1)) out.push(j);
      else if (solid(j) && !solid(j + 1) && free(j + 2) && free(i + 2) && ((below && !inLiquid) || (surfaceCell && !wet(j + 1)))) out.push(j + 1);
    }
    return out;
  };
  const home = new Uint8Array(codes.length);
  const spawn = cell(Math.floor(map.SPAWN[0]), Math.floor(map.SPAWN[2]), Math.floor(map.SPAWN[1]) - Y0);
  const queue = [spawn];
  home[spawn] = 1;
  while (queue.length) {
    const s = queue.pop();
    const k = s % SY, c = (s - k) / SY, x = Math.floor(c / N) + X0, z = (c % N) + Z0;
    const from = [s + 1, s - 1];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(x + dx + 0.5) < LIM && Math.abs(z + dz + 0.5) < LIM) from.push(cell(x + dx, z + dz, k), cell(x + dx, z + dz, k) - 1);
    for (const p of from) {
      if (home[p] || !valid(p) || (p % SY > ceiling[(p - (p % SY)) / SY] && !wet(p) && !solid(p - 1))) continue;
      if (moves(p).includes(s)) { home[p] = 1; queue.push(p); }
    }
  }
  let cells = 0, lava = 0, traps = 0, sample = '';
  for (let x = -LIM; x < LIM; x++) for (let z = -LIM; z < LIM; z++) for (let k = 1; k < SY - 2; k++) {
    const i = cell(x, z, k);
    if (!wet(i) || !valid(i)) continue;
    cells++;
    if (LIQUID_KIND[codes[i]] === 2) lava++;
    if (!home[i]) { traps++; sample ||= `(${x},${k + Y0},${z})`; }
  }
  check('no liquid traps: from every water or lava cell a player swims and climbs back to the spawn, leaving liquid only onto a bank level with its surface under two free blocks', traps === 0 && lava > 0, `${cells} liquid cells, ${lava} lava, traps ${traps} ${sample}`);
}

{
  const wet = (x, y, z) => LIQUID_KIND[at(x, y, z)] === 1;
  let lake = 0, deep = 0;
  for (let x = FOOT.x0; x <= FOOT.x1; x++) for (let z = -27; z <= -13; z++) {
    if (wet(x, 0, z) && !wet(x, 1, z)) lake++;
    if (wet(x, -2, z)) deep++;
  }
  let spring = null;
  for (let x = 24; x <= 40; x++) for (let z = -90; z <= -74; z++) for (let y = TOP; y > 0; y--) if (wet(x, y, z) && (!spring || y > spring[1])) spring = [x, y, z];
  let tallest = 0;
  for (let x = 20; x <= 40; x++) for (let z = -80; z <= -55; z++) {
    let run = 0;
    for (let y = TOP; y >= 0; y--) {
      const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => !at(x + dx, y, z + dz));
      run = wet(x, y, z) && LIQUID_LEVEL[at(x, y, z)] === map.FALLING && (open || run) ? run + 1 : 0;
      tallest = Math.max(tallest, run);
    }
  }
  const seen = new Set([spring.join()]);
  const queue = [spring];
  let reached = false;
  while (queue.length && !reached) {
    const [x, y, z] = queue.pop();
    if (y <= 0 && x <= 14 && z >= -27 && z <= -13) reached = true;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
      const n = [x + dx, y + dy, z + dz];
      if (wet(...n) && !seen.has(n.join())) { seen.add(n.join()); queue.push(n); }
    }
  }
  check('lake and waterfall: a lake behind the north machines, a tall falling column on the hill to the north-east, and the water runs from its spring down into the lake', lake >= 150 && deep >= 20 && spring && spring[1] >= 38 && tallest >= 9 && reached, `lake surface ${lake}, 3-deep cells ${deep}, spring ${spring}, tallest falling column ${tallest}, spring reaches lake ${reached}`);
}

{
  const coords = (i) => { const k = i % SIZE_Y, c = (i - k) / SIZE_Y; return [Math.floor(c / 400) + X0, k + Y0, (c % 400) + Z0]; };
  const STEPS = [1, -1, SIZE_Y, -SIZE_Y, SIZE_Y * 400, -SIZE_Y * 400];
  let spring = null;
  for (let x = 24; x <= 40; x++) for (let z = -90; z <= -74; z++) for (let y = TOP; y > 0; y--) if (LIQUID_KIND[at(x, y, z)] === 1 && (!spring || y > spring[1])) spring = [x, y, z];
  const lake = (x, y, z, code) => inFoot(x, z) && y <= 0 && !LIQUID_LEVEL[code];
  const reach = (start, kind, end) => {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const i = stack.pop();
      if (end(...coords(i), codes[i])) continue;
      for (const d of STEPS) if (!seen.has(i + d) && LIQUID_KIND[codes[i + d]] === kind) { seen.add(i + d); stack.push(i + d); }
    }
    return seen;
  };
  const water = reach(map.voxelIndex(...spring), 1, lake);
  const lava = reach(map.voxelIndex(LAVA_SOURCE.x, LAVA_SOURCE.y, LAVA_SOURCE.z), 2, () => false);
  const inFountain = (x, y, z) => Math.abs(x) <= 4 && Math.abs(z) <= 4 && y >= 0;
  const flows = [];
  const cascades = [];
  for (let i = 0; i < codes.length; i++) if (LIQUID_LEVEL[codes[i]]) (inFountain(...coords(i)) ? cascades : flows).push(i);
  const flowing = (set) => [...set].filter((i) => LIQUID_LEVEL[codes[i]]);
  const lowest = Math.min(...flowing(lava).map((i) => coords(i)[1]));
  const placed = new Set(WORLD_EDITS.filter((row) => row[3] === 'lava').map(([x, y, z]) => map.voxelIndex(x, y, z)));
  const still = (set, allowed) => [...set].filter((i) => !LIQUID_LEVEL[codes[i]] && !placed.has(i) && !allowed(...coords(i), codes[i])).length;
  const pool = (x, y, z) => x >= 24 && x <= 40 && z >= -90 && z <= -74 && y >= spring[1] - 3;
  const well = (x, y, z) => Math.abs(x - LAVA_SOURCE.x) <= 2 && Math.abs(z - LAVA_SOURCE.z) <= 2 && y === LAVA_SOURCE.y;
  const strayWater = still(water, (x, y, z, code) => pool(x, y, z) || lake(x, y, z, code));
  const strayLava = still(lava, (x, y, z) => well(x, y, z) || y <= lowest);
  const orphans = flows.filter((i) => !water.has(i) && !lava.has(i)).length;
  check('streams: the spring stream and the lava stream are flowing water and lava from their spring pool and lava well down to the lake and the lava pool, no other still cells on the way except lava sources placed by a world edit row, and no flowing cell anywhere cut off from them', flowing(water).length > 300 && flowing(lava).length > 150 && strayWater === 0 && strayLava === 0 && orphans === 0, `${flowing(water).length} flowing water and ${flowing(lava).length} flowing lava cells, stray still water ${strayWater}, stray still lava ${strayLava}, orphan flowing cells ${orphans}`);
  const edits = new Set([...water, ...lava]);
  for (const i of flows) for (const d of STEPS) if (LIQUID_KIND[codes[i + d]] && !LIQUID_LEVEL[codes[i + d]]) edits.add(i + d);
  const changes = settleFluids(WORLD.voxels, [...edits].map((index) => ({ index, code: codes[index] })), (i) => WORLD.machineCells.has(i));
  check('streams are settled: re-settling every cell of both streams and every still cell they touch changes nothing', changes !== null && changes.length === 0, `${edits.size} cells re-settled, ${changes === null ? 'refused' : `${changes.length} changes`}`);
  const basin = [];
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (let y = 0; y <= TOP; y++) if (LIQUID_KIND[at(x, y, z)]) basin.push(map.voxelIndex(x, y, z));
  const poured = new Set(basin.filter((i) => !LIQUID_LEVEL[codes[i]] && coords(i)[1] > 1));
  const pour = [...poured];
  while (pour.length) {
    const i = pour.pop();
    for (const d of [-1, SIZE_Y, -SIZE_Y, SIZE_Y * 400, -SIZE_Y * 400]) if (!poured.has(i + d) && LIQUID_KIND[codes[i + d]] === 1) { poured.add(i + d); pour.push(i + d); }
  }
  const dry = cascades.filter((i) => !poured.has(i)).length;
  const landed = [[0, -3], [3, 0], [0, 3], [-3, 0]].filter(([x, z]) => [0, 1, 2, 3].every((y) => LIQUID_LEVEL[at(x, y, z)]) && at(x, -1, z) === CODES.stone && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => at(x + dx, 1, z + dz) === CODES.water)).length;
  const spilled = [...poured].filter((i) => !inFountain(...coords(i))).length;
  const refill = settleFluids(WORLD.voxels, basin.map((index) => ({ index, code: codes[index] })), (i) => WORLD.machineCells.has(i));
  check('fountain: the cascades run from the still water of the upper bowls, four of them fall through the basin to its stone bed, stay inside the 9 by 9 fountain and are settled', cascades.length > 0 && dry === 0 && landed === 4 && spilled === 0 && refill !== null && refill.length === 0, `${cascades.length} flowing cells, dry ${dry}, landing in the basin ${landed}, spilled ${spilled}, re-settled ${refill === null ? 'refused' : `${refill.length} changes`}`);
  let loose = 0, wrong = 0;
  const BED = new Set(['stone', 'sand', 'dirt', 'path'].map((id) => CODES[id]));
  for (const i of flows) {
    let j = i - 1;
    if (LIQUID_KIND[codes[j]] && !LIQUID_LEVEL[codes[j]]) loose++;
    while (LIQUID_KIND[codes[j]]) j--;
    if (!BED.has(codes[j])) loose++;
  }
  for (let x = X0; x < X0 + 400; x++) for (let z = Z0; z < Z0 + 400; z++) {
    if (inArena(x, z)) continue;
    let top = -128;
    for (let y = TOP; y >= Y0 && top === -128; y--) if (LIQUID_KIND[at(x, y, z)]) top = y;
    if (top !== liquid[column(x, z)]) wrong++;
  }
  check('flows stay in their beds: under every flowing cell lies stone, sand, dirt or gravel, never grass or snow, and never a still body it would film over, and LIQUID marks the top liquid cell of every terrain column', loose === 0 && wrong === 0, `flowing cells off their bed ${loose}, columns with a stale LIQUID ${wrong}`);
}

{
  const solid = (x, y, z) => map.SOLID[at(x, y, z)] === 1 || WORLD.machineCells.has(map.voxelIndex(x, y, z));
  const stand = (x, y, z) => !solid(x, y, z) && !solid(x, y + 1, z) && LIQUID_KIND[at(x, y, z)] !== 1 && solid(x, y - 1, z);
  const start = [Math.floor(map.SPAWN[0]), Math.floor(map.SPAWN[1]), Math.floor(map.SPAWN[2])];
  const seen = new Set([start.join()]);
  const queue = [start];
  while (queue.length) {
    const [x, y, z] = queue.pop();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (Math.max(Math.abs(nx), Math.abs(nz)) > 80) continue;
      let ny = null;
      if (stand(nx, y + 1, nz) && !solid(x, y + 2, z)) ny = y + 1;
      else if (!solid(nx, y, nz) && !solid(nx, y + 1, nz)) for (let k = y; k > y - 2; k--) if (stand(nx, k, nz)) { ny = k; break; }
      if (ny === null || seen.has(`${nx},${ny},${nz}`)) continue;
      seen.add(`${nx},${ny},${nz}`);
      queue.push([nx, ny, nz]);
    }
  }
  const reach = (x, z) => [...seen].some((k) => k.startsWith(`${x},`) && k.endsWith(`,${z}`));
  check('dry feet: from the spawn the north trail at (4,-40) and (9,-61) is reachable on foot with one-block steps, never entering water', reach(4, -40) && reach(9, -61), `standing cells reached ${seen.size}`);
}

const fresh = (order) => {
  const world = buildWorld();
  for (const run = terrainSteps(world.voxels, order); !run.next().done; );
  applyWorldEdits(world.voxels, WORLD_EDITS);
  return world.voxels;
};
{
  const again = hash(fresh(ROW_ORDER).codes);
  const plants = JSON.stringify(PLANTS);
  const shuffled = [...ROW_ORDER].sort((a, b) => ((a * 7919) % 625) - ((b * 7919) % 625)).reverse();
  const other = hash(fresh(shuffled).codes);
  check('determinism: a second run gives the same store', again === generated, `${generated} vs ${again}`);
  check('order independence: chunks in a shuffled order give the same store and plants', other === generated && JSON.stringify(PLANTS) === plants, `${other}`);
}

{
  const TREES = new Set(['log', 'logBirch', 'leaves', 'leavesOrange', 'leavesPine', 'leavesPink'].map((id) => CODES[id]));
  const LEAVES = new Set(['leaves', 'leavesOrange', 'leavesPine', 'leavesPink'].map((id) => CODES[id]));
  const pristine = buildWorld().decor;
  const before = Object.fromEntries(Object.keys(pristine).map((k) => [k, [...pristine[k], ...PLANTS[k]]]));
  const byColumn = (groups) => {
    const out = new Map();
    for (const [k, spots] of Object.entries(groups)) for (const s of spots) {
      if (!out.has(column(s.x, s.z))) out.set(column(s.x, s.z), []);
      out.get(column(s.x, s.z)).push([k, s]);
    }
    return out;
  };
  const was = byColumn(before), now = byColumn(WORLD.decor);
  const sown = new Set(WORLD_EDITS.slice(0, map.ROWS_PLANTED).map(([x, , z]) => column(x, z)));
  const meadow = new Set(WORLD_EDITS.slice(map.ROWS_BEFORE_MEADOW, map.ROWS_PLANTED).map(([x, , z]) => column(x, z)));
  const key = (list) => list.map(([k, s]) => `${k}:${s.v}:${decorSupportY(s)}`).sort().join(' ');
  let spots = 0, hidden = 0, wrong = 0, planted = 0, kept = 0, sample = '';
  for (const c of edited) {
    const x = Math.floor(c / 400) + X0, z = (c % 400) + Z0;
    const list = now.get(c) ?? [];
    spots += list.length;
    for (const [, s] of list) if (at(x, decorSupportY(s), z) !== CODES.grass || at(x, decorSupportY(s) + 1, z)) hidden++;
    let top = TOP;
    while (top > Y0 && (!at(x, top, z) || TREES.has(at(x, top, z)))) top--;
    if (at(x, top, z) !== CODES.grass || at(x, top + 1, z) || WORLD.machineCells.has(map.voxelIndex(x, top + 1, z))) {
      if (list.length) wrong++;
      continue;
    }
    let expected = (was.get(c) ?? []).map(([k, s]) => [k, { ...s, y: top + 1 }]);
    if (expected.length) kept += expected.length;
    else if (sown.has(c)) {
      let shade = false;
      for (let y = top + 2; y <= Math.min(TOP, top + 14) && !shade; y++) shade = LEAVES.has(at(x, y, z));
      const plant = map.plantAt(x, z, shade) ?? (meadow.has(c) ? map.meadowAt(x, z) : null);
      expected = plant ? [[plant[0], { x, z, v: plant[1], y: top + 1 }]] : [];
      planted += expected.length;
    }
    if (key(list) !== key(expected)) { wrong++; sample ||= `(${x},${z}) has ${key(list)} wants ${key(expected)}`; }
  }
  const untouched = (groups) => JSON.stringify(Object.keys(pristine).map((k) => groups[k].filter((s) => !edited.has(column(s.x, s.z)))));
  const same = untouched(WORLD.decor) === untouched(before);
  check('plants on hand-edited columns stand on the final ground: visible, kept or planted by the island rule in columns of rows up to the last planting, untouched columns keep the generator spots', spots > 0 && hidden === 0 && wrong === 0 && same, `edited columns ${edited.size}, spots there ${spots} (kept ${kept}, planted ${planted}), hidden ${hidden}, wrong ${wrong}, untouched equal ${same}${sample ? ', ' + sample : ''}`);
}

{
  const own = Object.fromEntries(Object.entries(WORLD.decor).map(([k, v]) => [k, v.filter((s) => !inArena(s.x, s.z)).length]));
  const visible = visibleDecor(mapVersions().decor);
  const spot = WORLD.decor.tufts.find((s) => !inArena(s.x, s.z) && Math.abs(s.x) > 100);
  const support = decorSupportY(spot);
  const shown = (s) => visibleDecor(mapVersions().decor).tufts.includes(s);
  const before = shown(spot);
  removeBlock(spot.x, support, spot.z);
  const dug = shown(spot);
  resetWorld();
  const back = shown(spot);
  placeBlock(spot.x, support + 1, spot.z, 'stone');
  const covered = shown(spot);
  resetWorld();
  check('terrain plants join the decor layers, hide when dug out or built over and come back on reset', before && !dug && back && !covered && shown(spot) && hash(codes) === generated, `terrain plants ${JSON.stringify(own)}, visible ${JSON.stringify(Object.fromEntries(Object.entries(visible).map(([k, v]) => [k, v.length])))}, tuft at (${spot.x},${spot.y},${spot.z})`);
}

{
  const top = (x, z) => { for (let y = TOP; y >= Y0; y--) if (at(x, y, z)) return y; return Y0; };
  const ops = [];
  const place = (x, y, z, id) => ops.push(placeBlock(x, y, z, id));
  const remove = (x, y, z) => ops.push(removeBlock(x, y, z));
  const h = top(150, 20);
  place(150, h + 1, 20, 'stone');
  place(150, h + 2, 20, 'glowstone');
  remove(151, top(151, 20), 20);
  place(150, h + 3, 20, 'lantern');
  remove(150, h + 3, 20);
  remove(152, top(152, 20), 20);
  place(152, top(152, 20) + 1, 20, 'dirt');
  remove(0, 0, 185);
  place(0, 0, 185, 'planks');
  place(1, 1, 185, 'stone');
  remove(2, surface[column(2, 185)], 185);
  const peak = top(-54, 108);
  place(-54, peak + 1, 108, 'lava');
  remove(-53, top(-53, 108), 108);
  remove(5, 0, 5);
  place(6, 1, 6, 'glassPane');
  place(100, TOP, 100, 'stone');
  remove(100, Y0, 100);
  const edited = hash(codes);
  const { json } = editExport(EDITS, PLAYER_STATE);
  const rows = JSON.parse(`[${json.replace(/'/g, '"').replace(/,\s*$/, '')}]`);
  const baked = fresh(ROW_ORDER);
  applyWorldEdits(baked, rows);
  check('bake: exported rows applied after the terrain rebuild the edited store exactly (far, sea, peak, arena, top and bottom)', ops.every(Boolean) && edited !== generated && hash(baked.codes) === edited, `${ops.length} edits -> ${rows.length} rows, edited ${edited}, baked ${hash(baked.codes)}`);
  resetWorld();
  check('reset restores the generated world, not an empty one', hash(codes) === generated && EDITS.length === 0, hash(codes));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
