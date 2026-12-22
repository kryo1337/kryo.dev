import { readFileSync } from "node:fs";
import {
  createPlayerState,
  tick,
  degreesPerCount,
  sensitivityFromPercent,
} from "../../src/components/world/physics/mc189.ts";
import type { BlockMaterial, Box, PhysicsWorld, TickInput } from "../../src/components/world/physics/types.ts";

const file = process.argv[2] ?? new URL("./vectors.json", import.meta.url);
const data = JSON.parse(readFileSync(file, "utf8"));
const tol: number = data.tolerance;

type Cell = { type: string; facing?: string };

const AIR: BlockMaterial = { slipperiness: 0.6, water: false, ladder: false, slime: false };

function cellBoxes(c: Cell): [number, number, number, number, number, number][] {
  switch (c.type) {
    case "full":
    case "ice":
    case "slime":
      return [[0, 0, 0, 1, 1, 1]];
    case "slabBottom":
      return [[0, 0, 0, 1, 0.5, 1]];
    case "slabTop":
      return [[0, 0.5, 0, 1, 1, 1]];
    case "ladder":
      switch (c.facing) {
        case "north":
          return [[0, 0, 0.875, 1, 1, 1]];
        case "south":
          return [[0, 0, 0, 1, 1, 0.125]];
        case "west":
          return [[0.875, 0, 0, 1, 1, 1]];
        case "east":
          return [[0, 0, 0, 0.125, 1, 1]];
      }
      throw new Error("bad facing " + c.facing);
    case "water":
      return [];
  }
  throw new Error("bad type " + c.type);
}

function cellMaterial(c: Cell | undefined): BlockMaterial {
  if (!c) return AIR;
  return {
    slipperiness: c.type === "ice" ? 0.98 : c.type === "slime" ? 0.8 : 0.6,
    water: c.type === "water",
    ladder: c.type === "ladder",
    slime: c.type === "slime",
  };
}

function buildWorld(blocks: { type: string; facing?: string; from: number[]; to: number[] }[]): PhysicsWorld {
  const cells = new Map<string, Cell>();
  for (const b of blocks)
    for (let x = b.from[0]; x <= b.to[0]; x++)
      for (let y = b.from[1]; y <= b.to[1]; y++)
        for (let z = b.from[2]; z <= b.to[2]; z++) cells.set(`${x},${y},${z}`, { type: b.type, facing: b.facing });
  return {
    collectBoxes(minX, minY, minZ, maxX, maxY, maxZ, out: Box[]) {
      for (let x = Math.floor(minX); x <= Math.floor(maxX); x++)
        for (let y = Math.floor(minY) - 1; y <= Math.floor(maxY); y++)
          for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z++) {
            const c = cells.get(`${x},${y},${z}`);
            if (!c) continue;
            for (const [a, b, d, e, f, g] of cellBoxes(c)) {
              const box = { minX: x + a, minY: y + b, minZ: z + d, maxX: x + e, maxY: y + f, maxZ: z + g };
              if (box.maxX > minX && box.minX < maxX && box.maxY > minY && box.minY < maxY && box.maxZ > minZ && box.minZ < maxZ)
                out.push(box);
            }
          }
    },
    material(x, y, z) {
      return cellMaterial(cells.get(`${x},${y},${z}`));
    },
  };
}

let passed = 0;
let failed = 0;
let globalMax = 0;
for (const v of data.vectors) {
  const su = v.setup;
  const world = buildWorld(su.blocks);
  const s = createPlayerState(su.pos.x, su.pos.y, su.pos.z, su.yaw);
  s.vx = su.vel.x;
  s.vy = su.vel.y;
  s.vz = su.vel.z;
  s.onGround = su.onGround;
  s.collidedHorizontally = su.collidedHorizontally;
  s.sprinting = su.sprinting;
  s.sneaking = su.sneaking;
  s.jumpTicks = su.jumpTicks;
  s.airFactor = su.airFactor;
  s.sprintTicksLeft = su.sprintTicksLeft;
  let fail = "";
  let maxErr = 0;
  for (let t = 0; t < v.inputs.length; t++) {
    const i = v.inputs[t];
    const input: TickInput = { forward: i.forward, strafe: i.strafe, jump: i.jump, sneak: i.sneak, sprintKey: i.sprint, yaw: i.yaw };
    tick(s, input, world);
    const e = v.expected[t];
    const actual: Record<string, number | boolean> = { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, onGround: s.onGround, sprinting: s.sprinting };
    for (const k of ["x", "y", "z", "vx", "vy", "vz"]) {
      const err = Math.abs((actual[k] as number) - e[k]);
      maxErr = Math.max(maxErr, err);
      if (!fail && !(err <= tol)) fail = `tick ${t + 1}: ${k} expected ${e[k]} actual ${actual[k]} (diff ${err.toExponential(3)})`;
    }
    for (const k of ["onGround", "sprinting"]) {
      if (!fail && k in e && e[k] !== actual[k]) fail = `tick ${t + 1}: ${k} expected ${e[k]} actual ${actual[k]}`;
    }
  }
  globalMax = Math.max(globalMax, maxErr);
  if (fail) {
    failed++;
    console.log(`FAIL ${v.name}: ${fail}`);
  } else {
    passed++;
    console.log(`PASS ${v.name} (${v.inputs.length} ticks, max abs err ${maxErr.toExponential(2)})`);
  }
}

const checks: [string, number, number][] = [
  ["degreesPerCount(0.5)", degreesPerCount(0.5), 0.15],
  ["degreesPerCount(1)", degreesPerCount(1), 0.6144],
  ["degreesPerCount(0)", degreesPerCount(0), 0.0096],
  ["sensitivityFromPercent(30)", sensitivityFromPercent(30), 0.15],
  ["sensitivityFromPercent(100)", sensitivityFromPercent(100), 0.5],
];
{
  const world = buildWorld([{ type: "full", from: [-3, -1, -60], to: [3, -1, 80] }]);
  const s = createPlayerState(0.5, 0, 0.5);
  s.onGround = true;
  s.vy = -0.0784000015258789;
  const fovs = [1.075, 1.1125, 1.13125, 1.140625];
  for (let t = 0; t < fovs.length; t++) {
    tick(s, { forward: 1, strafe: 0, jump: false, sneak: false, sprintKey: true, yaw: 0 }, world);
    checks.push([`sprint fov tick ${t + 1}`, s.fov, fovs[t]]);
  }
}
let helperFails = 0;
for (const [name, a, e] of checks) {
  const ok = Math.abs(a - e) < 1e-6;
  if (!ok) helperFails++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} = ${a} (expected ${e})`);
}

console.log(`\nvectors: ${passed} passed, ${failed} failed of ${data.vectors.length}; max abs err over all ticks ${globalMax.toExponential(2)}; helper checks: ${checks.length - helperFails}/${checks.length}`);
process.exit(failed || helperFails ? 1 : 0);
