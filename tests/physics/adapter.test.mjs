const cores = (value) => `Object.defineProperty(navigator, 'hardwareConcurrency', { value: ${value} });`;
new Function(cores(8))();
const W = new URL('../../src/world', import.meta.url).pathname;
const map = await import(W + '/map/index.ts');
const core = await import(W + '/physics/mc189.ts');
const { PHYSICS_WORLD, blockBoxes } = await import(W + '/physics/world.ts');
const mesher = await import(W + '/render/mesher.ts');
const packing = await import(W + '/render/packing.ts');
const { applyEdits, checkEdits, diffEdits, formatEdits, parseEdits } = await import(W + '/worldgen/edits.ts');
const { generated, PARTS, START } = await import('./fixture.mjs');
const { WORLD, WORLD_EDGE, blockAt, changedCells, isSolid, isMachineCell, forEachVoxel, placeBlock, removeBlock, resetWorld } = map;
const PATCH = { x0: -11, x1: 11, z0: -8, z1: -5 };
const exported = () => formatEdits(diffEdits(generated, WORLD.voxels, PARTS));
const rowsOf = (text) => text.split('\n').filter((line) => line && !line.startsWith('#'));

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const f = (n) => (Math.round(n * 1e6) / 1e6).toString();
const DIRS = { S: [0, 1, 0], N: [0, -1, 180], E: [1, 0, -90], W: [-1, 0, 90] };
const input = (o = {}) => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, ...o });
function run(s, inp, n, each) { for (let i = 0; i < n; i++) { core.tick(s, inp, PHYSICS_WORLD); each?.(s, i); } return s; }
function settle(x, y, z) { return run(core.createPlayerState(x, y, z), input(), 30); }
const liquid = (id) => id !== undefined && map.LIQUID_KIND[map.CODES[id]] > 0;
const shaped = (id) => id !== undefined && !liquid(id) && (map.SHAPED_IDS.includes(id) || ['hedge', 'lantern', 'stairBrick'].includes(id));
const fullAt = (x, y, z) => { const id = blockAt(x, y, z); return id !== undefined && !liquid(id) && !shaped(id); };
const empty = (x, y, z) => blockAt(x, y, z) === undefined && !isMachineCell(x, y, z);
const { CORNERS } = await import(W + '/render/grid.ts');
const unpack = (m, v) => {
  const blocks = m.groups[mesher.WATER_GROUP] * 4;
  const water = v >= blocks;
  const i = water ? (v - blocks) * 8 : v * 4;
  const at = water ? m.water : m.shorts;
  const position = Array.from(at.subarray(i, i + 3), (n) => n / packing.POSITION_UNITS);
  if (water) return { position, normal: Array.from(at.subarray(i + 3, i + 6), (n) => n / packing.WATER_NORMAL_UNITS), uv: Array.from(at.subarray(i + 6, i + 8), (n) => n / packing.UV_UNITS) };
  const rest = m.bytes.subarray(v * 8, v * 8 + 8);
  const [d, grown] = rest.subarray(4, 6);
  for (let a = 0; grown && a < 3; a++) if (a !== d >> 1) position[a] += (CORNERS[d][v % 4][a] ? -1 : 1) / packing.POSITION_UNITS;
  return { position, normal: Array.from(rest.subarray(0, 3), (n) => n / packing.BLOCK_NORMAL_UNITS), d, grown, surface: rest[3], color: [...rest.subarray(6, 8)], light: at[i + 3] };
};
const cells = (pred) => { const out = []; forEachVoxel(WORLD.voxels, (x, y, z, id) => { if (Math.abs(x) <= 37 && Math.abs(z) <= 37 && pred(id)) out.push([x, y, z, id]); }); return out.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1]); };
function approach(x, y, z, d) {
  const [dx, dz] = DIRS[d];
  const nx = x - dx, nz = z - dz;
  return empty(nx, y, nz) && empty(nx, y + 1, nz) && empty(nx, y + 2, nz) && empty(x, y + 1, z) && empty(x, y + 2, z) &&
    fullAt(nx, y - 1, nz) && empty(nx - dx, y, nz - dz) && empty(nx - dx, y + 1, nz - dz) && fullAt(nx - dx, y - 1, nz - dz);
}

{
  let bad = 0, total = 0;
  forEachVoxel(WORLD.voxels, (x, y, z, id) => { total++; if (!liquid(id) !== isSolid(x, y, z)) bad++; });
  check('isSolid matches every block except still and flowing water and lava (prefilter is safe)', bad === 0 && total > 0, `mismatches=${bad}, blocks=${total}`);
}

{
  const s = core.createPlayerState(...START);
  let minY = Infinity, maxY = -Infinity;
  run(s, input(), 200, (p, i) => { if (i >= 20) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); } });
  const ground = Math.max(...[-1, 0].flatMap((ox) => [-1, 0].map((oz) => { for (let y = 5; y >= 0; y--) if (blockAt(Math.floor(START[0] + ox * 0.6 + 0.3), y, Math.floor(START[2] + oz * 0.6 + 0.3)) !== undefined) return y + 1; return 0; })));
  check('spawn settles on the ground and stays for 200 idle ticks', s.onGround && minY === ground && maxY === ground, `y=${f(s.y)} expected=${ground} range=[${f(minY)},${f(maxY)}] onGround=${s.onGround}`);
}

for (const [d, axisX, sign] of [['E', true, 1], ['W', true, -1], ['S', false, 1], ['N', false, -1]]) {
  const limit = sign * (WORLD_EDGE - 0.3);
  const cx = axisX ? sign * 190 : 20, cz = axisX ? 20 : sign * 190;
  const s = core.createPlayerState(cx + 0.5, 0.5, cz + 0.5);
  let maxPos = -Infinity, swam = 0;
  run(s, input({ forward: 1, sprintKey: true, jump: true, yaw: DIRS[d][2] }), 400, (p) => { maxPos = Math.max(maxPos, sign * (axisX ? p.x : p.z)); swam += p.inWater ? 1 : 0; });
  const pos = axisX ? s.x : s.z;
  check(`edge ${d}: swimming into the offshore wall stops at the bound`, blockAt(cx, 0, cz) === 'water' && swam > 200 && Math.abs(pos - limit) < 1e-6 && maxPos <= sign * limit + 1e-6, `start (${cx},0.5,${cz}) in ${blockAt(cx, 0, cz)}, in water ${swam}/400 ticks, final=${f(pos)} bound=${limit} y=${f(s.y)}`);
}

{
  const columns = [];
  const highest = (x, z, pred) => { for (let y = 87; y >= -8; y--) if (pred(blockAt(x, y, z))) return y; return -128; };
  for (let x = -195; x <= 195; x++) for (let z = -195; z <= 195; z++) columns.push([x, z, highest(x, z, (id) => id !== undefined && !liquid(id)), highest(x, z, liquid)]);
  const clearAbove = (x, h, z) => empty(x, h + 1, z) && empty(x, h + 2, z);
  const flat = (x, h, z, id) => [-1, 0, 1].every((dx) => [-1, 0, 1].every((dz) => blockAt(x + dx, h, z + dz) === id && clearAbove(x + dx, h, z + dz)));
  const stand = (label, [x, z, h]) => {
    const s = settle(x + 0.5, h + 1, z + 0.5);
    check(`world: standing on ${label} settles on its top block`, s.onGround && s.y === h + 1 && !s.inWater, `${blockAt(x, h, z)} at (${x},${h},${z}) y=${f(s.y)} onGround=${s.onGround}`);
  };
  stand('a beach', columns.find(([x, z, h, l]) => l === -128 && flat(x, h, z, 'sand')));
  stand('the highest tower', columns.filter(([x, z, h, l]) => l === -128 && clearAbove(x, h, z) && fullAt(x, h, z)).reduce((a, b) => (b[2] > a[2] ? b : a)));
  const bed = columns.find(([x, z, h, l]) => l === 0 && h <= -4 && Math.max(Math.abs(x), Math.abs(z)) > 180);
  const sb = core.createPlayerState(bed[0] + 0.5, 0, bed[1] + 0.5);
  let wet = false;
  run(sb, input(), 600, (p) => { wet ||= p.inWater; });
  check('world: sinking in the sea comes to rest on the sea bed', wet && sb.onGround && sb.y === bed[2] + 1, `column (${bed[0]},${bed[1]}) bed y=${bed[2]}, rested at y=${f(sb.y)} onGround=${sb.onGround}`);
  const swim = (label, [x, z, h, l], id) => {
    const s = core.createPlayerState(x + 0.5, h + 1, z + 0.5);
    let wet = 0, top = s.y;
    run(s, input({ jump: true }), 200, (p) => { wet += p.inWater ? 1 : 0; top = Math.max(top, p.y); });
    check(`world: holding jump in ${label} swims up to the surface`, liquid(blockAt(x, h + 1, z)) && blockAt(x, h + 1, z).startsWith(id) && PHYSICS_WORLD.material(x, h + 1, z).water && wet > 20 && top >= l, `${id} column (${x},${z}) bed ${h} level ${l}: in liquid ${wet}/200 ticks, rose to y=${f(top)}`);
  };
  swim('the sea', columns.find(([x, z, h, l]) => l === 0 && h <= -3 && Math.max(Math.abs(x), Math.abs(z)) > 180), 'water');
  swim('a river', columns.find(([x, z, h, l]) => l > 0 && l - h >= 2 && blockAt(x, l, z) === 'water'), 'water');
  swim('the lava column', columns.filter(([x, z, h]) => /^lava(\d|Fall)/.test(blockAt(x, h + 1, z))).reduce((a, b) => (b[3] - b[2] > a[3] - a[2] ? b : a)), 'lava');
}

function walkInto(x, y, z, d, ticks, o = {}) {
  const [dx, dz] = DIRS[d];
  const s = settle(x - 2 * dx + 0.5, y, z - 2 * dz + 0.5);
  const startY = s.y;
  let maxY = s.y;
  run(s, input({ forward: 1, yaw: DIRS[d][2], ...o }), ticks, (p) => { maxY = Math.max(maxY, p.y); });
  return { s, startY, maxY, along: dx ? s.x : s.z, dx, dz };
}

{
  const c = cells((id) => id === 'slabBrick').flatMap(([x, y, z]) => Object.keys(DIRS).filter((d) => approach(x, y, z, d)).map((d) => [x, y, z, d]))[0];
  if (!c) check('bottom slab step-up', false, 'no slab with a clear approach');
  else {
    const [x, y, z, d] = c;
    const [dx, dz] = DIRS[d];
    const s = settle(x - 2 * dx + 0.5, y, z - 2 * dz + 0.5);
    const startY = s.y; let maxY = s.y, jumped = false;
    const inp = input({ forward: 1, yaw: DIRS[d][2] });
    for (let i = 0; i < 60; i++) { core.tick(s, inp, PHYSICS_WORLD); maxY = Math.max(maxY, s.y); if (dx * (s.x - (x + 0.5)) + dz * (s.z - (z + 0.5)) >= 0) break; }
    check('walking onto a bottom slab steps up +0.5 without jumping', s.y - startY === 0.5 && maxY - startY === 0.5 && s.onGround && !jumped, `slab (${x},${y},${z}) from ${d}-ward walk: y ${f(startY)} -> ${f(s.y)}, max ${f(maxY)}`);
  }
}

{
  const c = cells((id) => !shaped(id) && !liquid(id))
    .filter(([x, y, z]) => y === 1 && empty(x, y + 1, z) && empty(x, y + 2, z))
    .sort((a, b) => Math.hypot(a[0], a[2]) - Math.hypot(b[0], b[2]))
    .flatMap(([x, y, z]) => Object.keys(DIRS).filter((d) => approach(x, y, z, d)).map((d) => [x, y, z, d]))[0];
  const [x, y, z, d] = c;
  const [dx, dz] = DIRS[d];
  const a = walkInto(x, y, z, d, 40);
  const face = (dx ? x : z) + (dx + dz > 0 ? 0 : 1) - Math.sign(dx + dz) * core.HALF_WIDTH;
  check('a full block cannot be stepped onto without jumping', a.s.y === a.startY && a.maxY === a.startY && Math.abs(a.along - face) < 1e-6, `block ${blockAt(x, y, z)} (${x},${y},${z}) walking ${d}: y stays ${f(a.s.y)}, stopped at ${f(a.along)} (face ${f(face)})`);
  const s = settle(x - 2 * dx + 0.5, y, z - 2 * dz + 0.5);
  const inp = input({ forward: 1, jump: true, yaw: DIRS[d][2] });
  for (let i = 0; i < 60; i++) { core.tick(s, inp, PHYSICS_WORLD); if (s.onGround && s.y === y + 1) break; }
  check('a full block can be jumped onto', s.y === y + 1 && s.onGround, `y ${f(a.startY)} -> ${f(s.y)} standing on top`);
}

{
  let c = cells((id) => id === 'fenceBrick').flatMap(([x, y, z]) => Object.keys(DIRS).filter((d) => approach(x, y, z, d)).map((d) => [x, y, z, d]))[0];
  let placed = null;
  if (!c) {
    const [x, y, z] = [6, 1, 5];
    if (!placeBlock(x, y, z, 'fenceBrick')) throw new Error('cannot place test fence');
    placed = [x, y, z];
    c = [x, y, z, Object.keys(DIRS).find((d) => approach(x, y, z, d))];
  }
  const [x, y, z, d] = c;
  const a = walkInto(x, y, z, d, 80, { jump: true, sprintKey: true });
  const crossed = a.dx * (a.s.x - (x + 0.5)) + a.dz * (a.s.z - (z + 0.5));
  check('a fence cannot be jumped over', crossed < -0.5 && a.maxY - a.startY < 1.5, `${placed ? 'placed' : 'existing'} fence (${x},${y},${z}) sprint-jumping ${d}-ward for 80 ticks: centre stays ${f(-crossed)} before the fence centre, max rise ${f(a.maxY - a.startY)}`);
  if (placed) removeBlock(...placed);
}

{
  const [x, y, z] = [6, 1, 5];
  const id = 'stairBrickE';
  if (!placeBlock(x, y, z, id)) throw new Error('cannot place test stair');
  const ok = approach(x, y, z, 'E') && approach(x, y, z, 'W');
  const s = settle(x - 2 + 0.5, y, z + 0.5); const startY = s.y; let maxY = s.y;
  const inp = input({ forward: 1, yaw: DIRS.E[2] });
  for (let i = 0; i < 80; i++) { core.tick(s, inp, PHYSICS_WORLD); maxY = Math.max(maxY, s.y); if (s.x - (x + 0.5) >= 0.45) break; }
  check('a stair can be walked up from its low side', ok && s.y - startY === 1 && maxY - startY === 1, `placed ${id} (${x},${y},${z}) walking E: y ${f(startY)} -> ${f(s.y)}`);
  const a = walkInto(x, y, z, 'W', 40);
  check('a stair blocks from its high side', a.s.y === a.startY && a.maxY === a.startY && Math.abs(a.along - (x + 1 + core.HALF_WIDTH)) < 1e-6, `walking W: y stays ${f(a.s.y)}, stopped at x=${f(a.along)} (face ${x + 1})`);
  removeBlock(x, y, z);
}

{
  const m = WORLD.machines.find((mm) => mm.rotationY === 0);
  const box = WORLD.machineBoxes[WORLD.machines.indexOf(m)];
  const s = settle(m.x + 0.5, 1, box.maxZ + 3);
  run(s, input({ forward: 1, yaw: 180 }), 60);
  check('a machine cabinet blocks', Math.abs(s.z - (box.maxZ + core.HALF_WIDTH)) < 1e-6, `machine at (${m.x},${m.z}) front face z=${f(box.maxZ)}, player stopped at z=${f(s.z)}`);
}

{
  const lake = cells((id) => id === 'water').filter(([x, y, z]) => Math.abs(x) < 4 && Math.abs(z + 22) < 4 && blockAt(x, y - 1, z) !== undefined && blockAt(x, y - 1, z) !== 'water');
  const [x, y, z] = lake.find(([x, , z]) => x === 0 && z === -22) ?? lake[0];
  const s = core.createPlayerState(x + 0.5, y, z + 0.5);
  run(s, input(), 10);
  const inWaterIdle = s.inWater, y0 = s.y;
  const vys = [];
  run(s, input({ jump: true }), 25, (p) => vys.push(p.y));
  check('standing in the lake registers inWater', inWaterIdle, `lake cell (${x},${y},${z}) depth below surface, y=${f(y0)}`);
  check('holding jump in the lake swims up', s.y > y0 + 0.5, `y ${f(y0)} -> ${f(s.y)} after 25 ticks; first dy ${f(vys[0] - y0)}, ${f(vys[1] - vys[0])}, ${f(vys[2] - vys[1])}`);
}

{
  const [x, y, z] = [5, 1, -6];
  const ok = empty(x + 2, y, z) && empty(x + 2, y + 1, z) && fullAt(x + 2, 0, z) && empty(x, y, z) && empty(x + 1, y, z) && empty(x + 3, y, z) && empty(x + 1, y + 1, z) && empty(x + 3, y + 1, z);
  const s = settle(x + 0.5, y, z + 0.5);
  if (!placeBlock(x + 2, y, z, 'brick')) throw new Error('place failed');
  run(s, input({ forward: 1, yaw: -90 }), 40);
  const blockedAt = s.x;
  removeBlock(x + 2, y, z);
  run(s, input({ forward: 1, yaw: -90 }), 20);
  check('placeBlock immediately blocks, removeBlock immediately frees', ok && Math.abs(blockedAt - (x + 2 - core.HALF_WIDTH)) < 1e-6 && s.x > x + 3, `clear row=${ok}, stopped at x=${f(blockedAt)} (face ${x + 2}), after remove x=${f(s.x)}`);
}

{
  let hit = false;
  const s = settle(-8.5, 1, 6.5);
  const xs = [];
  run(s, input({ forward: 1, yaw: -90 }), 50, (p) => { xs.push(p.x); hit ||= p.collidedHorizontally; });
  const walk = (xs[49] - xs[29]) / 20;
  const s2 = settle(-8.5, 1, 6.5); const xs2 = [];
  run(s2, input({ forward: 1, sprintKey: true, yaw: -90 }), 50, (p) => { xs2.push(p.x); hit ||= p.collidedHorizontally; });
  const sprint = (xs2[49] - xs2[29]) / 20;
  if (hit) console.log('  (speed lane hit something)');
  check('flat-ground speeds in the fixture world', Math.abs(walk - 0.215859) < 1e-5 && Math.abs(sprint - 0.280617) < 1e-5, `walk ${f(walk * 20)} b/s, sprint ${f(sprint * 20)} b/s`);
  const j = settle(5.5, 1, 6.5); const y0 = j.y; let peak = y0;
  run(j, input({ jump: true }), 1); run(j, input(), 15, (p) => { peak = Math.max(peak, p.y); });
  check('standing jump peak', Math.abs(peak - y0 - 1.2492) < 1e-3, `peak +${f(peak - y0)}`);
}

{
  const pattern = (t) => {
    const k = Math.floor(t / 0.5 + 1e-9) % 6;
    return { forward: k === 0 || k === 1 || k === 4 ? 1 : 0, strafe: k === 2 ? 1 : k === 4 ? -1 : 0, jump: k === 1 || k === 3, sneak: k === 5, sprintKey: k === 0 || k === 1, yaw: 30 * k + 7.3 };
  };
  const N = 400;
  const results = [];
  for (const fps of [30, 60, 144, 37.3]) {
    const s = core.createPlayerState(5.5, 1, 6.5);
    let acc = 0, ticks = 0, t = 0;
    const inp = input();
    while (ticks < N) {
      const delta = 1 / fps;
      t += delta;
      acc += delta;
      const due = Math.floor(acc / core.TICK_SECONDS);
      acc -= due * core.TICK_SECONDS;
      Object.assign(inp, pattern(t));
      for (let i = Math.min(due, 10); i > 0 && ticks < N; i--) { core.tick(s, inp, PHYSICS_WORLD); ticks++; }
    }
    results.push([fps, s.x, s.y, s.z]);
  }
  const same = results.every((r) => r[1] === results[0][1] && r[2] === results[0][2] && r[3] === results[0][3]);
  check(`frame-rate independence: ${N} ticks of the same scripted inputs`, same, results.map((r) => `${r[0]}fps=(${r[1]}, ${r[2]}, ${r[3]})`).join('  '));
}

{
  const tap = (gap) => {
    const s = settle(-8.5, 1, 6.5);
    const seq = [...Array(2).fill(1), ...Array(gap).fill(0), ...Array(30).fill(1)];
    const xs = [];
    for (const fw of seq) { core.tick(s, input({ forward: fw, yaw: -90 }), PHYSICS_WORLD); xs.push(s.x); }
    return { sprinting: s.sprinting, v: xs.at(-1) - xs.at(-2) };
  };
  const a = tap(2), b = tap(10);
  check('double-tap forward (2-tick gap) starts sprinting', a.sprinting && Math.abs(a.v - 0.280617) < 1e-5, `sprinting=${a.sprinting} speed=${f(a.v)} b/t`);
  check('double-tap with a 10-tick gap does not sprint', !b.sprinting && Math.abs(b.v - 0.215859) < 1e-5, `sprinting=${b.sprinting} speed=${f(b.v)} b/t`);
  const s = settle(-8.5, 1, 6.5);
  run(s, input({ strafe: 1, yaw: 0 }), 10);
  check('A (strafe +1) at yaw 0 moves toward +X (player\'s left when facing +Z)', s.x > -8.5 + 0.5, `x -8.5 -> ${f(s.x)}`);
}


const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const rel = (id, x = 0, y = 0, z = 0) => { const out = []; blockBoxes(id, x, y, z, out); return out.map((b) => [b.minX - x, b.minY - y, b.minZ - z, b.maxX - x, b.maxY - y, b.maxZ - z]); };
const sameBoxes = (a, b) => JSON.stringify([...a].map((x) => [...x]).sort()) === JSON.stringify([...b].map((x) => [...x]).sort());
const PLATE_IDS = ['plateStart', 'plateFinish'];
{
  let clear = true;
  for (let x = PATCH.x0; x <= PATCH.x1; x++) for (let z = PATCH.z0; z <= PATCH.z1; z++) { if (!map.OPAQUE[map.CODES[blockAt(x, 0, z)]]) clear = false; for (let y = 1; y <= 9; y++) if (!empty(x, y, z)) clear = false; }
  check('test patch x -11..11, z -8..-5, paved for the tests, has 9 clear blocks above', clear);
}
const placed = [];
const put = (x, y, z, id) => { if (!placeBlock(x, y, z, id)) throw new Error(`cannot place ${id} at ${x},${y},${z}`); placed.push([x, y, z]); };
const clearPlaced = () => { while (placed.length) removeBlock(...placed.pop()); };
const yawOf = (d) => DIRS[d][2];

{
  for (let x = -30; x <= 30; x++) put(x, 30, 0, 'ice');
  const speed = (sprintKey) => { const s = settle(-29.5, 31, 0.5); const xs = []; run(s, input({ forward: 1, sprintKey, yaw: -90 }), 150, (p) => xs.push(p.x)); return { v: xs[149] - xs[148], y: s.y, hit: s.collidedHorizontally }; };
  const w = speed(false), r = speed(true);
  check('ice: walking top speed 0.207862 b/t (spec 11.13)', near(w.v, 0.207862, 1e-6) && w.y === 31, `measured ${f(w.v)} b/t after 150 ticks on a 61-block floating ice lane`);
  check('ice: sprinting top speed 0.27022 b/t (spec 11.13)', near(r.v, 0.27022, 1e-5) && r.y === 31, `measured ${f(r.v)} b/t`);
  clearPlaced();
}

{
  const [x, z] = [-9, -7];
  put(x, 1, z, 'slime');
  const bounce = (sneak) => {
    const s = settle(x + 0.5, 2, z + 0.5); const y0 = s.y; const peaks = []; let peak = -Infinity, air = false;
    run(s, input({ jump: true }), 1);
    run(s, input({ sneak }), 120, (p) => { if (!p.onGround) { air = true; peak = Math.max(peak, p.y); } else if (air) { peaks.push(peak - y0); peak = -Infinity; air = false; } });
    return { y0, peaks, y: s.y };
  };
  const b = bounce(false);
  const ok = b.y0 === 2 && near(b.peaks[0], 1.2492, 1e-4) && near(b.peaks[1], 0.9617, 1e-4) && near(b.peaks[2], 0.5684, 1e-4);
  check('slime: standing jump then no input bounces with peaks 1.2492, 0.9617, 0.5684 (spec 11.16)', ok, `stood at y=${f(b.y0)}, peaks ${b.peaks.slice(0, 5).map(f).join(', ')}`);
  const sn = bounce(true);
  check('slime: sneaking on landing cancels the bounce (spec 9)', sn.peaks.length === 1 && near(sn.peaks[0], 1.2492, 1e-4) && sn.y === 2, `peaks with sneak held after the jump: ${sn.peaks.map(f).join(', ')}, final y ${f(sn.y)}`);
  const s = settle(x + 0.5, 2, z + 0.5);
  check('slime: material slipperiness 0.8 under the feet, slime flag set', PHYSICS_WORLD.material(x, 1, z).slipperiness === 0.8 && PHYSICS_WORLD.material(x, 1, z).slime && PHYSICS_WORLD.material(-29, 30, 0).slipperiness === 0.6 && s.y === 2);
  clearPlaced();
}

{
  const [x, z] = [-6, -5];
  for (let y = 1; y <= 9; y++) put(x, y, z, 'brick');
  for (let y = 1; y <= 8; y++) put(x, y, z - 1, 'ladderN');
  check('ladder: material().ladder is set only for the ladder cell', PHYSICS_WORLD.material(x, 3, z - 1).ladder && !PHYSICS_WORLD.material(x, 3, z).ladder && !PHYSICS_WORLD.material(x + 1, 3, z - 1).ladder);
  const s = settle(x + 0.5, 1, z - 1 + 0.5); const y0 = s.y; const ys = []; let t1 = -1, contactZ = NaN;
  run(s, input({ forward: 1, yaw: 0 }), 70, (p, i) => { ys.push(p.y - y0); if (t1 < 0 && p.collidedHorizontally) { t1 = i; contactZ = p.z; } });
  const per = [1, 2, 3, 10, 20].map((m) => ys[t1 + m] / m);
  const k5 = ys.findIndex((h) => h >= 5) - t1 + 1;
  check('ladder: pressing into it climbs 0.1176 b/t (spec 8)', t1 >= 0 && ys[t1] === 0 && per.every((v) => near(v, 0.1176, 1e-6)), `first contact on tick ${t1 + 1} at z=${f(s.z)}; climb per tick ${per.map(f).join(', ')}`);
  check('ladder: 5 blocks in 44 ticks from standing pressed against it (spec 11.11)', k5 === 44, `reached +5 on tick ${k5} counting the contact tick as 1 (h after tick 43: ${f(ys[t1 + 42])}, 44: ${f(ys[t1 + 43])})`);
  check('ladder: the player stops against the 0.125 box (face z = ' + (z - 0.125) + ')', near(contactZ + core.HALF_WIDTH, z - 0.125), `player maxZ at contact ${f(contactZ + core.HALF_WIDTH)}`);
  const d = core.createPlayerState(x + 0.5, 7.5, z - 1 + 0.5); const dys = []; let py = d.y;
  run(d, input(), 30, (p) => { if (p.y > y0 + 0.01) dys.push(p.y - py); py = p.y; });
  const fastest = Math.min(...dys);
  check('ladder: descending without input is at most 0.15 b/t (spec 8)', fastest >= -0.15 - 1e-12 && near(fastest, -0.15, 1e-9), `fastest dy ${fastest}`);
  const h = settle(x + 0.5, 1, z - 1 + 0.5);
  run(h, input({ forward: 1, yaw: 0 }), 20);
  run(h, input({ sneak: true }), 10);
  const hy = h.y; let drift = 0;
  run(h, input({ sneak: true }), 40, (p) => { drift = Math.max(drift, Math.abs(p.y - hy)); });
  check('ladder: sneaking holds position (spec 8)', drift === 0 && hy > 2, `held at y=${f(hy)} for 40 ticks, drift ${drift}`);
  clearPlaced();
}

{
  const lone = (fn) => { const r = fn(); clearPlaced(); return r; };
  const walkZ = (cx, cz, ticks = 60) => { const s = settle(cx, 1, cz); run(s, input({ forward: 1, yaw: 0 }), ticks); return s; };
  const [px, pz] = [0, -6];
  lone(() => {
    put(px, 1, pz, 'glassPane');
    check('pane: a lone pane is a cross (spec 9)', sameBoxes(rel('glassPane', px, 1, pz), [[0, 0, 0.4375, 1, 1, 0.5625], [0.4375, 0, 0, 0.5625, 1, 1]]), JSON.stringify(rel('glassPane', px, 1, pz)));
    const c = walkZ(px + 0.5, pz - 1.5);
    const side = walkZ(px + 0.1, pz - 1.5);
    const edge = walkZ(px - 0.3 + 0.01, pz - 1.5);
    const out = walkZ(px - 0.31, pz - 1.5, 40);
    check('pane: a lone pane blocks walking through the cell: centred on the Z arm the player stops at the cell edge, off-centre at the X arm', near(c.z + core.HALF_WIDTH, pz) && near(side.z + core.HALF_WIDTH, pz + 0.4375), `centred maxZ ${f(c.z + core.HALF_WIDTH)} (Z arm end ${pz}), x centre +0.1 maxZ ${f(side.z + core.HALF_WIDTH)} (X arm face ${pz + 0.4375})`);
    check('pane: its full-width X arm also stops a player overlapping the cell edge by 0.01; a player 0.01 outside passes', near(edge.z + core.HALF_WIDTH, pz + 0.4375) && out.z > pz + 2, `edge maxZ ${f(edge.z + core.HALF_WIDTH)}, outside z ${f(out.z)}`);
    const corner = settle(px + 0.4375 - core.HALF_WIDTH, 1, pz + 0.4375 - core.HALF_WIDTH);
    const free = !rel('glassPane', px, 1, pz).some((b) => corner.box.maxX > px + b[0] && corner.box.minX < px + b[3] && corner.box.maxZ > pz + b[2] && corner.box.minZ < pz + b[5]);
    check('pane: the 0.6-wide player can stand with one corner filling a 0.4375 quadrant but cannot pass the cell', free && near(corner.x, px + 0.1375, 1e-6), `player box x ${f(corner.box.minX)}..${f(corner.box.maxX)}, z ${f(corner.box.minZ)}..${f(corner.box.maxZ)}`);
  });
  lone(() => {
    put(px, 1, pz, 'glassPane'); put(px + 1, 1, pz, 'glassPane');
    const a = rel('glassPane', px, 1, pz), b = rel('glassPane', px + 1, 1, pz);
    const stops = [px + 0.6, px + 1, px + 1.4].map((cx) => walkZ(cx, pz - 1.5).z + core.HALF_WIDTH);
    const outer = walkZ(px + 0.5 - core.HALF_WIDTH - 0.01, pz - 1.5, 40).z;
    check('pane: two panes in a line form a continuous wall from x+0.5 to x+1.5 (half arms, spec 9)', sameBoxes(a, [[0.5, 0, 0.4375, 1, 1, 0.5625]]) && sameBoxes(b, [[0, 0, 0.4375, 0.5, 1, 0.5625]]) && stops.every((v) => near(v, pz + 0.4375)) && outer > pz + 2, `boxes ${JSON.stringify(a)} + ${JSON.stringify(b)}; stops ${stops.map(f).join(', ')}; outer half open: z ${f(outer)}`);
  });
  lone(() => {
    put(px, 1, pz, 'ironBars'); put(px - 1, 1, pz, 'brick');
    const a = rel('ironBars', px, 1, pz);
    const blocked = walkZ(px + 0.35, pz - 1.5).z + core.HALF_WIDTH;
    const open = walkZ(px + 0.5 + core.HALF_WIDTH + 0.01, pz - 1.5, 40).z;
    check('bars: next to a full block they connect to it (W half arm only)', sameBoxes(a, [[0, 0, 0.4375, 0.5, 1, 0.5625]]) && near(blocked, pz + 0.4375) && open > pz + 2, `boxes ${JSON.stringify(a)}, stop maxZ ${f(blocked)}, east half open z ${f(open)}`);
  });
  lone(() => {
    put(px, 1, pz, 'glassPane'); put(px - 1, 1, pz, 'ice'); put(px + 1, 1, pz, 'ironBars');
    check('pane: does not connect to ice (translucent, not a full opaque cube), does connect to bars', sameBoxes(rel('glassPane', px, 1, pz), [[0.5, 0, 0.4375, 1, 1, 0.5625]]), JSON.stringify(rel('glassPane', px, 1, pz)));
  });
}

{
  const [x, z] = [3, -6];
  const along = (d, y = 1, ticks = 40, o = {}) => { const [dx, dz] = DIRS[d]; const s = settle(x + 0.5 - 2.5 * dx, y, z + 0.5 - 2.5 * dz); const y0 = s.y; let maxY = y0; run(s, input({ forward: 1, yaw: yawOf(d), ...o }), ticks, (p) => { maxY = Math.max(maxY, p.y); }); return { s, y0, maxY }; };
  put(x, 1, z, 'trapdoorN');
  const st = settle(x - 2, 1, z + 0.5); const sy0 = st.y; let smax = sy0, jumpedOff = false;
  for (let i = 0; i < 40 && st.x < x + 0.5; i++) { core.tick(st, input({ forward: 1, yaw: -90 }), PHYSICS_WORLD); smax = Math.max(smax, st.y); jumpedOff ||= !st.onGround && st.y > sy0 && st.y < sy0 + 0.1875; }
  check('trapdoor: closed-bottom is a 0.1875 step, walked up without jumping', st.y - sy0 === 0.1875 && smax - sy0 === 0.1875 && st.onGround && !jumpedOff, `y ${f(sy0)} -> ${f(st.y)} at x ${f(st.x)}, max ${f(smax)}`);
  clearPlaced();
  put(x, 1, z, 'trapdoorNT');
  const low = along('E');
  check('trapdoor: closed-top in the cell just above the floor (y 1.8125-2) blocks a 1.8-tall player at head height', near(low.s.x + core.HALF_WIDTH, x) && low.s.y === 1, `stopped at maxX ${f(low.s.x + core.HALF_WIDTH)}, y ${f(low.s.y)}`);
  clearPlaced();
  put(x, 2, z, 'trapdoorNT');
  const high = along('E');
  check('trapdoor: closed-top one cell higher (y 2.8125-3) leaves 0.0125 headroom and the player walks under', high.s.x > x + 1.5 && high.s.y === 1, `x ${f(high.s.x)}`);
  clearPlaced();
  const OPEN = { N: [0, 0, 0.8125, 1, 1, 1], S: [0, 0, 0, 1, 1, 0.1875], W: [0.8125, 0, 0, 1, 1, 1], E: [0, 0, 0, 0.1875, 1, 1] };
  for (const f0 of ['N', 'S', 'E', 'W']) {
    for (const half of ['', 'T']) {
      const id = `trapdoor${f0}${half}O`;
      put(x, 1, z, id);
      const b = OPEN[f0];
      const axisX = f0 === 'E' || f0 === 'W';
      const [pos, neg] = axisX ? ['E', 'W'] : ['S', 'N'];
      const a1 = along(pos).s, a2 = along(neg).s, p1 = along(axisX ? 'S' : 'E').s;
      const c = axisX ? x : z;
      const front1 = (axisX ? a1.x : a1.z) + core.HALF_WIDTH, front2 = (axisX ? a2.x : a2.z) - core.HALF_WIDTH;
      const ok = sameBoxes(rel(id), [b]) && near(front1, c + b[axisX ? 0 : 2]) && near(front2, c + b[axisX ? 3 : 5]) && (axisX ? p1.z : p1.x) > (axisX ? z : x) + 1.5;
      check(`trapdoor: open ${id} blocks along its normal only`, ok, `box ${JSON.stringify(b)}; from ${neg}-side stop ${f(front1)}, from ${pos}-side stop ${f(front2)}, parallel walk passes to ${f(axisX ? p1.z : p1.x)}`);
      clearPlaced();
    }
  }
}

{
  const [x, z] = [-3, -7];
  put(x, 1, z, 'plateStart'); put(x + 2, 1, z, 'plateFinish');
  const s = settle(x - 1.5, 1, z + 0.5); let maxY = s.y, minY = s.y;
  run(s, input({ forward: 1, yaw: -90 }), 40, (p) => { maxY = Math.max(maxY, p.y); minY = Math.min(minY, p.y); });
  const drop = core.createPlayerState(x + 1.5, 3, z + 0.5); run(drop, input(), 40);
  check('plates: never collide (walk across, fall onto)', maxY === 1 && minY === 1 && s.x > x + 4 && drop.y === 1 && PLATE_IDS.every((id) => rel(id).length === 0), `walk y ${f(minY)}..${f(maxY)} to x ${f(s.x)}, dropped player rests at y ${f(drop.y)}`);
  clearPlaced();
}

{
  const FULL_BOX = [[0, 0, 0, 1, 1, 1]];
  const isSolidCode = (id) => map.SOLID[map.CODES[id]] === 1;
  const cubes = ['cobble', 'cobbleMossy', 'brickMossy', 'brickCracked', 'smoothStone', 'darkStone', 'planksDark', 'barrel', 'coarseDirt', 'pillar', 'strata', 'splitStone', 'verdigris'];
  check('codes: every block id fits into a byte', map.BLOCK_IDS.length < 255, `${map.BLOCK_IDS.length} ids`);
  check('new full cubes: opaque, full collision and drawn full', cubes.every((id) => map.OPAQUE[map.CODES[id]] === 1 && sameBoxes(rel(id), FULL_BOX) && sameBoxes(mesher.drawBoxes(id, 0, 0, 0), FULL_BOX)));
  const STEP = {
    N: [0, 0, 1, 0.5],
    S: [0, 0.5, 1, 1],
    E: [0.5, 0, 1, 1],
    W: [0, 0, 0.5, 1],
  };
  const variants = ['', 'Top', ...['N', 'S', 'E', 'W'].flatMap((d) => [d, `${d}I`])];
  const name = (m, v) => (v === '' || v === 'Top' ? `slab${m}${v}` : `stair${m}${v}`);
  const bad = [];
  for (const m of map.SHAPE_MATERIALS) {
    for (const v of variants) {
      const id = name(m, v);
      const boxes = rel(id);
      if (map.OPAQUE[map.CODES[id]] !== 0 || !map.SHAPED_IDS.includes(id)) bad.push(`${id} occludes`);
      if (!sameBoxes(boxes, rel(name('Brick', v))) || !sameBoxes(boxes, mesher.drawBoxes(id, 0, 0, 0))) bad.push(`${id} boxes`);
      if (map.genericId(id) !== (id.startsWith('slab') ? `slab${m}` : `stair${m}`)) bad.push(`${id} picks ${map.genericId(id)}`);
      if (!id.startsWith('stair')) continue;
      const [x0, z0, x1, z1] = STEP[v[0]];
      const high = v.endsWith('I') ? [0, 0.5] : [0.5, 1];
      if (!boxes.some((b) => JSON.stringify(b) === JSON.stringify([x0, high[0], z0, x1, high[1], z1]))) bad.push(`${id} step`);
    }
  }
  check(`slabs and stairs: all ${map.SHAPE_MATERIALS.length} families have the brick boxes, let light through, step up towards their facing and pick their palette id`, bad.length === 0, bad.join('; '));
  for (const id of ['fenceCobble', 'fenceSmooth']) {
    check(`${id}: same post as fenceBrick, 1.5 high collision`, sameBoxes(rel(id), [[0.25, 0, 0.25, 0.75, 1.5, 0.75]]) && sameBoxes(rel(id), rel('fenceBrick')) && sameBoxes(mesher.drawBoxes(id, 0, 0, 0), mesher.drawBoxes('fenceBrick', 0, 0, 0)) && map.OPAQUE[map.CODES[id]] === 0);
  }
  check('glassClay: full collision and drawn full, not occluding', sameBoxes(rel('glassClay'), FULL_BOX) && sameBoxes(mesher.drawBoxes('glassClay', 0, 0, 0), FULL_BOX) && map.OPAQUE[map.CODES.glassClay] === 0 && isSolidCode('glassClay'));
  check('chain: thin collision box, drawn as two crossed planes inside it, not occluding', sameBoxes(rel('chain'), [[0.4375, 0, 0.4375, 0.5625, 1, 0.5625]]) && sameBoxes(mesher.drawBoxes('chain', 0, 0, 0), [[0.4375, 0, 0.5, 0.5625, 1, 0.5], [0.5, 0, 0.4375, 0.5, 1, 0.5625]]) && map.OPAQUE[map.CODES.chain] === 0);
  const { PALETTE } = await import(W + '/build/palette.ts');
  const generic = [...new Set(map.BLOCK_IDS.filter((id) => !map.LIQUID_LEVEL[map.CODES[id]]).map(map.genericId))];
  check('palette: every block except flowing liquids is in it once, by its generic id', new Set(PALETTE).size === PALETTE.length && generic.every((id) => PALETTE.includes(id)) && PALETTE.every((id) => map.genericId(id) === id), generic.filter((id) => !PALETTE.includes(id)).join(' '));
}

{
  const [x, y, z] = [0, 40, 0];
  const SIDES = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
  const arm = (d, [y0, y1], [a0, a1]) => ({ n: [a0, y0, 0, a1, y1, 0.375], s: [a0, y0, 0.625, a1, y1, 1], w: [0, y0, a0, 0.375, y1, a1], e: [0.625, y0, a0, 1, y1, a1] })[d];
  const fails = [];
  for (const other of ['fenceWood', 'brick']) {
    for (let m = 0; m < 16; m++) {
      const sides = Object.keys(SIDES).filter((_, i) => m & (1 << i));
      put(x, y, z, 'fenceWood');
      for (const d of sides) put(x + SIDES[d][0], y, z + SIDES[d][1], other);
      const col = [[0.375, 0, 0.375, 0.625, 1.5, 0.625], ...sides.map((d) => arm(d, [0, 1.5], [0.375, 0.625]))];
      const draw = [[0.375, 0, 0.375, 0.625, 1, 0.625], ...sides.flatMap((d) => [[0.375, 0.5625], [0.75, 0.9375]].map((r) => arm(d, r, [0.4375, 0.5625])))];
      if (!sameBoxes(rel('fenceWood', x, y, z), col) || !sameBoxes(mesher.drawBoxes('fenceWood', x, y, z), draw)) fails.push(`${other} ${sides.join('')}`);
      clearPlaced();
    }
  }
  check('fenceWood: 1.5 high post and arms, two rails per joined side, for all 16 combinations of fence and full cube neighbours', fails.length === 0, fails.join('; '));
  put(x, y, z, 'fenceWood');
  ['slabWood', 'fenceCobble', 'glassPane', 'ice'].forEach((id, i) => put(x + Object.values(SIDES)[i][0], y, z + Object.values(SIDES)[i][1], id));
  check('fenceWood: does not join slabs, wall posts, panes or ice', rel('fenceWood', x, y, z).length === 1 && mesher.drawBoxes('fenceWood', x, y, z).length === 1);
  clearPlaced();
}

{
  const [x, z] = [0, -6];
  put(x, 1, z, 'fenceWood'); put(x + 1, 1, z, 'fenceWood');
  const s = settle(x + 1, 1, z - 1.5); let top = s.y;
  run(s, input({ forward: 1, jump: true, yaw: 0 }), 60, (p) => { top = Math.max(top, p.y); });
  check('fenceWood: a jumping player cannot get over a run of it', top > 2 && near(s.z + core.HALF_WIDTH, z + 0.375), `peak y ${f(top)}, maxZ ${f(s.z + core.HALF_WIDTH)}`);
  clearPlaced();
}

{
  const [x, z] = [-6, -5];
  const thin = { N: [0, 0, 0.9375, 1, 1, 1], S: [0, 0, 0, 1, 1, 0.0625], W: [0.9375, 0, 0, 1, 1, 1], E: [0, 0, 0, 0.0625, 1, 1] };
  check('ivy: a thin sheet on the same wall as the ladder of that facing, no collision, not occluding, picks ivy', map.FACINGS.every((d) => {
    const id = `ivy${d}`;
    const ladder = mesher.drawBoxes(`ladder${d}`, 0, 0, 0)[0], sheet = mesher.drawBoxes(id, 0, 0, 0);
    return sameBoxes(sheet, [thin[d]]) && [0, 1, 2].every((a) => sheet[0][a] >= ladder[a] && sheet[0][a + 3] <= ladder[a + 3]) && rel(id).length === 0 && map.OPAQUE[map.CODES[id]] === 0 && map.genericId(id) === 'ivy';
  }));
  for (let y = 1; y <= 9; y++) put(x, y, z, 'brick');
  for (let y = 1; y <= 8; y++) put(x, y, z - 1, 'ivyN');
  const s = settle(x + 0.5, 1, z - 0.5); const ys = []; let t1 = -1, contact = NaN;
  run(s, input({ forward: 1, yaw: 0 }), 50, (p, i) => { ys.push(p.y - 1); if (t1 < 0 && p.collidedHorizontally) { t1 = i; contact = p.z + core.HALF_WIDTH; } });
  check('ivy: the player walks through it to the wall and climbs like on a ladder', PHYSICS_WORLD.material(x, 3, z - 1).ladder && near(contact, z) && [1, 5, 20].every((n) => near(ys[t1 + n] / n, 0.1176, 1e-6)), `contact maxZ ${f(contact)}, climb per tick ${f(ys[t1 + 20] / 20)}`);
  clearPlaced();
}

{
  const [x, z] = [-6, -5];
  const strip = { N: [0.125, 0, 0.9375, 0.875, 1, 1], S: [0.125, 0, 0, 0.875, 1, 0.0625], W: [0.9375, 0, 0.125, 1, 1, 0.875], E: [0, 0, 0.125, 0.0625, 1, 0.875] };
  check('banner: a strip inside the ivy sheet of that facing, inset at the sides, no collision, not occluding, no ladder, picks banner', map.FACINGS.every((d) => {
    const id = `banner${d}`;
    const ivy = mesher.drawBoxes(`ivy${d}`, 0, 0, 0)[0], sheet = mesher.drawBoxes(id, 0, 0, 0);
    return sameBoxes(sheet, [strip[d]]) && [0, 1, 2].every((a) => sheet[0][a] >= ivy[a] && sheet[0][a + 3] <= ivy[a + 3]) && rel(id).length === 0 && map.OPAQUE[map.CODES[id]] === 0 && map.genericId(id) === 'banner';
  }));
  for (let y = 1; y <= 9; y++) put(x, y, z, 'brick');
  for (let y = 1; y <= 8; y++) put(x, y, z - 1, 'bannerN');
  const s = settle(x + 0.5, 1, z - 0.5); let top = s.y;
  run(s, input({ forward: 1, yaw: 0 }), 50, (p) => { top = Math.max(top, p.y); });
  check('banner: the player walks through it to the wall and does not climb', !PHYSICS_WORLD.material(x, 3, z - 1).ladder && near(s.z + core.HALF_WIDTH, z) && top === 1, `maxZ ${f(s.z + core.HALF_WIDTH)}, top y ${f(top)}`);
  clearPlaced();
}

{
  const [x, y, z] = [0, 40, 0];
  const joined = (id, other) => { put(x, y, z, id); put(x + 1, y, z, other); const ok = sameBoxes(rel(id, x, y, z), [[0.5, 0, 0.4375, 1, 1, 0.5625]]); clearPlaced(); return ok; };
  const partners = ['glassPane', 'ironBars', 'glassClayPane', 'glassClay', 'lamp', 'brick', 'pillar'];
  const apart = ['ice', 'slime', 'slabDark', 'fenceSmooth', 'bannerN'];
  const bad = map.PANE_IDS.flatMap((id) => [...partners.filter((o) => !joined(id, o)).map((o) => `${id} misses ${o}`), ...apart.filter((o) => joined(id, o)).map((o) => `${id} joins ${o}`)]);
  check('panes: glass, bars and clay glass join each other, the clay glass block, lamps and full cubes, but not ice, slime, slabs, wall posts or banners', bad.length === 0, bad.join('; '));
}

{
  const ids = [...map.LADDER_IDS, ...map.TRAPDOOR_IDS, 'ice', 'slime'];
  const bad = ids.filter((id) => !sameBoxes(mesher.drawBoxes(id, 0, 0, 0), rel(id)));
  check(`draw boxes equal collision boxes for all ${ids.length} ladder/trapdoor/ice/slime ids`, bad.length === 0, bad.join(' '));
  const plateDraw = PLATE_IDS.every((id) => sameBoxes(mesher.drawBoxes(id, 0, 0, 0), [[0.0625, 0, 0.0625, 0.9375, 0.0625, 0.9375]]));
  check('plates draw a 1/16-high plate inset by 1/16 and have no collision', plateDraw);
}

{
  const [x, y, z] = [0, 40, 0];
  const N = 32, inside = (boxes, px, py, pz) => boxes.some((b) => px > b[0] && px < b[3] && py > b[1] && py < b[4] && pz > b[2] && pz < b[5]);
  const overlap = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
  const fails = [];
  for (const id of ['glassPane', 'ironBars', 'glassClayPane']) {
    for (let m = 0; m < 16; m++) {
      const [n, s, w, e] = [m & 1, m & 2, m & 4, m & 8].map(Boolean);
      put(x, y, z, id);
      if (n) put(x, y, z - 1, 'brick'); if (s) put(x, y, z + 1, id); if (w) put(x - 1, y, z, 'glassPane'); if (e) put(x + 1, y, z, 'ironBars');
      const col = rel(id, x, y, z), draw = mesher.drawBoxes(id, x, y, z).map((b) => [...b]);
      const lone = !n && !s && !w && !e;
      const arm = (lo, hi) => ((lo && hi) || lone ? [0, 1] : lo ? [0, 0.5] : hi ? [0.5, 1] : null);
      const xa = arm(w, e), za = arm(n, s);
      const spec = [...(xa ? [[xa[0], 0, 0.4375, xa[1], 1, 0.5625]] : []), ...(za ? [[0.4375, 0, za[0], 0.5625, 1, za[1]]] : [])];
      let diff = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const q = [(i + 0.5) / N, (j + 0.5) / N, (k + 0.5) / N]; if (inside(col, ...q) !== inside(draw, ...q)) diff++; }
      const overlaps = draw.some((a, i) => draw.some((b, j) => i < j && overlap(a, b)));
      if (!sameBoxes(col, spec) || diff || overlaps) fails.push(`${id} n${+n}s${+s}w${+w}e${+e}: specMatch=${sameBoxes(col, spec)} diffSamples=${diff} overlaps=${overlaps}`);
      clearPlaced();
    }
  }
  check('pane/bars: collision matches the spec arm rule, and draw boxes cover exactly the collision volume with no overlaps, for all 16 neighbour combinations each', fails.length === 0, fails.join('; ') || '48 combinations x 32768 samples');
}

{
  const before = changedCells();
  const edits = [
    { op: 'place', x: 1, y: 1, z: 1, id: 'ice' },
    { op: 'place', x: 2, y: 1, z: 1, id: 'trapdoorN' },
    { op: 'remove', x: 2, y: 1, z: 1 },
    { op: 'place', x: 2, y: 1, z: 1, id: 'trapdoorNO' },
    { op: 'place', x: 3, y: 1, z: 1, id: 'slime' },
    { op: 'remove', x: 3, y: 1, z: 1 },
    { op: 'remove', x: 4, y: 0, z: 1 },
    { op: 'remove', x: 5, y: 0, z: 1 },
    { op: 'place', x: 5, y: 0, z: 1, id: 'ladderE' },
    { op: 'remove', x: 6, y: 0, z: 1 },
    { op: 'place', x: 6, y: 0, z: 1, id: 'smoothStone' },
    { op: 'place', x: 1, y: 40, z: 1, id: 'lantern' },
  ];
  const counts = edits.map(({ op, x, y, z, id }) => { if (!(op === 'place' ? placeBlock(x, y, z, id) : removeBlock(x, y, z))) throw new Error(`cannot ${op} at ${x},${y},${z}`); return changedCells(); });
  const text = exported();
  const rows = rowsOf(text).join('\n');
  const want = ['world 1 40 1 air > lantern floating', 'yard -1 1 2 air > ice', 'yard 0 1 2 air > trapdoorNO', 'yard 2 0 2 smoothStone > air', 'yard 3 0 2 smoothStone > ladderE'].join('\n');
  check('export: one line per changed cell in the coordinates of its part, last edit per cell wins, place-then-remove and remove-then-place of the same block drop out', rows === want, rows.replaceAll('\n', '; '));
  check('changedCells: counts cells that differ from the start, so undoing an edit by hand lowers it again', before === 0 && counts.join() === '1,2,1,2,3,2,3,4,4,5,4,5', counts.join());
  const rebuilt = { codes: generated.codes.slice() };
  applyEdits(rebuilt, parseEdits(text), PARTS);
  const problems = checkEdits(generated, parseEdits(text), PARTS);
  check('export: the text fits the generated world and rebuilds the edited one', problems.length === 0 && Buffer.compare(rebuilt.codes, WORLD.voxels.codes) === 0, problems.join('; '));
  resetWorld();
  check('reset: no changed cell and no export line is left', changedCells() === 0 && rowsOf(exported()).length === 0 && Buffer.compare(generated.codes, WORLD.voxels.codes) === 0);
}

{
  const oldCellKey = (x, y, z) => ((x + 128) * 512 + (y + 128)) * 512 + (z + 128);
  const boxesAt = (x, y, z) => { const out = []; PHYSICS_WORLD.collectBoxes(x + 0.2, y + 0.2, z + 0.2, x + 0.8, y + 0.8, z + 0.8, out); return out; };
  const cellsApart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
  for (const [x, y, z] of [[190, 5, -190], [-195, 60, 195]]) {
    const partners = [[x, y - 1, z + 512], [x + 1, y - 512, z]].filter((p) => oldCellKey(...p) === oldCellKey(x, y, z));
    const before = WORLD.voxels.codes.slice();
    const boxesBefore = boxesAt(x, y, z).length;
    const placedOk = placeBlock(x, y, z, 'stone');
    const boxes = boxesAt(x, y, z);
    const hasBox = boxes.some((b) => b.minX === x && b.minY === y && b.minZ === z && b.maxX === x + 1 && b.maxY === y + 1 && b.maxZ === z + 1);
    const changed = cellsApart(before, WORLD.voxels.codes);
    const partnersClear = partners.every((p) => blockAt(...p) === undefined && !isSolid(...p));
    check(`far edit at (${x},${y},${z}): blockAt, isSolid and collectBoxes see it, exactly one cell changed, old cellKey partners stay air`, placedOk && blockAt(x, y, z) === 'stone' && isSolid(x, y, z) && hasBox && boxes.length === boxesBefore + 1 && changed === 1 && partners.length === 2 && partnersClear, `changed=${changed} boxes ${boxesBefore}->${boxes.length} partners=${JSON.stringify(partners)}`);
    const removedOk = removeBlock(x, y, z);
    const left = cellsApart(before, WORLD.voxels.codes);
    check(`far edit at (${x},${y},${z}): removing restores air and every other cell`, removedOk && blockAt(x, y, z) === undefined && !isSolid(x, y, z) && boxesAt(x, y, z).length === boxesBefore && left === 0, `changed=${left}`);
  }
  const rejected = [[0, 88, 0], [0, -9, 0], [200, 5, 0], [0, 5, -201]].every((c) => !placeBlock(...c, 'stone'));
  const untouched = changedCells() === 0 && rowsOf(exported()).length === 0;
  const top = placeBlock(0, 87, 0, 'stone') && blockAt(0, 87, 0) === 'stone' && changedCells() === 1 && rowsOf(exported()).join() === 'world 0 87 0 air > stone floating' && removeBlock(0, 87, 0);
  check('edits outside the world store are rejected without an edit entry, the top layer is editable', rejected && untouched && top && changedCells() === 0 && rowsOf(exported()).length === 0);
}

{
  const grid = await import(W + '/render/grid.ts');
  const sectors = await import(W + '/render/sectors.ts');
  const { CHUNKS, chunkAt, drain } = await import(W + '/map/chunks.ts');
  const ARENA_CHUNKS = [...new Set(Array.from({ length: 77 * 77 }, (_, i) => chunkAt(Math.floor(i / 77) - 38, (i % 77) - 38)))];
  drain(sectors.buildMeshes(ARENA_CHUNKS, () => {}));
  const KEYS = ['groups', 'slots', 'shorts', 'bytes', 'water', 'flips'];
  const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  const sameMesh = (a, b) => !a === !b && (!a || KEYS.every((k) => bytes(a[k]).equals(bytes(b[k]))));
  const initial = ARENA_CHUNKS.map((c) => sectors.chunkMeshes[c]);
  const mismatches = [];
  const update = (label) => {
    const dirty = sectors.updateMeshes();
    const kept = [grid.LIGHT.slice(), grid.SKY.slice()];
    grid.lightWorld();
    const lit = bytes(kept[0]).equals(bytes(grid.LIGHT)) && bytes(kept[1]).equals(bytes(grid.SKY));
    const stale = [...new Set([...ARENA_CHUNKS, ...dirty])].filter((c) => !sameMesh(sectors.chunkMeshes[c], mesher.meshChunk(c)));
    if (!lit || stale.length) mismatches.push(`${label}: light ${lit ? 'ok' : 'stale'}, stale chunks ${stale}`);
    return dirty;
  };
  const STRUCTURE = [
    ...[0, 1, 2, 3].flatMap((x) => [0, 1, 2, 3].map((z) => [x, 0, z, x === 3 && z === 1 ? 'glowstone' : 'stone'])),
    ...[-1, 0, 1, 2, 3, 4].flatMap((x) => [-1, 0, 1, 2, 3, 4].filter((z) => x === -1 || x === 4 || z === -1 || z === 4).map((z) => [x, 1, z, 'stone'])),
    [1, 1, 1, 'stone'], [0, 1, 0, 'slabBrick'], [2, 1, 1, 'glassPane'], [2, 1, 2, 'glassPane'], [0, 1, 2, 'water'], [1, 1, 2, 'water'],
  ];
  const build = (ox, oy, oz, label) => {
    for (const [x, y, z, id] of STRUCTURE) if (!placeBlock(ox + x, oy + y, oz + z, id)) throw new Error(`cannot place ${id} at ${ox + x},${oy + y},${oz + z}`);
    const dirty = update(`${label} placed`);
    let flows = 0;
    for (let x = -1; x <= 4; x++) for (let z = -1; z <= 4; z++) if (map.isFlowing(ox + x, oy + 1, oz + z)) flows++;
    const quads = [];
    let chunks = 0;
    for (const c of dirty) {
      const m = mesher.meshChunk(c, false);
      const before = quads.length;
      for (let q = 0; m && q < m.flips.length; q++) {
        const v = (k) => {
          const { position: [x, y, z], normal, uv = [], d = 2, surface = 'water', color = [], light = 0 } = unpack(m, k);
          return [...[x - ox, y - oy, z - oz, ...normal, ...uv, d, ...color, light].map(f), surface].join(',');
        };
        if (unpack(m, q * 4).position[1] >= oy - 1) quads.push(`${[0, 1, 2, 3].map((k) => v(q * 4 + k)).join('|')}#${m.flips[q]}`);
      }
      if (quads.length > before) chunks++;
    }
    for (const [x, y, z] of [...STRUCTURE].reverse()) removeBlock(ox + x, oy + y, oz + z);
    update(`${label} removed`);
    return { quads: quads.sort(), chunks, flows };
  };
  const inside = build(-2, 60, -2, 'inside chunk');
  const corner = build(-9, 60, -9, 'across chunk corner');
  check('per-chunk mesher: a structure across a chunk corner meshes exactly like inside one chunk (no seams in faces, AO, light, panes, water, flowing water)', inside.flows > 0 && inside.quads.length > 0 && inside.quads.join() === corner.quads.join() && inside.chunks === 1 && corner.chunks === 4, `${inside.quads.length} vs ${corner.quads.length} quads, in ${inside.chunks} vs ${corner.chunks} chunks, ${inside.flows} flowing cells`);
  const mid = (placeBlock(0, 70, 0, 'stone'), update('mid-chunk place'));
  const midBack = (removeBlock(0, 70, 0), update('mid-chunk remove'));
  const edge = (placeBlock(-8, 70, 0, 'stone'), update('chunk edge place'));
  removeBlock(-8, 70, 0);
  update('chunk edge remove');
  const cornerEdit = (placeBlock(-8, 70, -8, 'stone'), update('chunk corner place'));
  removeBlock(-8, 70, -8);
  update('chunk corner remove');
  const counts = [mid, midBack, edge, cornerEdit].map((d) => d.size);
  check('edit update: re-meshes 1 chunk mid-chunk, 2 at an edge, 4 at a corner', counts.join() === '1,1,2,4' && [...mid][0] === chunkAt(0, 0) && [...cornerEdit].every((c) => [chunkAt(-9, -9), chunkAt(-8, -9), chunkAt(-9, -8), chunkAt(-8, -8)].includes(c)), `dirty chunk counts ${counts}`);
  check('edit update: after every edit the re-meshed chunks and the light field equal a from-scratch build, and removing restores the initial meshes', mismatches.length === 0 && ARENA_CHUNKS.every((c, i) => sameMesh(initial[i], sectors.chunkMeshes[c])), mismatches.join('; '));
  const built = sectors.sectorGeometries(-1);
  const geometries = built.flatMap((s) => [s.blocks, s.water]).filter(Boolean);
  const quads = sectors.chunkMeshes.reduce((n, m) => n + (m ? m.flips.length : 0), 0);
  const indices = geometries.reduce((n, g) => n + g.index.count, 0);
  const contiguous = geometries.every((g) => {
    const { details, rest } = g.userData;
    const cutout = built.find(({ blocks }) => blocks === g)?.cutout?.groups ?? [];
    const ends = [...details.flatMap(({ near, far }) => [near, far]), ...rest, ...cutout].map(({ start, count }) => [start, count]).sort(([a, n], [b, m]) => a - b || n - m);
    return ends.every(([start], i) => start === (i ? ends[i - 1][0] + ends[i - 1][1] : 0)) && ends.at(-1)[0] + ends.at(-1)[1] === g.index.count;
  });
  const bounded = geometries.every((g) => { const p = g.attributes.position, { center, radius } = g.boundingSphere; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - center.x, p.getY(i) - center.y, p.getZ(i) - center.z) > radius + 1e-3) return false; return true; });
  check('sector geometries hold every chunk quad once in contiguous material groups, inside their bounding spheres', indices === quads * 6 && contiguous && bounded && CHUNKS === 25, `${geometries.length} geometries, ${indices / 6} quads in sectors vs ${quads} in chunks`);
  placeBlock(0, 70, 0, 'latticeStarX');
  const reach = 40 + sectors.NEARBY;
  const eyeAt = (x, y = -8) => ({ x, y, z: 0 });
  sectors.updateDetail(eyeAt(0));
  const shown = (eye) => {
    const switched = sectors.updateDetail(eye);
    const { groups, userData } = sectors.sectorGeometries(-2).find(({ blocks }) => blocks).blocks;
    const [shows] = userData.details;
    const drawn = ['near', 'far'].filter((level) => groups.some(({ start, count }) => start === shows[level].start && count === shows[level].count));
    return `${drawn.join('+')}${switched ? '!' : ''}`;
  };
  const levels = [0, 72, 75, 70, 65, reach + 5, reach + 1, reach - 1, reach + 5, reach + 7, 0].map((x) => shown(eyeAt(x))).join();
  check('far version: a sector draws both versions while it fades, only one outside the fade, with slack, and reports every switch once', levels === 'near,near,near+far!,near+far,near!,far!,far,near+far!,near+far,far!,near!', levels);
  const heights = [0, 80, 250, 265, 0].map((y) => shown(eyeAt(0, y))).join();
  check('far version: height above the map counts as distance', heights === 'near,near,near+far!,far!,near!', heights);
  const onPhone = `${cores(2)}
    const { levelAt } = await import('${W}/render/sectors.ts');
    let level = 'near';
    const seen = [[0, 0], [53, 0], [55, 0], [49, 0], [47, 0], [0, 250], [0, 0]].map(([x, y]) => (level = levelAt({ x, y, z: 0 }, { x: -40, z: -40 }, level)));
    console.log(seen.join());`;
  const phone = Bun.spawnSync([process.execPath, '-e', onPhone]).stdout.toString().trim();
  check('far version: a phone draws one version at a time and switches close to the player', phone === 'near,near,far,far,near,far,near', phone);
  removeBlock(0, 70, 0);
  sectors.sectorGeometries(-3);
}

{
  const { CEILING } = await import(W + '/physics/world.ts');
  const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) < tolerance;
  const fly = (o = {}) => input({ mayFly: true, yaw: -90, ...o });
  const airborne = (x, y, z) => Object.assign(core.createPlayerState(x, y, z), { flying: true });
  const overlap = (s) => {
    const p = s.box, out = [], e = 1e-7;
    PHYSICS_WORLD.collectBoxes(p.minX, p.minY, p.minZ, p.maxX, p.maxY, p.maxZ, out);
    return out.some((b) => b.minX < p.maxX - e && b.maxX > p.minX + e && b.minY < p.maxY - e && b.maxY > p.minY + e && b.minZ < p.maxZ - e && b.maxZ > p.minZ + e);
  };

  const taps = (gap, mayFly) => {
    const s = core.createPlayerState(0.5, 60, 0.5);
    run(s, fly({ jump: true, mayFly }), 1);
    run(s, fly({ mayFly }), gap - 1);
    run(s, fly({ jump: true, mayFly }), 1);
    return s.flying;
  };
  const held = run(core.createPlayerState(0.5, 60, 0.5), fly({ jump: true }), 40);
  check('fly: a second jump press 2 to 6 ticks after the first toggles it, 7 ticks is too late, holding jump never does, and it needs mayFly', [2, 3, 4, 5, 6].every((n) => taps(n, true)) && !taps(7, true) && !held.flying && !taps(3, false));

  const cruise = (o, n = 200) => run(airborne(-150.5, 100, 0.5), fly(o), n);
  const walk = cruise({ forward: 1 });
  const sprint = cruise({ forward: 1, sprintKey: true });
  const speed = (s) => Math.hypot(s.x - s.prevX, s.z - s.prevZ) * 20;
  check('fly: 10.89 m/s forward and 21.78 m/s sprinting', near(speed(walk), (20 * 0.05 * 0.98) / 0.09, 1e-4) && near(speed(sprint), (20 * 0.1 * 0.98) / 0.09, 1e-4), `${f(speed(walk))} / ${f(speed(sprint))}`);

  const rise = run(airborne(0.5, 40, 0.5), fly({ jump: true }), 60);
  const sink = run(airborne(0.5, 90, 0.5), fly({ sneak: true }), 60);
  const both = run(airborne(0.5, 60, 0.5), fly({ jump: true, sneak: true }), 60);
  check('fly: 7.5 m/s up with jump, 7.5 m/s down with sneak, both cancel out', near((rise.y - rise.prevY) * 20, 7.5, 1e-4) && near((sink.y - sink.prevY) * 20, -7.5, 1e-4) && both.y === 60, `${f((rise.y - rise.prevY) * 20)} / ${f((sink.y - sink.prevY) * 20)} / ${f(both.y)}`);

  let vx = 0, x = 0.5, drift = 0;
  const glide = airborne(0.5, 60, 0.5);
  for (let i = 0; i < 80; i++) {
    core.tick(glide, fly({ forward: i < 20 ? 1 : 0 }), PHYSICS_WORLD);
    if (Math.abs(vx) < 0.005) vx = 0;
    if (i < 20) vx += 0.05 * 0.98;
    x += vx;
    vx *= 0.91;
    drift = Math.max(drift, Math.abs(glide.x - x));
  }
  check('fly: speeds up and glides to a stop with 0.91 air friction, and hovers without sinking', drift < 1e-4 && glide.vx === 0 && glide.y === 60 && glide.flying, `max error ${drift.toExponential(1)}, glided ${f(glide.x - 0.5)}`);

  check('fly: FOV grows by 1.1, times 1.15 when sprinting', near(walk.fov, 1.1) && near(sprint.fov, 1.1 * 1.15), `${f(walk.fov)} / ${f(sprint.fov)}`);

  const wall = [];
  for (let y = 60; y < 66; y++) for (let a = -3; a <= 3; a++) wall.push([4, y, a], [-4, y, a], [a, y, 4], [a, y, -4]);
  for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) wall.push([a, 66, b], [a, 59, b]);
  for (const c of wall) placeBlock(...c, 'stone');
  const stops = Object.entries(DIRS).map(([d, [dx, dz, yaw]]) => {
    const s = run(airborne(0.5, 61, 0.5), fly({ forward: 1, sprintKey: true, yaw }), 60);
    return { d, at: dx ? s.x : s.z, want: dx + dz > 0 ? 3.7 : -2.7, sprinting: s.sprinting, flying: s.flying };
  });
  check('fly: sprinting into a wall stops at the wall from all four sides', stops.every((s) => near(s.at, s.want, 1e-6) && s.flying), stops.map((s) => `${s.d} ${f(s.at)}`).join(', '));
  const roof = run(airborne(0.5, 61, 0.5), fly({ jump: true }), 60);
  const floor = run(airborne(0.5, 62, 0.5), fly({ sneak: true }), 60);
  check('fly: the head stops at the ceiling, and touching the floor ends the flight', near(roof.y, 66 - 1.8) && roof.flying && floor.y === 60 && floor.onGround && !floor.flying, `roof y=${f(roof.y)}, floor y=${f(floor.y)}`);
  for (const c of wall) removeBlock(...c);

  const corner = run(airborne(190.5, 90, -190.5), fly({ forward: 1, strafe: 1, jump: true, sprintKey: true }), 200);
  check('fly: stays inside the world walls and under the height limit', near(corner.x, WORLD_EDGE - 0.3) && near(corner.z, -WORLD_EDGE + 0.3) && near(corner.y, CEILING - 1.8), `(${f(corner.x)},${f(corner.y)},${f(corner.z)})`);

  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = (...options) => options[Math.floor(random() * options.length)];
  const s = airborne(START[0], START[1] + 2, START[2]);
  let inside = 0, bumps = 0, landings = 0, below = 0, where = '';
  const visited = new Set();
  for (let leg = 0; leg < 6000; leg++) {
    const inp = fly({ forward: pick(1, 1, 1, 0, -1), strafe: pick(0, 0, 1, -1), jump: random() < 0.3, sneak: random() < 0.45, sprintKey: random() < 0.6, yaw: random() * 360 - 180 });
    for (let i = 0; i < 15; i++) {
      if (!s.flying) { landings++; s.flying = true; }
      core.tick(s, inp, PHYSICS_WORLD);
      if (s.collidedHorizontally) bumps++;
      if (s.y < -20) below++;
      if (overlap(s)) { inside++; where ||= `(${f(s.x)},${f(s.y)},${f(s.z)})`; }
      visited.add(`${Math.floor(s.x / 16)},${Math.floor(s.z / 16)}`);
    }
  }
  check('fly: 90,000 ticks of random flight over the map never end inside a block', inside === 0 && below === 0 && bumps > 1000 && landings > 100 && visited.size > 200, `inside=${inside} ${where} bumps=${bumps} landings=${landings} chunks=${visited.size}`);
}

{
  const { createHash } = await import('node:crypto');
  const { settleFluids } = await import(W + '/map/fluids.ts');
  const { WATER_GROUP } = mesher;
  const { chunkAt } = await import(W + '/map/chunks.ts');
  const { voxelIndex, LIQUID_KIND, LIQUID_LEVEL, CODES } = map;
  const codes = WORLD.voxels.codes;
  const hash = (a = codes) => createHash('sha1').update(a).digest('hex');
  resetWorld();
  const R = 11, FLOOR = 75, Y = FLOOR + 1, TOP = 87;
  let clear = true;
  for (let x = -R - 1; x <= R + 1; x++) for (let z = -R - 1; z <= R + 1; z++) for (let y = FLOOR - 2; y <= TOP; y++) if (blockAt(x, y, z) !== undefined) clear = false;
  check(`liquid test platform: x,z -${R + 1}..${R + 1} from y ${FLOOR - 2} to the top is clear sky`, clear);
  const set = (x, y, z, id) => { if (!(id ? placeBlock(x, y, z, id) : removeBlock(x, y, z))) throw new Error(`cannot ${id ? 'place ' + id : 'remove'} at ${x},${y},${z}`); };
  const platform = () => { resetWorld(); for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) set(x, FLOOR, z, 'stone'); };
  const box = (fn) => { for (let x = -R - 1; x <= R + 1; x++) for (let z = -R - 1; z <= R + 1; z++) for (let y = FLOOR - 2; y <= TOP; y++) fn(x, y, z, voxelIndex(x, y, z)); };
  const liquids = () => { const out = new Map(); box((x, y, z, i) => { if (LIQUID_KIND[codes[i]]) out.set(`${x},${y},${z}`, blockAt(x, y, z)); }); return out; };
  const same = (a, b) => a.size === b.size && [...a].every(([k, id]) => b.get(k) === id);
  const oracle = () => {
    const v = { codes: codes.slice() };
    const sources = [];
    box((x, y, z, i) => { if (LIQUID_LEVEL[v.codes[i]]) v.codes[i] = 0; else if (LIQUID_KIND[v.codes[i]]) sources.push({ index: i, code: v.codes[i] }); });
    for (const c of settleFluids(v, sources)) v.codes[c.index] = c.code;
    return hash(v.codes) === hash();
  };

  platform();
  set(0, Y, 0, 'water');
  let bad = 0;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const d = Math.abs(x) + Math.abs(z); if (blockAt(x, Y, z) !== (d === 0 ? 'water' : d <= 7 ? `water${d}` : undefined)) bad++; }
  check('liquid: a source on flat ground spreads levels 1..7 in a diamond and nothing beyond', bad === 0 && liquids().size === 113 && oracle(), `${liquids().size} liquid cells, ${bad} cells off the diamond`);

  platform();
  for (let y = Y; y <= Y + 3; y++) set(0, y, 0, 'stone');
  set(0, Y + 4, 0, 'water');
  const ledge = new Map([[`0,${Y + 4},0`, 'water']]);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ledge.set(`${dx},${Y + 4},${dz}`, 'water1'); for (let y = Y; y <= Y + 3; y++) ledge.set(`${dx},${y},${dz}`, 'waterFall'); }
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const d = Math.abs(x) + Math.abs(z); if (d >= 2 && d <= 8) ledge.set(`${x},${Y},${z}`, `water${d - 1}`); }
  check('liquid: a source on a ledge falls down four columns and spreads from the landing cells', same(liquids(), ledge) && oracle(), `${liquids().size} liquid cells, expected ${ledge.size}`);

  const corridor = () => { for (let x = -7; x <= 3; x++) for (const z of [-2, 2]) set(x, Y, z, 'stone'); for (const z of [-1, 0, 1]) set(-7, Y, z, 'stone'); };
  const hole = () => { set(-3, FLOOR - 1, 0, 'stone'); set(-3, FLOOR, 0, null); };
  platform(); corridor(); set(-6, Y, 0, 'water');
  const flooded = liquids().size;
  hole();
  const channel = new Map([[`-6,${Y},0`, 'water'], [`-5,${Y},0`, 'water1'], [`-4,${Y},0`, 'water2'], [`-3,${Y},0`, 'water3'], [`-3,${FLOOR},0`, 'waterFall']]);
  const sourceFirst = hash();
  check('liquid: in a 3-wide corridor the source floods it, and once a hole is dug 3 cells away it flows only toward the hole', flooded === 22 && same(liquids(), channel) && oracle(), `flooded ${flooded} cells, then ${[...liquids()].map(([k, id]) => `${k}=${id}`).join(' ')}`);
  platform(); corridor(); hole(); set(-6, Y, 0, 'water');
  const holeFirst = hash();
  platform(); set(-4, Y, 0, 'water'); set(4, Y, 0, 'water');
  const both = hash();
  set(-4, Y, 0, null);
  const removed = hash();
  platform(); set(4, Y, 0, 'water'); set(-4, Y, 0, 'water');
  const swapped = hash();
  platform(); set(4, Y, 0, 'water');
  const alone = hash();
  check('liquid: removing one of two overlapping sources dries everything only it fed and leaves the other flow as if placed alone', removed === alone && removed !== both && oracle());
  check('liquid: the same edits in a different order give the same store (corridor, hole and source; two sources)', sourceFirst === holeFirst && both === swapped);

  platform(); set(0, Y, 0, 'water'); set(2, Y, 0, 'stone');
  check('liquid: a solid block placed into a flowing cell replaces it and the flow re-settles around it', blockAt(2, Y, 0) === 'stone' && blockAt(3, Y, 0) === 'water5' && blockAt(1, Y, 0) === 'water1' && blockAt(6, Y, 0) === undefined && oracle(), `(3,${Y},0)=${blockAt(3, Y, 0)}, (6,${Y},0)=${blockAt(6, Y, 0)}, ${liquids().size} liquid cells`);

  platform(); set(-4, Y, 0, 'water');
  const water = liquids();
  set(4, Y, 0, 'lava');
  const mixed = liquids();
  const lava = [...mixed].filter(([, id]) => id.startsWith('lava'));
  const touching = lava.filter(([k]) => { const [x, y, z] = k.split(',').map(Number); return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => mixed.get(`${x + dx},${y},${z + dz}`)?.startsWith('water')); }).length;
  check('liquid: water and lava stop at each other: the water flow stays as it was, lava fills only dry cells, nothing else appears', [...water].every(([k, id]) => mixed.get(k) === id) && mixed.size === water.size + lava.length && lava.length > 40 && touching > 0 && oracle(), `${water.size} water, ${lava.length} lava, ${touching} lava cells touching water`);

  platform();
  for (let x = 3; x <= 11; x++) for (let z = 3; z <= 11; z++) if (x === 3 || x === 11 || z === 3 || z === 11) set(x, Y, z, 'stone');
  for (const [x, z] of [[4, 4], [5, 4], [4, 5], [5, 5]]) set(x, Y, z, 'water');
  set(8, FLOOR - 1, 5, 'stone'); set(8, FLOOR, 5, null);
  const tops = new Map();
  let sloped = 0;
  for (const c of new Set([chunkAt(7, 7), chunkAt(8, 7), chunkAt(7, 8), chunkAt(8, 8)])) {
    const m = mesher.meshChunk(c);
    for (let q = m.groups[WATER_GROUP]; q < m.groups[WATER_GROUP + 1]; q++) {
      const up = unpack(m, q * 4).normal[1];
      if (up <= 0.5) continue;
      if (up < 1) sloped++;
      for (let k = 0; k < 4; k++) { const [x, y, z] = unpack(m, q * 4 + k).position; const key = `${x},${Math.ceil(y) - 1},${z}`; tops.set(key, [...(tops.get(key) ?? []), y]); }
    }
  }
  const cracks = [...tops].filter(([, ys]) => ys.some((y) => y !== ys[0]));
  check('liquid mesh: a pool feeding a stream to a hole across a chunk corner gives every shared top corner one height (no cracks between sloped, flat and neighbouring-chunk cells)', sloped > 4 && cracks.length === 0 && oracle(), `${sloped} sloped tops, ${tops.size} corners, cracks ${cracks.map(([k, ys]) => `${k}:${ys.join('/')}`).join(' ')}`);

  resetWorld();
  check('liquid: reset restores the generated world after flows', hash() === hash(generated.codes) && changedCells() === 0 && rowsOf(exported()).length === 0);
  platform(); corridor(); set(-6, Y, 0, 'water'); set(0, Y, 0, 'lava');
  const first = exported();
  const session = hash();
  resetWorld();
  applyEdits(WORLD.voxels, parseEdits(first), PARTS);
  const reloaded = hash() === session && changedCells() === 0;
  set(-6, Y, 0, null); set(0, Y, 0, null); hole(); set(-6, Y, 1, 'water'); set(-1, Y, 0, 'stone');
  const second = exported();
  const baked = { codes: generated.codes.slice() };
  applyEdits(baked, parseEdits(second), PARTS);
  const cellOf = ({ part, x, y, z }) => `${part} ${x} ${y} ${z}`;
  const after = new Map(parseEdits(second).map((edit) => [cellOf(edit), edit.now]));
  const flows = parseEdits(first).filter(({ now }) => now && LIQUID_LEVEL[CODES[now]]);
  const dried = flows.filter((edit) => !after.has(cellOf(edit))).length;
  const changed = flows.filter((edit) => after.has(cellOf(edit)) && after.get(cellOf(edit)) !== edit.now).length;
  check('liquid export: the text from a session with flows, then from a second session that changes and dries those saved flows, rebuilds the store exactly', reloaded && hash(baked.codes) === hash() && /water\d/.test(first) && /lava\d/.test(first) && dried > 0 && changed > 0, `${rowsOf(first).length} then ${rowsOf(second).length} rows, ${dried} saved flow cells dried out of the text, ${changed} rewritten, store ${hash(baked.codes) === hash() ? 'equal' : 'differs'}`);
  resetWorld();
  codes.set(generated.codes);
}

{
  const { CHUNKS, chunkAt } = await import(W + '/map/chunks.ts');
  const { SURFACES, LAVA_GROUP } = await import(W + '/render/surfaces.ts');
  const grid = await import(W + '/render/grid.ts');
  const { WATER_GROUP, WATER_TOP } = mesher;
  const { POSITION_UNITS, UV_UNITS, SHADE_UNITS, LIGHT_UNITS, SKY_UNITS, TONE_STEPS } = packing;
  const faceOf = ([a, b, c]) => {
    const u = b.position.map((n, i) => n - a.position[i]), v = c.position.map((n, i) => n - a.position[i]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return cross.map((n) => n / Math.hypot(...cross));
  };
  const toned = (n) => n === 0 || (n >= SHADE_UNITS && n <= SHADE_UNITS + 1 + TONE_STEPS);
  const lit = (n) => n >= 0 && n % SKY_UNITS <= LIGHT_UNITS && Math.floor(n / SKY_UNITS) <= LIGHT_UNITS;
  const whole = (n) => Math.abs(n - Math.round(n)) < 1e-9;
  const fits = (n, units, limit) => whole(n * units) && Math.abs(n * units) <= limit;
  const inexact = new Set();
  let boxes = 0, hedges = 0;
  forEachVoxel(WORLD.voxels, (x, y, z, id) => {
    if (id === 'hedge') { hedges++; return; }
    for (const b of liquid(id) ? [[0, 0, 0, 1, WATER_TOP, 1]] : mesher.drawBoxes(id, x, y, z)) {
      boxes++;
      if (!b.every((c, i) => fits([x, y, z][i % 3] + c, POSITION_UNITS, 32767))) inexact.add(id);
    }
  });
  check('packed vertices: every box corner of the world is a whole number of position units, inside their integer ranges', inexact.size === 0 && boxes > 1e6, `${boxes} boxes, inexact: ${[...inexact].join(' ') || 'none'}, ${hedges} hedges of random height left out`);

  grid.lightWorld();
  const same = (a, b) => Math.abs(a - b) < 1e-9;
  const mod = (n) => n - Math.floor(n + 1e-9);
  const AO = new Set([0.18, 0.33, 0.58, 1].map((n) => Math.fround(n)));
  const spans = (corners) => [0, 1, 2].map((a) => [Math.min(...corners.map(({ position }) => position[a])), Math.max(...corners.map(({ position }) => position[a]))]);
  const areaOf = (box) => box.filter(([lo, hi]) => hi > lo).reduce((n, [lo, hi]) => n * (hi - lo), 1);
  const faceArea = (box, d) => {
    let area = 0;
    const [xs, ys, zs] = box.map(([lo, hi], a) => (a === d >> 1 ? [Math.floor(lo - (d & 1 ? 0 : 1e-3)), Math.floor(lo - (d & 1 ? 0 : 1e-3))] : [Math.floor(lo), Math.ceil(hi) - 1]));
    for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) for (let z = zs[0]; z <= zs[1]; z++) {
      const id = blockAt(x, y, z);
      if (id === undefined) continue;
      for (const b of mesher.drawBoxes(id, x, y, z)) {
        if (!same([x, y, z][d >> 1] + b[(d >> 1) + (d & 1 ? 0 : 3)], box[d >> 1][0])) continue;
        area += box.reduce((n, [lo, hi], a) => (a === d >> 1 ? n : n * Math.max(0, Math.min(hi, [x, y, z][a] + b[a + 3]) - Math.max(lo, [x, y, z][a] + b[a]))), 1);
      }
    }
    return area;
  };
  const areas = (m) => {
    const out = new Map();
    for (let q = 0; q < m.groups[LAVA_GROUP]; q++) {
      const corners = [0, 1, 2, 3].map((k) => unpack(m, q * 4 + k));
      const box = spans(corners);
      const { d, surface } = corners[0];
      const key = `${surface},${d},${box[d >> 1][0]}`;
      out.set(key, (out.get(key) ?? 0) + areaOf(box));
    }
    return out;
  };
  const isFar = ({ slots }, q) => (q >= slots[1] && q < slots[2]) || (q >= slots[3] && q < slots[4]);
  let joined = 0, single = 0, grownQuads = 0;
  const uneven = [], loose = [];
  const bad = { position: new Set(), side: new Set(), normal: new Set(), shade: new Set(), slope: new Set() };
  let vertices = 0, sloped = 0;
  for (let c = 0; c < CHUNKS * CHUNKS; c++) {
    const m = mesher.meshChunk(c);
    if (!m) continue;
    const plain = mesher.meshChunk(c, false);
    joined += m.flips.length;
    single += plain.flips.length;
    const [want, got] = [areas(plain), areas(m)];
    if (want.size !== got.size || [...want].some(([key, area]) => Math.abs(area - (got.get(key) ?? 0)) > 1e-6)) uneven.push(c);
    for (let q = 0; q < m.flips.length; q++) {
      const corners = [0, 1, 2, 3].map((k) => unpack(m, q * 4 + k));
      if (corners[0].grown) {
        const box = spans(corners);
        grownQuads++;
        if (isFar(m, q)) continue;
        if (!corners.every(({ grown, normal, surface, d }) => grown && surface === corners[0].surface && d === corners[0].d && normal[d >> 1] === (d & 1 ? -1 : 1))) loose.push(`${c}:${q}`);
        else if (Math.abs(faceArea(box, corners[0].d) - areaOf(box)) > 1e-6) loose.push(`${c}:${q} ${blockAt(...box.map(([lo]) => Math.floor(lo)))} ${box.join(' ')}`);
        for (const { color, light } of corners) if (!(AO.has(Math.fround(color[0] / SHADE_UNITS)) && toned(color[1]) && lit(light))) bad.shade.add('merged');
        continue;
      }
      if (isFar(m, q)) continue;
      const slope = q < m.groups[LAVA_GROUP] && corners.some(({ normal }) => normal.filter((n) => n === 0).length !== 2);
      const normal = slope ? faceOf(corners) : corners[0].normal;
      const axis = normal.findIndex((n) => Math.abs(n) === 1);
      const flat = axis >= 0 && normal.every((n, a) => a === axis || n === 0);
      if (!flat && q < m.groups[WATER_GROUP]) {
        if (q < m.groups[LAVA_GROUP]) bad.normal.add(`quad ${q} of chunk ${c}`);
        continue;
      }
      const centre = [0, 1, 2].map((a) => (corners[0].position[a] + corners[1].position[a] + corners[2].position[a]) / 3 - (flat ? normal[a] : 0) * 1e-3);
      const cell = centre.map(Math.floor);
      const id = blockAt(...cell);
      if (id === 'hedge') continue;
      if (slope && !(id.startsWith('sand') && corners.every((corner) => Math.abs(Math.hypot(...corner.normal) - 1) < 0.02))) bad.normal.add(id);
      const wet = liquid(id);
      const shapes = wet ? [[0, 0, 0, 1, WATER_TOP, 1], [0, WATER_TOP, 0, 1, 1, 1]] : mesher.drawBoxes(id, ...cell);
      for (const { position, uv, d, color, light } of corners) {
        vertices++;
        const p = position.map((n, a) => n - cell[a]);
        if (wet && !shapes.some((b) => p.every((n, a) => same(mod(n), mod(b[a])) || same(mod(n), mod(b[a + 3]))))) {
          sloped++;
          if (p[1] < 0 || p[1] > 1 || ![p[0], p[2]].every((n) => whole(n))) bad.slope.add(id);
        } else if (!wet && !shapes.some((b) => p.every((n, a) => same(n, b[a]) || same(n, b[a + 3])))) bad.position.add(id);
        if (flat) {
          const want = axis === 0 ? [normal[0] > 0 ? 1 - p[2] : p[2], p[1]] : axis === 1 ? [p[0], normal[1] > 0 ? 1 - p[2] : p[2]] : [normal[2] > 0 ? p[0] : 1 - p[0], p[1]];
          if (uv ? !want.every((n, i) => Math.abs(mod(n - uv[i] + 0.5) - 0.5) <= 0.5 / UV_UNITS + 1e-9) : normal[axis] !== (d & 1 ? -1 : 1) || d >> 1 !== axis) bad.side.add(id);
        }
        if (!wet && !(AO.has(Math.fround(color[0] / SHADE_UNITS)) && toned(color[1]) && lit(light))) bad.shade.add(id);
      }
    }
  }
  const failures = Object.entries(bad).filter(([, ids]) => ids.size).map(([kind, ids]) => `${kind}: ${[...ids].slice(0, 5).join(' ')}`);
  check('packed vertices: the meshed world decodes to exact box corners, sides, axis normals and the four AO values', failures.length === 0 && vertices > 1e6 && SURFACES.length <= 128, `${vertices} vertices, ${sloped} on liquid slopes, ${SURFACES.length} surfaces ${failures.join('; ')}`);

  check('merged faces: every one lies on faces of the blocks it covers, and per side, plane and surface they cover the same area as single faces', loose.length === 0 && uneven.length === 0 && grownQuads > 1000 && joined < single, `${single} faces in ${joined} quads, ${grownQuads} merged, off faces: ${loose.slice(0, 5).join('; ')}, uneven chunks ${uneven.slice(0, 5)}`);

  const codes = WORLD.voxels.codes;
  const kept = codes.slice();
  const cellOf = (x, y, z) => ((x - map.X0) * map.SIZE_Z + z - map.Z0) * map.SIZE_Y + y;
  const stone = map.CODES.stone;
  const roofed = [grid.TALL_SPACE + 10, grid.TALL_SPACE - 1].map((height) => {
    codes.fill(0);
    for (let x = map.X0; x < map.X0 + map.SIZE_X; x++) for (let z = map.Z0; z < map.Z0 + map.SIZE_Z; z++) {
      codes[cellOf(x, 0, z)] = stone;
      if (Math.abs(x) < 75 && Math.abs(z) < 75) codes[cellOf(x, height + 1, z)] = stone;
    }
    grid.lightWorld();
    const level = (x) => grid.SKY[cellOf(x, 1, 0)] / grid.SKY_FULL;
    const levels = [-76, -75, -74, -65, 0].map(level);
    const edits = [[20, 1, 3, stone], [20, 1, 3, 0], [-40, height, -40, stone], [30, height + 1, 30, 0], [30, height + 1, 30, stone], [-74, 20, 0, stone], [-74, 20, 0, 0]].map(([x, y, z, code]) => {
      codes[cellOf(x, y, z)] = code;
      grid.resky(new Set([map.columnIndex(x, z)]), new Set());
      const edited = grid.SKY.slice();
      grid.lightWorld();
      return Buffer.compare(edited, grid.SKY) === 0;
    });
    return { levels, edits };
  });
  const facesOf = (blocks) => {
    codes.fill(0);
    for (const [x, y, z, id] of blocks) codes[cellOf(x, y, z)] = map.CODES[id];
    const m = mesher.meshChunk(chunkAt(blocks[0][0], blocks[0][2]), false);
    return Array.from({ length: m.flips.length }, (_, q) => [0, 1, 2, 3].map((k) => unpack(m, q * 4 + k)));
  };
  const floor = [0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 0, z, 'sandstone']));
  const floorTops = ['leaves', 'palmLeaf', 'stone'].map((id) => facesOf([...floor, [1, 1, 1, id]]).filter((quad) => quad.every(({ position, d }) => d === 2 && position[1] === map.Y0 + 1)).length);
  check('hidden faces: blocks under swaying leaves keep their face, near and far, under a still block they lose it', floorTops.join() === '18,18,16', floorTops.join());
  const between = ['steep', 'steepTop'].flatMap((id) => map.FACINGS.map((facing) => {
    const axis = facing === 'N' || facing === 'S' ? 0 : 2;
    const pieces = [0, 1].map((k) => [axis ? 4 : 4 + k, 0, axis ? 4 + k : 4, `${id}${facing}`]);
    const shared = (quads) => quads.filter((quad) => quad.every(({ position }) => position[axis] === 5)).length;
    const [alone, pair] = [facesOf(pieces.slice(0, 1)), facesOf(pieces)];
    return shared(alone) > 0 && shared(pair) === 0 && pair.length === 2 * (alone.length - shared(alone));
  }));
  check('hidden faces: steep pieces side by side have none between them, near and far', between.every(Boolean), between.join());
  codes.set(kept);
  grid.lightWorld();
  const falls = ({ levels }, step) => [1, 1, 1 - step, 1 - 10 * step].every((n, i) => near(levels[i], n, 1e-9));
  check('sky light: under a roof it falls by 1/30 per block, under a very high one by a quarter of that, and edits below equal a from-scratch build', falls(roofed[0], 1 / 120) && falls(roofed[1], 1 / 30) && roofed[0].levels[4] > 0.35 && roofed[1].levels[4] === 0 && roofed.every(({ edits }) => edits.every(Boolean)), roofed.map(({ levels, edits }) => `${levels.map((n) => n.toFixed(2))} ${edits}`).join('; '));

  const dunes = await import(W + '/render/dunes.ts');
  const sizes = { near: 0, far: 0, open: 0, covered: 0 };
  const rough = [];
  for (let c = 0; c < CHUNKS * CHUNKS; c++) {
    const m = mesher.meshChunk(c, false);
    const x0 = Math.floor(c / CHUNKS) * 16, z0 = (c % CHUNKS) * 16;
    for (let x = x0; x < x0 + 16; x++) for (let z = z0; z < z0 + 16; z++) if (dunes.isDune(x, z)) sizes.open++;
    if (!m) continue;
    sizes.near += m.slots[1] + m.slots[3] - m.slots[2];
    sizes.far += m.slots[2] - m.slots[1] + m.slots[4] - m.slots[3];
    for (let q = m.slots[1]; q < m.slots[2]; q++) {
      const corners = [0, 1, 2, 3].map((k) => unpack(m, q * 4 + k));
      const area = areaOf(spans(corners).filter((_, a) => a !== 1));
      if (corners[0].d !== 2 || area <= 1) continue;
      sizes.covered += area;
      for (const { position: [x, y, z], normal } of corners) {
        const around = [-1, 0].flatMap((dx) => [-1, 0].map((dz) => dunes.sandTop(x + dx, z + dz))).filter((top) => top > -100);
        if (y < Math.min(...around) - 0.01 || y > Math.max(...around) + 0.01 || normal[1] < 0.3) rough.push([x, y, z].join());
      }
    }
  }
  check('far version: coarse dunes cover every open dune column once, between the sand heights around each corner', rough.length === 0 && sizes.open > 1000 && sizes.covered === sizes.open, `${sizes.open} open columns, ${sizes.near} single quads near, ${sizes.far} far, off: ${rough.slice(0, 4).join(' ')}`);

  const { modelAt, modelBoxes } = await import(W + '/render/models.ts');
  const inCell = (box) => box.every((n) => n >= 0 && n <= 1 && whole(n * 16)) && [0, 1, 2].every((a) => box[a] < box[a + 3]);
  const unfit = map.MODEL_IDS.filter((id) => {
    for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) {
      const cells = modelAt(id, x, y, x);
      const coarse = modelAt(id, x, y, x, true);
      if (coarse.reduce((n, cell) => n + cell.quads.length, 0) > cells.reduce((n, cell) => n + cell.quads.length, 0) || !coarse.every(({ quads, boxes }) => quads.every(({ box }) => inCell(box)) && boxes.every(inCell)) || (coarse.length === 0)) return true;
      if (!cells.length || !cells.every(({ quads, boxes }) => quads.length && quads.every(({ box, shade }) => inCell(box) && shade > 0 && shade <= 1) && boxes.every(inCell)) || !modelBoxes(id, x, y, x).every(inCell)) return true;
    }
    return false;
  });
  check(`small-cube models: all ${map.MODEL_IDS.length} are made of eighths of a block and stay inside their cells`, unfit.length === 0, unfit.join(' '));

  const tops = [], corners = new Set();
  let area = 0, backwards = 0;
  for (let c = 0; c < CHUNKS * CHUNKS; c++) {
    const m = mesher.meshChunk(c);
    for (let q = m?.groups[WATER_GROUP] ?? 0; q < (m?.groups[WATER_GROUP + 1] ?? 0); q++) {
      const quad = [0, 1, 2, 3].map((k) => unpack(m, q * 4 + k));
      if (quad.some(({ position, normal }) => normal[1] !== 1 || position[1] !== quad[0].position[1])) continue;
      quad.forEach(({ position }) => corners.add(position.join()));
      for (const triangle of [[0, 1, 2], [0, 2, 3]]) {
        const [a, b, d] = triangle.map((k) => quad[k].position);
        const doubled = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
        if (doubled < 0) backwards++;
        if (doubled === 0) continue;
        area += doubled / 2;
        tops.push([a, b, d]);
      }
    }
  }
  let cells = 0, junctions = 0;
  forEachVoxel(WORLD.voxels, (x, y, z, id) => { if (id === 'water' && !blockAt(x, y + 1, z)?.startsWith('water')) cells++; });
  for (const triangle of tops) {
    triangle.forEach(([x0, y, z0], k) => {
      const [x1, , z1] = triangle[(k + 1) % 3];
      const n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
      for (let i = 1; i < n; i++) if (corners.has([x0 + ((x1 - x0) * i) / n, y, z0 + ((z1 - z0) * i) / n].join())) junctions++;
    });
  }
  check('merged water tops: they cover the still water once, face up, and no corner lies inside an edge of another triangle (no T-junctions)', backwards === 0 && junctions === 0 && area >= cells * 0.99 && tops.length < cells / 2, `${cells} open water cells, area ${area}, ${tops.length} triangles, ${junctions} T-junctions, ${backwards} backwards`);
}

{
  const { Vector3 } = await import('three');
  const { breakTarget, placeAtTarget } = await import(W + '/build/placement.ts');
  const { tappedTable } = await import(W + '/machines/tap.ts');
  const boxesIn = (x, y, z) => { const out = []; PHYSICS_WORLD.collectBoxes(x + 0.1, y + 0.1, z + 0.1, x + 0.9, y + 0.9, z + 0.9, out); return out.filter((b) => b.minX < x + 1 && b.maxX > x && b.minY < y + 1 && b.maxY > y && b.minZ < z + 1 && b.maxZ > z).length; };
  resetWorld();
  placeBlock(0, 60, 0, 'sunRingS');
  placeBlock(0, 40, 0, 'stoneTableN');
  const solid = boxesIn(8, 60, 0) > 0 && boxesIn(1, 40, 0) > 0 && boxesIn(0, 60, 0) === 0;
  removeBlock(0, 60, 0);
  check('wide pieces are solid in every cell they cover, and stop being solid when they are broken', solid && boxesIn(8, 60, 0) === 0);

  map.layerPositions('lantern', 1);
  placeBlock(0, 50, 0, 'lantern');
  check('a new lantern is in the list of lamps for every caller', map.layerPositions('lantern', 1).some(([x, y, z]) => x === 0 && y === 50 && z === 0));

  placeBlock(0, 45, 0, 'stone');
  placeBlock(0, 46, 0, 'sandLayer3');
  const onSand = { hit: [0, 46, 0], cell: [0, 46, 0], prev: [0, 47, 0], normalY: 1, yFrac: 0.3, machine: false };
  const nobody = { minX: 90, minY: 90, minZ: 90, maxX: 91, maxY: 92, maxZ: 91 };
  check('a block placed on a layer of sand takes its cell', placeAtTarget('sandstone', onSand, new Vector3(0, -1, 0.1), nobody) && blockAt(0, 46, 0) === 'sandstone' && blockAt(0, 47, 0) === undefined);
  const kept = map.GENERATED.world;
  map.GENERATED.world = { voxels: { codes: WORLD.voxels.codes.slice() } };
  map.setVoxel(map.GENERATED.world.voxels, 0, 46, 0, 'sandLayer3');
  const covered = breakTarget(onSand, nobody) && blockAt(0, 46, 0) === 'sandLayer3';
  check('breaking it brings the layer back, and breaking the layer removes it', covered && breakTarget(onSand, nobody) && blockAt(0, 46, 0) === undefined);
  map.GENERATED.world = kept;

  const { raycastVoxel } = await import(W + '/player/raycast.ts');
  const { pieceBounds } = await import(W + '/physics/world.ts');
  const aim = (from, dir) => raycastVoxel(new Vector3(...from), new Vector3(...dir).normalize(), 7);
  const at = (t) => t?.hit.join();
  const build = (id, from, dir, player = nobody) => placeAtTarget(id, aim(from, dir), new Vector3(...dir), player);
  resetWorld();
  placeBlock(20, 80, 0, 'steepS');
  const upper = aim([17.5, 81.5, 0.5], [1, 0, 0]);
  const { center, size } = pieceBounds(upper?.hit ?? [0, 0, 0]);
  check('build: the upper half of a steep wedge is aimed at, outlined and picked as the whole wedge', at(upper) === '20,80,0' && upper.cell.join() === '20,81,0' && map.genericId(blockAt(...upper.hit)) === 'steep' && center.join() === '20.5,81,0.5' && size.join() === '1,2,1');
  placeBlock(20, 82, 0, 'stone');
  const inside = placeAtTarget('stone', { hit: [20, 82, 0], cell: [20, 82, 0], prev: [20, 81, 0], normalY: -1, yFrac: 0, machine: false }, new Vector3(0, 1, 0), nobody);
  check('build: no block goes into a wedge, one goes next to its upper half', !inside && blockAt(20, 81, 0) === undefined && build('stone', [17.5, 81.5, 0.5], [1, 0, 0]) && blockAt(19, 81, 0) === 'stone');
  removeBlock(19, 81, 0);
  removeBlock(...upper.hit);
  check('build: a removed wedge leaves nothing to aim at', aim([17.5, 81.5, 0.5], [1, 0, 0]) === null && boxesIn(20, 81, 0) === 0);

  placeBlock(30, 60, 0, 'stone');
  const above = [30.5, 62.6, 0.5];
  const standing = { minX: 30.2, minY: 61, minZ: 0.2, maxX: 30.8, maxY: 62.8, maxZ: 0.8 };
  const refused = ['slope', 'steep', 'triangles', 'monolith', 'stoneTable'].filter((id) => build(id, above, [0, -1, 0.01], standing));
  check('build: no piece goes into the player', refused.length === 0 && blockAt(30, 61, 0) === undefined, refused.join(' '));
  placeBlock(30, 66, 0, 'stone');
  const tight = build('monolith', above, [0, -1, 0.01]);
  const fitting = build('steep', above, [0, -1, 0.01]) && blockAt(30, 61, 0) === 'steepS';
  check('build: a piece needs all its cells free', !tight && fitting && !build('stoneTable', [27.5, 62.5, 0.5], [1, 0, 0]));
  removeBlock(30, 61, 0);
  const hung = build('steep', [30.5, 64, 0.5], [0, 1, 0.01]) && blockAt(30, 64, 0) === 'steepTopS' && blockAt(30, 65, 0) === undefined;
  removeBlock(30, 64, 0);
  placeBlock(30, 64, 0, 'stone');
  check('build: a steep piece hangs below its ceiling and needs two free cells there', hung && !placeAtTarget('steep', { hit: [30, 66, 0], cell: [30, 66, 0], prev: [30, 65, 0], normalY: -1, yFrac: 0, machine: false }, new Vector3(0, 1, 0.01), nobody));

  const desk = WORLD.machines[0];
  const onFloor = (id, x, z) => placeAtTarget(id, { hit: [x, 0, z], cell: [x, 0, z], prev: [x, 1, z], normalY: 1, yFrac: 0, machine: false }, new Vector3(1, 0, 0), nobody);
  const beside = ['monolith', 'stoneTable', 'carpet'].map((id) => `${onFloor(id, desk.x, desk.z + 2)} ${onFloor(id, desk.x, desk.z + 10) && removeBlock(desk.x, 1, desk.z + 10)}`);
  check('build: no piece goes into a project table, the same piece goes beside it', beside.every((placed) => placed === 'false true'), beside.join(', '));

  placeBlock(40, 60, 0, 'carpetX');
  placeBlock(43, 59, 0, 'stone');
  const onCarpet = aim([43.5, 61.5, 0.5], [0, -1, 0]);
  check('build: the far end of a carpet is aimed at, and a block stands on it, not above it', at(onCarpet) === '40,60,0' && at(aim([43.5, 60.5, -2], [0, 0, 1])) === undefined && build('urn', [43.5, 61.5, 0.5], [0, -1, 0]) && blockAt(43, 60, 0) === 'urn');
  resetWorld();

  const table = WORLD.machines[0];
  const eye = new Vector3(table.x + 0.5, table.y + 1.62, table.z + 5);
  const towards = (up, across = 0) => new Vector3(table.x + 0.5 + across, table.y + up, table.z + 0.5).sub(eye).normalize();
  check('a tap on the hologram finds its table, a tap beside it does not', tappedTable(eye, towards(2.5), 8) === 0 && tappedTable(eye, towards(2.5, 2.5), 8) === null && tappedTable(eye, towards(2.5), 2) === null);
  resetWorld();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
