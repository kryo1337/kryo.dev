const W = new URL('../../src/world', import.meta.url).pathname;
const { WORLD, SPAWN, X0, Y0, Z0, SIZE_X, SIZE_Y, SIZE_Z, blockAt } = await import(W + '/map/index.ts');
const { PHYSICS_WORLD } = await import(W + '/physics/world.ts');
const { generateWorld } = await import(W + '/worldgen/generate.ts');
const { createPlayerState, eyePosition } = await import(W + '/physics/mc189.ts');
const { arrivalPose } = await import(W + '/machines/arrival.ts');
const { PANEL, PANEL_HEIGHT, TABLE_TOP } = await import(W + '/machines/hologram.ts');
const { tappedTable } = await import(W + '/machines/tap.ts');
const { Vector3 } = await import('three');

for (const steps = generateWorld(); !steps.next().done; );

const JUMP = 1.2;
const TALL = 1.8;
const DOOR = 2;
const EDGE = 4;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const RISE = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  ' + info : ''}`); };

const columnOf = (x, z) => {
  const boxes = [];
  PHYSICS_WORLD.collectBoxes(x + 0.2, Y0, z + 0.2, x + 0.8, Y0 + SIZE_Y, z + 0.8, boxes);
  const spans = boxes.filter((b) => b.minX < x + 0.8 && b.maxX > x + 0.2 && b.minZ < z + 0.8 && b.maxZ > z + 0.2).map((b) => [b.minY, b.maxY]).sort((a, b) => a[0] - b[0]);
  const gaps = [];
  let top = null;
  for (const [low, high] of spans) {
    if (top !== null && low - top >= TALL) gaps.push([top, low]);
    top = top === null ? high : Math.max(top, high);
  }
  if (top !== null) gaps.push([top, Infinity]);
  return gaps;
};

const rampAt = (x, z, floor) => {
  for (const [kind, y] of [['steep', Math.ceil(floor) - 2], ['slope', Math.ceil(floor) - 1]]) {
    const id = blockAt(x, y, z);
    if (id?.length === 6 && id.startsWith(kind)) return { low: y, rise: RISE[id[5]] };
  }
  return null;
};

const columns = Array.from({ length: SIZE_X * SIZE_Z }, (_, i) => columnOf(Math.floor(i / SIZE_Z) + X0, (i % SIZE_Z) + Z0));
const first = new Int32Array(columns.length + 1);
columns.forEach((gaps, i) => { first[i + 1] = first[i] + gaps.length; });
const nodes = columns.flatMap((gaps, i) => gaps.map(([floor, roof]) => {
  const x = Math.floor(i / SIZE_Z) + X0, z = (i % SIZE_Z) + Z0;
  return { x, z, floor, roof, ramp: rampAt(x, z, floor) };
}));
const inside = (x, z) => x >= X0 + EDGE && z >= Z0 + EDGE && x < X0 + SIZE_X - EDGE && z < Z0 + SIZE_Z - EDGE;
const footOf = ({ floor, ramp }, x, z) => {
  if (!ramp) return floor;
  const along = x * ramp.rise[0] + z * ramp.rise[1];
  return along > 0 ? ramp.low + 0.25 : along < 0 ? floor : ramp.low + JUMP;
};
const canStep = (a, b, headroom) => footOf(b, b.x - a.x, b.z - a.z) - a.floor <= JUMP && Math.min(a.roof, b.roof) - Math.max(a.floor, b.floor) >= headroom;

function flood(start, backwards, headroom) {
  const seen = new Uint8Array(nodes.length);
  const queue = [start];
  seen[start] = 1;
  for (let head = 0; head < queue.length; head++) {
    const node = nodes[queue[head]];
    for (const [dx, dz] of SIDES) {
      const x = node.x + dx, z = node.z + dz;
      if (!inside(x, z)) continue;
      const column = (x - X0) * SIZE_Z + z - Z0;
      for (let next = first[column]; next < first[column + 1]; next++) {
        if (seen[next] || !(backwards ? canStep(nodes[next], node, headroom) : canStep(node, nodes[next], headroom))) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return seen;
}

const at = ([x, y, z]) => {
  const column = (Math.floor(x) - X0) * SIZE_Z + Math.floor(z) - Z0;
  let best = first[column];
  for (let i = best; i < first[column + 1]; i++) if (nodes[i].floor <= y + 0.5) best = i;
  return best;
};

const start = at(SPAWN);
const reached = flood(start, false, TALL);
const returns = flood(start, true, TALL);
const roomy = flood(start, false, DOOR);

const bottomless = columns.filter((gaps, i) => inside(Math.floor(i / SIZE_Z) + X0, (i % SIZE_Z) + Z0) && !(gaps[0]?.[0] < Y0 + SIZE_Y)).length;
check('every column of the map has ground', bottomless === 0, `${bottomless} without`);

const stuck = nodes.filter((_, i) => reached[i] && !returns[i]);
const spots = new Map();
for (const { x, z, floor } of stuck) {
  const key = `${Math.round(x / 8) * 8} ${Math.round(floor / 4) * 4} ${Math.round(z / 8) * 8}`;
  spots.set(key, (spots.get(key) ?? 0) + 1);
}
check('a player can walk back to the start from every spot they can walk to', stuck.length === 0, [...spots].slice(0, 12).map(([key, n]) => `near ${key}: ${n}`).join(', '));

const projects = new Set();
for (const m of WORLD.machines) {
  const front = [m.x + 0.5 + Math.sin(m.rotationY) * 3, m.y, m.z + 0.5 + Math.cos(m.rotationY) * 3];
  const node = nodes[at(front)];
  const near = Math.abs(node.floor - m.y) <= 1.5;
  check(`project ${m.projectIndex} can be reached on foot without low doorways`, near && roomy[at(front)] === 1 && returns[at(front)] === 1, `front ${front.map((n) => n.toFixed(1)).join(' ')}, floor ${node.floor}`);
  projects.add(m.projectIndex);
}
check('all eight projects are in the world', projects.size === 8 && WORLD.machines.length === 8, `${projects.size} projects, ${WORLD.machines.length} tables`);

const overlap = (a, b) => ['X', 'Y', 'Z'].every((axis) => a['min' + axis] < b['max' + axis] - 1e-6 && a['max' + axis] > b['min' + axis] + 1e-6);
WORLD.machines.forEach((m, table) => {
  const { position, yaw, pitch } = arrivalPose(m.projectIndex);
  const player = createPlayerState(...position, yaw);
  const { box } = player;
  const near = [];
  PHYSICS_WORLD.collectBoxes(box.minX, box.minY, box.minZ, box.maxX, box.maxY, box.maxZ, near);
  const spot = at(position);
  const cell = position.map(Math.floor);
  const lands = Math.abs(nodes[spot].floor - position[1]) < 1e-6 && !near.some((b) => overlap(b, box)) && !PHYSICS_WORLD.material(...cell).water;
  const { x, y, z } = eyePosition(player, 0);
  const eye = new Vector3(x, y, z);
  const [turn, lift] = [yaw, pitch].map((angle) => (angle * Math.PI) / 180);
  const ahead = new Vector3(-Math.sin(turn) * Math.cos(lift), -Math.sin(lift), Math.cos(turn) * Math.cos(lift));
  const corners = [-1, 1].flatMap((across) => [-1, 1].map((up) => new Vector3(
    m.x + 0.5 + Math.cos(m.rotationY) * across * PANEL.width * 0.48,
    m.y + TABLE_TOP + PANEL.lift + PANEL_HEIGHT * (0.5 + up * 0.48),
    m.z + 0.5 - Math.sin(m.rotationY) * across * PANEL.width * 0.48
  ).sub(eye).normalize()));
  const seen = [ahead, ...corners].every((dir) => tappedTable(eye, dir, 8) === table);
  check(`the teleport to project ${m.projectIndex} lands on free ground with the whole hologram in view`, lands && seen && reached[spot] === 1 && returns[spot] === 1, `at ${position.map((n) => n.toFixed(1)).join(' ')}`);
});
check('a project without a table has no teleport', arrivalPose(99) === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
