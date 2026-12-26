import { SPAWN } from '../map';
import { createPlayerState, tick, TICK_SECONDS } from '../physics/mc189';
import type { TickInput } from '../physics/types';
import { PHYSICS_WORLD } from '../physics/world';
import { CAMERA } from './camera';
import { INPUT, setFlying, settleJump } from './controls';
import { flyAllowed, type Pose, publishRun, resetRun, restartRun, RUN, stepRun } from './parkour';

const MAX_TICKS = 10;
const VOID_Y = -20;

const TICK_INPUT: TickInput = { forward: 0, strafe: 0, jump: false, sneak: false, sprintKey: false, yaw: 0, mayFly: true };

export const createSimulation = () => ({ player: createPlayerState(...SPAWN), elapsed: 0 });

export type Simulation = ReturnType<typeof createSimulation>;

const axis = (positive: boolean, negative: boolean) => (Number(positive) - Number(negative)) as -1 | 0 | 1;

function readInput(active: boolean) {
  TICK_INPUT.forward = active ? axis(INPUT.forward, INPUT.back) : 0;
  TICK_INPUT.strafe = active ? axis(INPUT.left, INPUT.right) : 0;
  TICK_INPUT.jump = active && INPUT.jump;
  TICK_INPUT.sneak = active && INPUT.sneak;
  TICK_INPUT.sprintKey = active && INPUT.sprint;
  TICK_INPUT.yaw = CAMERA.yaw + (active ? INPUT.heading : 0);
}

function teleport(sim: Simulation, to: Pose) {
  sim.player = createPlayerState(to.x, to.y, to.z, to.yaw);
  sim.player.jumpHeld = TICK_INPUT.jump;
  CAMERA.yaw = TICK_INPUT.yaw = to.yaw;
  CAMERA.pitch = to.pitch;
}

function runTick(sim: Simulation) {
  TICK_INPUT.mayFly = flyAllowed(RUN);
  tick(sim.player, TICK_INPUT, PHYSICS_WORLD);
  if (sim.player.flying) resetRun(RUN);
  const back = !sim.player.flying && stepRun(RUN, sim.player.box, CAMERA.yaw, CAMERA.pitch);
  if (back) teleport(sim, back);
  else if (sim.player.y < VOID_Y) sim.player = createPlayerState(...SPAWN, CAMERA.yaw);
}

export function advanceSimulation(sim: Simulation, delta: number, active: boolean, restart: boolean) {
  sim.elapsed += delta;
  const due = Math.floor(sim.elapsed / TICK_SECONDS);
  sim.elapsed -= due * TICK_SECONDS;
  readInput(active);
  const entry = restart && restartRun(RUN);
  if (entry) teleport(sim, entry);
  for (let i = Math.min(due, MAX_TICKS); i > 0; i--) runTick(sim);
  if (due > 0) settleJump();
  publishRun(RUN);
  setFlying(sim.player.flying);
}
