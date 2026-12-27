const W = new URL('../../src/world', import.meta.url).pathname;
const map = await import(W + '/map/index.ts');
const core = await import(W + '/physics/mc189.ts');
const { PHYSICS_WORLD } = await import(W + '/physics/world.ts');
const parkour = await import(W + '/player/parkour.ts');
const { buildParts } = await import(W + '/worldgen/parts.ts');
map.fillWorld(
  buildParts({
    ground() {},
    parts: [
      {
        name: 'course',
        origin: [0, 0, 0],
        min: [-14, 0, -10],
        max: [7, 6, -2],
        build(at) {
          at.fill([-14, 0, -10], [7, 0, -2], 'smoothStone');
          at.fill([-14, 1, -10], [7, 6, -10], 'brick');
          at.fill([-14, 1, -2], [7, 6, -2], 'brick');
        },
      },
    ],
  })
);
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

function teleport(to) {
  s = core.createPlayerState(to.x, to.y, to.z, to.yaw);
  yaw = to.yaw;
  pitch = to.pitch;
}

function frame(inp) {
  core.tick(s, { ...inp, mayFly: parkour.flyAllowed(run) }, PHYSICS_WORLD);
  if (s.flying) parkour.resetRun(run);
  const back = !s.flying && parkour.stepRun(run, s.box, yaw, pitch);
  if (back) teleport(back);
  else if (s.y < -20) s = core.createPlayerState(...SPAWN, yaw);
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
  check('falling below -20 during a run returns next to the start and resets the run', moving && near(Math.hypot(s.x - START[0] - 0.5, s.z - START[2] - 0.5), 1) && run.phase === 'ready' && run.time === 0, `(${s.x},${s.z}) ${run.phase}`);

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

{
  const cx = START[0] + 0.5, cz = START[2] + 0.5;
  const SIDES = { west: [-1, 0, -90], east: [1, 0, 90], north: [0, -1, 0], south: [0, 1, 180] };
  const walkOn = ([dx, dz, facing]) => {
    run = parkour.createRun(() => store);
    s = core.createPlayerState(cx + dx, 1, cz + dz, facing);
    yaw = facing;
    pitch = 12;
    for (let i = 0; i < 60 && run.phase === 'idle'; i++) frame(input({ forward: 1, yaw }));
    for (let i = 0; i < 20; i++) frame(input({ yaw }));
  };
  const restart = () => {
    const to = parkour.restartRun(run);
    if (to) teleport(to);
    return to;
  };
  const beside = ([dx, dz, facing]) => near(s.x, cx + dx) && near(s.z, cz + dz) && near(s.y, 1) && near(yaw, facing) && pitch === 12;

  run = parkour.createRun(() => store);
  check('restart does nothing before a run', restart() === null && run.phase === 'idle');

  const placed = Object.entries(SIDES).map(([name, side]) => {
    walkOn(side);
    for (let i = 0; i < 40; i++) frame(input({ forward: 1, yaw: -90 }));
    const ran = run.phase === 'running' && run.time > 0;
    restart();
    return [name, ran && beside(side) && run.phase === 'ready'];
  });
  check('restart puts the player one block out on the side they came from, facing the plate', placed.every(([, ok]) => ok), placed.map(([n, ok]) => `${n} ${ok}`).join(', '));

  run = parkour.createRun(() => store);
  s = Object.assign(core.createPlayerState(cx - 1, 2.2, cz, -90), { vx: 0.25 });
  yaw = -90;
  pitch = 12;
  for (let i = 0; i < 20 && run.phase === 'idle'; i++) frame(input({ forward: 1, yaw }));
  const pastCentre = s.x > cx && run.phase === 'armed';
  restart();
  const jumped = pastCentre && beside(SIDES.west);
  walkOn(SIDES.north);
  for (let i = 0; i < 40; i++) frame(input({ jump: i < 10, yaw }));
  restart();
  check('landing on the plate from a jump, past its centre, keeps the side, and so does hopping in place on it', jumped && beside(SIDES.north), `(${s.x},${s.z})`);

  walkOn(SIDES.west);
  restart();
  let still = true;
  for (let i = 0; i < 40; i++) { frame(input()); still &&= run.phase === 'ready' && run.time === 0; }
  course();
  check('the clock stays at 0 next to the plate and counts from leaving it after the run-up', still && run.phase === 'finished' && run.time > 0, `${run.phase} ${run.time}`);
  restart();
  const again = beside([-1, 0, -90].map((v) => v)) || near(s.x, cx - 1);
  check('restart works after the finish and keeps the best time', again && run.phase === 'ready' && run.time === 0 && run.best > 0);

  placeBlock(START[0] - 1, 1, START[2], 'stone');
  s = core.createPlayerState(cx - 0.9, 2, cz, -90);
  run = parkour.createRun(() => store);
  yaw = -90;
  for (let i = 0; i < 60 && run.phase === 'idle'; i++) frame(input({ forward: 1, yaw: -90 }));
  restart();
  const free = !near(s.x, cx - 1) && near(Math.hypot(s.x - cx, s.z - cz), 1) && near(s.y, 1);
  removeBlock(START[0] - 1, 1, START[2]);
  check('a blocked side is skipped for a free one', free, `(${s.x},${s.y},${s.z})`);

  const tapTwice = () => {
    for (const jump of [true, false, true, false]) frame(input({ jump, yaw: -90 }));
    return s.flying;
  };
  walkOn(SIDES.west);
  const armed = tapTwice();
  for (let i = 0; i < 25; i++) frame(input({ forward: 1, yaw: -90 }));
  const running = run.phase === 'running' && !tapTwice() && run.phase === 'running';
  check('double jump does not start flying on the start plate or during the run', !armed && running);
  restart();
  check('flying works after a restart and closes the run', run.phase === 'ready' && tapTwice() && run.phase === 'idle');
  walkOn(SIDES.west);
  course();
  for (let i = 0; i < 20; i++) frame(input());
  check('flying works again after the finish and closes the run', run.phase === 'finished' && tapTwice() && run.phase === 'idle');
}

check('time formatting m:ss.cc', parkour.formatTicks(247) === '0:12.35' && parkour.formatTicks(1200) === '1:00.00' && parkour.formatTicks(11) === '0:00.55');

for (const c of [START, FINISH]) removeBlock(...c);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
