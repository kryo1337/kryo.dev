import { createJiti } from 'jiti';
const jiti = createJiti(import.meta.url);
const W = new URL('../../src/components/world', import.meta.url).pathname;
const map = await jiti.import(W + '/map.ts');
const core = await jiti.import(W + '/physics/mc189.ts');
const { PHYSICS_WORLD } = await jiti.import(W + '/physics/world.ts');
const parkour = await jiti.import(W + '/parkour.ts');
const { SPAWN, blockAt, placeBlock, removeBlock, isMachineCell } = map;

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };
const input = (o = {}) => ({ forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, ...o });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const empty = (x, y, z) => blockAt(x, y, z) === undefined && !isMachineCell(x, y, z);

const START = [-10, 1, -6], FINISH = [3, 1, -6];
const key = (c) => c.join(',');
const onPlate = (b, [x, y, z]) => b.minX < x + 0.9375 && b.maxX > x + 0.0625 && b.minY < y + 0.0625 && b.maxY > y && b.minZ < z + 0.9375 && b.maxZ > z + 0.0625;

{
  let clear = true;
  for (let x = -11; x <= 4; x++) for (let z = -7; z <= -5; z++) { if (!map.OPAQUE[map.CODES[blockAt(x, 0, z)]]) clear = false; for (let y = 1; y <= 3; y++) if (!empty(x, y, z)) clear = false; }
  for (let y = -25; y < 0; y++) if (!empty(0, y, -7)) clear = false;
  check('course patch x -11..4, z -7..-5 is flat full blocks with clear air, nothing below y 0 at (0, -7)', clear);
}

for (const [c, id] of [[START, 'plateStart'], [FINISH, 'plateFinish']]) {
  if (!placeBlock(...c, id)) throw new Error(`cannot place ${id} at ${c}`);
}

const mem = new Map();
const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
let run = parkour.createRun(() => store);
let s = core.createPlayerState(SPAWN[0], SPAWN[1], SPAWN[2]);
let yaw = -90, pitch = 0;

function frame(inp) {
  core.tick(s, inp, PHYSICS_WORLD);
  const back = parkour.stepRun(run, s.box, yaw, pitch);
  if (back) {
    s = core.createPlayerState(back.x, back.y, back.z, back.yaw);
    yaw = back.yaw;
    pitch = back.pitch;
  } else if (s.y < -20) s = core.createPlayerState(...SPAWN, yaw);
}

function fall() {
  s = core.createPlayerState(0.5, -19.99, -6.5, -90);
  let frames = 0;
  while (s.y < 0 && frames < 10) { frame(input()); frames++; }
  return frames;
}

function standOnStart() {
  s = core.createPlayerState(START[0] + 0.5, 1, START[2] + 0.5, -90);
  let zero = true;
  for (let i = 0; i < 30; i++) { frame(input()); zero &&= run.phase === 'armed' && run.time === 0; }
  return zero;
}

function course(o = {}) {
  let counted = 0, finishEnteredFresh = false;
  const inp = input({ forward: 1, yaw: -90, ...o });
  for (let i = 0; i < 400 && run.phase !== 'finished'; i++) {
    const before = { ...s.box };
    pitch = (i % 37) - 10;
    frame(inp);
    counted = onPlate(s.box, START) ? 0 : counted + 1;
    if (run.phase === 'finished') finishEnteredFresh = onPlate(s.box, FINISH) && !onPlate(before, FINISH);
  }
  return { counted, finishEnteredFresh };
}

{
  check('no run started: stepping does nothing', parkour.stepRun(run, s.box, 0, 0) === null && run.phase === 'idle');
  check('standing on the start plate arms the run and the time stays 0', standOnStart() && run.start.key === key(START), `phase ${run.phase}, time ${run.time}`);
  const walk = course();
  check('walking: time from leaving the start to touching the finish equals the ticks stepped', run.phase === 'finished' && run.time === walk.counted && walk.finishEnteredFresh, `time ${run.time} ticks, counted ${walk.counted}`);
  const walkTime = run.time;
  check('first finish stores the best under the start cell', run.best === walkTime && run.previousBest === null && JSON.parse(mem.get('kryo.world.parkour'))[key(START)] === walkTime, mem.get('kryo.world.parkour'));
  for (let i = 0; i < 20; i++) frame(input());
  check('finish freezes the time', run.time === walkTime && run.phase === 'finished');

  standOnStart();
  const sprint = course({ sprintKey: true });
  check('a faster (sprinting) run replaces the best', sprint.counted === run.time && run.time < walkTime && run.best === run.time && run.previousBest === walkTime && JSON.parse(mem.get('kryo.world.parkour'))[key(START)] === run.time, `walk ${walkTime}, sprint ${run.time}`);
  const sprintTime = run.time;
  fall();
  check('falling after a finished run goes to the world spawn and keeps the result', s.x === SPAWN[0] && s.z === SPAWN[2] && run.phase === 'finished' && run.time === sprintTime);

  standOnStart();
  check('the stored best is shown while armed', run.best === sprintTime);
  course();
  check('a slower run does not replace the best', run.time === walkTime && run.best === sprintTime && run.previousBest === sprintTime && JSON.parse(mem.get('kryo.world.parkour'))[key(START)] === sprintTime, `slower ${run.time}, best ${run.best}`);

  standOnStart();
  for (let i = 0; i < 12; i++) frame(input({ forward: 1, yaw: -90 }));
  const moving = run.phase === 'running' && run.time > 0;
  fall();
  check('falling below -20 during a run returns to the start and resets the run', moving && near(s.x, START[0] + 0.5) && near(s.z, START[2] + 0.5) && run.phase === 'armed' && run.time === 0);

  const fresh = parkour.createRun(() => store);
  run = fresh;
  fall();
  check('falling with no run goes to the world spawn', s.x === SPAWN[0] && s.z === SPAWN[2] && run.phase === 'idle');
  check('a new run instance reads the stored best when armed', standOnStart() && run.best === sprintTime);
}

{
  mem.set('kryo.world.parkour', '{not json');
  run = parkour.createRun(() => store);
  standOnStart();
  const nullBest = run.best === null;
  course();
  check('corrupt stored data is tolerated and overwritten on finish', nullBest && JSON.parse(mem.get('kryo.world.parkour'))[key(START)] === run.time);
  run = parkour.createRun(() => { throw new Error('denied'); });
  standOnStart();
  course();
  check('storage that throws does not break a run', run.phase === 'finished' && run.best === run.time);
}

{
  run = parkour.createRun(() => store);
  let calls = 0;
  const off = parkour.subscribeRun(() => calls++);
  parkour.publishRun(run);
  const idle = parkour.getRunView();
  standOnStart();
  parkour.publishRun(run);
  const armed = parkour.getRunView();
  parkour.publishRun(run);
  const c1 = calls;
  frame(input());
  parkour.publishRun(run);
  check('the view store notifies only when displayed values change and keeps its snapshot otherwise', idle === null && armed?.phase === 'armed' && parkour.getRunView() === armed && c1 === calls && calls >= 1);
  off();
}

check('time formatting m:ss.cc', parkour.formatTicks(247) === '0:12.35' && parkour.formatTicks(1200) === '1:00.00' && parkour.formatTicks(11) === '0:00.55');

for (const c of [START, FINISH]) removeBlock(...c);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
