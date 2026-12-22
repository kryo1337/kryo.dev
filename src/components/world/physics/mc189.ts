import type { BlockMaterial, Box, PhysicsWorld, PlayerState, TickInput, Vec3, ViewBob } from "./types";

const fr = Math.fround;

export const TICK_SECONDS = 0.05;
export const HALF_WIDTH = fr(0.3);
export const HEIGHT = fr(1.8);
export const EYE_HEIGHT = 1.62;
export const EYE_HEIGHT_SNEAK = 1.54;

const STEP_HEIGHT = fr(0.6);
const WALK_SPEED = fr(0.1);
const SPRINT_SPEED = WALK_SPEED * (1 + fr(0.3));
const AIR_FACTOR = fr(0.02);
const AIR_FACTOR_SPRINT = fr(AIR_FACTOR + AIR_FACTOR * 0.3);
const INPUT_MUL = fr(0.98);
const SPRINT_FORWARD_MIN = fr(0.8);
const AIR_FRICTION = fr(0.91);
const GROUND_ACCEL = fr(0.16277136);
const MIN_INPUT = fr(1e-4);
const PI_F = fr(Math.PI);
const DEG_TO_RAD_F = fr(0.017453292);
const SIN_SCALE = fr(10430.378);
const JUMP_VELOCITY = fr(0.42);
const SPRINT_JUMP_BOOST = fr(0.2);
const GRAVITY = 0.08;
const AIR_DRAG = fr(0.98);
const WATER_DRAG = fr(0.8);
const WATER_ACCEL = fr(0.02);
const WATER_JUMP = fr(0.04);
const WATER_SINK = 0.02;
const WATER_HOP = fr(0.3);
const LADDER_SPEED = fr(0.15);
const LADDER_FALL_MAX = 0.15;
const LADDER_CLIMB = 0.2;
const MOMENTUM_THRESHOLD = 0.005;
const SNEAK_SCALE = 0.3;
const SNEAK_GUARD_STEP = 0.05;
const LANDING_PROBE = fr(0.2);
const SPRINT_TIMEOUT = 600;
const DOUBLE_TAP_TICKS = 7;
const JUMP_COOLDOWN = 10;
const FLY_SPEED = 0.55;
const FLY_SPRINT_SPEED = 1.1;
const FLY_VERTICAL = 0.4;
const FLY_ACCEL = 0.5;

const SIN = new Float32Array(65536);
for (let i = 0; i < 65536; i++) SIN[i] = Math.sin((i * 2 * Math.PI) / 65536);

export function mcSin(v: number): number {
  return SIN[Math.trunc(fr(v * SIN_SCALE)) & 65535];
}

export function mcCos(v: number): number {
  return SIN[Math.trunc(fr(fr(v * SIN_SCALE) + 16384)) & 65535];
}

function boxAt(x: number, y: number, z: number): Box {
  return { minX: x - HALF_WIDTH, minY: y, minZ: z - HALF_WIDTH, maxX: x + HALF_WIDTH, maxY: y + HEIGHT, maxZ: z + HALF_WIDTH };
}

function offset(b: Box, dx: number, dy: number, dz: number): Box {
  return { minX: b.minX + dx, minY: b.minY + dy, minZ: b.minZ + dz, maxX: b.maxX + dx, maxY: b.maxY + dy, maxZ: b.maxZ + dz };
}

function expandTowards(b: Box, dx: number, dy: number, dz: number): Box {
  return {
    minX: dx < 0 ? b.minX + dx : b.minX,
    minY: dy < 0 ? b.minY + dy : b.minY,
    minZ: dz < 0 ? b.minZ + dz : b.minZ,
    maxX: dx > 0 ? b.maxX + dx : b.maxX,
    maxY: dy > 0 ? b.maxY + dy : b.maxY,
    maxZ: dz > 0 ? b.maxZ + dz : b.maxZ,
  };
}

function intersects(a: Box, b: Box): boolean {
  return a.maxX > b.minX && a.minX < b.maxX && a.maxY > b.minY && a.minY < b.maxY && a.maxZ > b.minZ && a.minZ < b.maxZ;
}

function collect(world: PhysicsWorld, r: Box): Box[] {
  const out: Box[] = [];
  world.collectBoxes(r.minX, r.minY, r.minZ, r.maxX, r.maxY, r.maxZ, out);
  return out;
}

function hasBoxes(world: PhysicsWorld, r: Box): boolean {
  return collect(world, r).some((b) => intersects(b, r));
}

function hasCell(world: PhysicsWorld, r: Box, test: (m: BlockMaterial) => boolean): boolean {
  for (let x = Math.floor(r.minX); x <= Math.floor(r.maxX); x++)
    for (let y = Math.floor(r.minY); y <= Math.floor(r.maxY); y++)
      for (let z = Math.floor(r.minZ); z <= Math.floor(r.maxZ); z++) if (test(world.material(x, y, z))) return true;
  return false;
}

function clipX(boxes: Box[], p: Box, dx: number): number {
  for (const o of boxes) {
    if (o.maxY <= p.minY || o.minY >= p.maxY || o.maxZ <= p.minZ || o.minZ >= p.maxZ) continue;
    if (dx > 0 && p.maxX <= o.minX) dx = Math.min(dx, o.minX - p.maxX);
    else if (dx < 0 && p.minX >= o.maxX) dx = Math.max(dx, o.maxX - p.minX);
  }
  return dx;
}

function clipY(boxes: Box[], p: Box, dy: number): number {
  for (const o of boxes) {
    if (o.maxX <= p.minX || o.minX >= p.maxX || o.maxZ <= p.minZ || o.minZ >= p.maxZ) continue;
    if (dy > 0 && p.maxY <= o.minY) dy = Math.min(dy, o.minY - p.maxY);
    else if (dy < 0 && p.minY >= o.maxY) dy = Math.max(dy, o.maxY - p.minY);
  }
  return dy;
}

function clipZ(boxes: Box[], p: Box, dz: number): number {
  for (const o of boxes) {
    if (o.maxX <= p.minX || o.minX >= p.maxX || o.maxY <= p.minY || o.minY >= p.maxY) continue;
    if (dz > 0 && p.maxZ <= o.minZ) dz = Math.min(dz, o.minZ - p.maxZ);
    else if (dz < 0 && p.minZ >= o.maxZ) dz = Math.max(dz, o.maxZ - p.minZ);
  }
  return dz;
}

function guardStep(d: number): number {
  if (Math.abs(d) < SNEAK_GUARD_STEP) return 0;
  return d > 0 ? d - SNEAK_GUARD_STEP : d + SNEAK_GUARD_STEP;
}

function onLadder(s: PlayerState, world: PhysicsWorld): boolean {
  return world.material(Math.floor(s.x), Math.floor(s.box.minY), Math.floor(s.z)).ladder;
}

function isInWater(s: PlayerState, world: PhysicsWorld): boolean {
  const b = s.box;
  const r: Box = {
    minX: b.minX + 0.001,
    minY: b.minY + 0.4 + 0.001,
    minZ: b.minZ + 0.001,
    maxX: b.maxX - 0.001,
    maxY: b.maxY - 0.4 - 0.001,
    maxZ: b.maxZ - 0.001,
  };
  return hasCell(world, r, (m) => m.water);
}

function setSprinting(s: PlayerState, on: boolean): void {
  s.sprinting = on;
  s.sprintTicksLeft = on ? SPRINT_TIMEOUT : 0;
}

function moveFlying(s: PlayerState, strafe: number, forward: number, friction: number): void {
  let d = fr(fr(strafe * strafe) + fr(forward * forward));
  if (d < MIN_INPUT) return;
  d = fr(Math.sqrt(d));
  if (d < 1) d = 1;
  const k = fr(friction / d);
  strafe = fr(strafe * k);
  forward = fr(forward * k);
  const r = fr(fr(s.yaw * PI_F) / 180);
  const sin = mcSin(r);
  const cos = mcCos(r);
  s.vx += fr(fr(strafe * cos) - fr(forward * sin));
  s.vz += fr(fr(forward * cos) + fr(strafe * sin));
}

function move(s: PlayerState, world: PhysicsWorld, dx: number, dy: number, dz: number): void {
  const startOnGround = s.onGround;
  const startX = s.x;
  const startZ = s.z;
  let box = s.box;

  if (startOnGround && s.sneaking) {
    while (dx !== 0 && !hasBoxes(world, offset(box, dx, -1, 0))) dx = guardStep(dx);
    while (dz !== 0 && !hasBoxes(world, offset(box, 0, -1, dz))) dz = guardStep(dz);
    while (dx !== 0 && dz !== 0 && !hasBoxes(world, offset(box, dx, -1, dz))) {
      dx = guardStep(dx);
      dz = guardStep(dz);
    }
  }

  const reqX = dx;
  const reqY = dy;
  const reqZ = dz;
  const boxes = collect(world, expandTowards(box, dx, dy, dz));
  const oldBox = box;

  dy = clipY(boxes, box, dy);
  box = offset(box, 0, dy, 0);
  const canStep = startOnGround || (dy !== reqY && reqY < 0);
  dx = clipX(boxes, box, dx);
  box = offset(box, dx, 0, 0);
  dz = clipZ(boxes, box, dz);
  box = offset(box, 0, 0, dz);

  if (canStep && (dx !== reqX || dz !== reqZ)) {
    const noX = dx;
    const noY = dy;
    const noZ = dz;
    const noBox = box;
    const boxes2 = collect(world, expandTowards(oldBox, reqX, STEP_HEIGHT, reqZ));

    const riseA = clipY(boxes2, expandTowards(oldBox, reqX, 0, reqZ), STEP_HEIGHT);
    let a = offset(oldBox, 0, riseA, 0);
    const ax = clipX(boxes2, a, reqX);
    a = offset(a, ax, 0, 0);
    const az = clipZ(boxes2, a, reqZ);
    a = offset(a, 0, 0, az);

    const riseB = clipY(boxes2, oldBox, STEP_HEIGHT);
    let b = offset(oldBox, 0, riseB, 0);
    const bx = clipX(boxes2, b, reqX);
    b = offset(b, bx, 0, 0);
    const bz = clipZ(boxes2, b, reqZ);
    b = offset(b, 0, 0, bz);

    if (ax * ax + az * az > bx * bx + bz * bz) {
      dx = ax;
      dz = az;
      dy = -riseA;
      box = a;
    } else {
      dx = bx;
      dz = bz;
      dy = -riseB;
      box = b;
    }
    dy = clipY(boxes2, box, dy);
    box = offset(box, 0, dy, 0);

    if (noX * noX + noZ * noZ >= dx * dx + dz * dz) {
      dx = noX;
      dy = noY;
      dz = noZ;
      box = noBox;
    }
  }

  s.box = box;
  s.x = (box.minX + box.maxX) / 2;
  s.y = box.minY;
  s.z = (box.minZ + box.maxZ) / 2;
  s.collidedHorizontally = reqX !== dx || reqZ !== dz;
  const collidedV = reqY !== dy;
  s.onGround = collidedV && reqY < 0;

  const land = world.material(Math.floor(s.x), Math.floor(s.y - LANDING_PROBE), Math.floor(s.z));
  if (reqX !== dx) s.vx = 0;
  if (reqZ !== dz) s.vz = 0;
  if (collidedV) {
    if (!land.slime || s.sneaking) s.vy = 0;
    else if (s.vy < 0) s.vy = -s.vy;
  }

  if (!(startOnGround && s.sneaking)) {
    if (s.onGround && land.slime && !s.sneaking && Math.abs(s.vy) < 0.1) {
      const m = 0.4 + Math.abs(s.vy) * 0.2;
      s.vx *= m;
      s.vz *= m;
    }
    const wx = s.x - startX;
    const wz = s.z - startZ;
    s.distWalked += Math.sqrt(wx * wx + wz * wz) * 0.6;
  }
}

function travelLand(s: PlayerState, world: PhysicsWorld, strafe: number, forward: number): void {
  const slip = s.onGround
    ? fr(fr(world.material(Math.floor(s.x), Math.floor(s.box.minY) - 1, Math.floor(s.z)).slipperiness) * AIR_FRICTION)
    : AIR_FRICTION;
  const accel = s.onGround
    ? fr(fr(s.sprinting ? SPRINT_SPEED : WALK_SPEED) * fr(GROUND_ACCEL / fr(fr(slip * slip) * slip)))
    : s.airFactor;
  moveFlying(s, strafe, forward, accel);

  if (onLadder(s, world)) {
    s.vx = Math.min(Math.max(s.vx, -LADDER_SPEED), LADDER_SPEED);
    s.vz = Math.min(Math.max(s.vz, -LADDER_SPEED), LADDER_SPEED);
    if (s.vy < -LADDER_FALL_MAX) s.vy = -LADDER_FALL_MAX;
    if (s.sneaking && s.vy < 0) s.vy = 0;
  }

  move(s, world, s.vx, s.vy, s.vz);
  if (s.collidedHorizontally && onLadder(s, world)) s.vy = LADDER_CLIMB;

  s.vy = (s.vy - GRAVITY) * AIR_DRAG;
  s.vx *= slip;
  s.vz *= slip;
}

function travelWater(s: PlayerState, world: PhysicsWorld, strafe: number, forward: number): void {
  const startY = s.y;
  moveFlying(s, strafe, forward, WATER_ACCEL);
  move(s, world, s.vx, s.vy, s.vz);
  s.vx *= WATER_DRAG;
  s.vy *= WATER_DRAG;
  s.vz *= WATER_DRAG;
  s.vy -= WATER_SINK;
  if (s.collidedHorizontally) {
    const r = offset(s.box, s.vx, s.vy + STEP_HEIGHT - (s.y - startY), s.vz);
    if (!hasBoxes(world, r) && !hasCell(world, r, (m) => m.water)) s.vy = WATER_HOP;
  }
}

export function createPlayerState(x: number, y: number, z: number, yaw = 0): PlayerState {
  return {
    box: boxAt(x, y, z),
    x,
    y,
    z,
    prevX: x,
    prevY: y,
    prevZ: z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: fr(yaw),
    onGround: false,
    collidedHorizontally: false,
    sprinting: false,
    sneaking: false,
    moveForward: 0,
    jumpTicks: 0,
    airFactor: AIR_FACTOR,
    sprintToggleTimer: 0,
    sprintTicksLeft: 0,
    inWater: false,
    fov: 1,
    prevFov: 1,
    bob: 0,
    prevBob: 0,
    tilt: 0,
    prevTilt: 0,
    distWalked: 0,
    prevDistWalked: 0,
  };
}

export function tick(s: PlayerState, input: TickInput, world: PhysicsWorld): void {
  s.prevX = s.x;
  s.prevY = s.y;
  s.prevZ = s.z;
  s.prevFov = s.fov;
  s.prevBob = s.bob;
  s.prevTilt = s.tilt;
  s.prevDistWalked = s.distWalked;
  s.yaw = fr(input.yaw);
  s.inWater = isInWater(s, world);

  if (s.sprintTicksLeft > 0 && --s.sprintTicksLeft === 0) setSprinting(s, false);
  if (s.sprintToggleTimer > 0) s.sprintToggleTimer--;
  const prevSneak = s.sneaking;
  const prevForwardOk = s.moveForward >= SPRINT_FORWARD_MIN;
  let forward = fr(input.forward);
  let strafe = fr(input.strafe);
  if (input.sneak) {
    forward = fr(forward * SNEAK_SCALE);
    strafe = fr(strafe * SNEAK_SCALE);
  }
  s.sneaking = input.sneak;
  s.moveForward = forward;
  const forwardOk = forward >= SPRINT_FORWARD_MIN;
  if (s.onGround && !prevSneak && !prevForwardOk && forwardOk && !s.sprinting) {
    if (s.sprintToggleTimer <= 0 && !input.sprintKey) s.sprintToggleTimer = DOUBLE_TAP_TICKS;
    else setSprinting(s, true);
  }
  if (!s.sprinting && forwardOk && input.sprintKey) setSprinting(s, true);
  if (s.sprinting && (!forwardOk || s.collidedHorizontally)) setSprinting(s, false);

  if (s.jumpTicks > 0) s.jumpTicks--;
  if (Math.abs(s.vx) < MOMENTUM_THRESHOLD) s.vx = 0;
  if (Math.abs(s.vy) < MOMENTUM_THRESHOLD) s.vy = 0;
  if (Math.abs(s.vz) < MOMENTUM_THRESHOLD) s.vz = 0;
  if (input.jump) {
    if (s.inWater) {
      s.vy += WATER_JUMP;
    } else if (s.onGround && s.jumpTicks === 0) {
      s.vy = JUMP_VELOCITY;
      if (s.sprinting) {
        const a = fr(s.yaw * DEG_TO_RAD_F);
        s.vx -= fr(mcSin(a) * SPRINT_JUMP_BOOST);
        s.vz += fr(mcCos(a) * SPRINT_JUMP_BOOST);
      }
      s.jumpTicks = JUMP_COOLDOWN;
    }
  } else {
    s.jumpTicks = 0;
  }
  strafe = fr(strafe * INPUT_MUL);
  forward = fr(forward * INPUT_MUL);

  if (s.inWater) travelWater(s, world, strafe, forward);
  else travelLand(s, world, strafe, forward);

  s.airFactor = s.sprinting ? AIR_FACTOR_SPRINT : AIR_FACTOR;

  const speed = Math.sqrt(s.vx * s.vx + s.vz * s.vz);
  s.bob += ((s.onGround ? Math.min(speed, 0.1) : 0) - s.bob) * 0.4;
  s.tilt += ((s.onGround ? 0 : Math.atan(-s.vy * 0.2) * 15) - s.tilt) * 0.8;
  const fovTarget = ((s.sprinting ? SPRINT_SPEED : WALK_SPEED) / WALK_SPEED + 1) / 2;
  s.fov = Math.min(Math.max(s.fov + (fovTarget - s.fov) * 0.5, 0.1), 1.5);
}

export function tickFly(s: PlayerState, input: TickInput, bounds: Box): void {
  s.prevX = s.x;
  s.prevY = s.y;
  s.prevZ = s.z;
  s.prevFov = s.fov;
  s.prevBob = s.bob;
  s.prevTilt = s.tilt;
  s.prevDistWalked = s.distWalked;
  s.yaw = fr(input.yaw);

  const speed = (input.sprintKey ? FLY_SPRINT_SPEED : FLY_SPEED) / (Math.hypot(input.forward, input.strafe) || 1);
  const forward = input.forward * speed;
  const strafe = input.strafe * speed;
  const r = (s.yaw * Math.PI) / 180;
  const sin = Math.sin(r);
  const cos = Math.cos(r);
  s.vx += (strafe * cos - forward * sin - s.vx) * FLY_ACCEL;
  s.vy += ((Number(input.jump) - Number(input.sneak)) * FLY_VERTICAL - s.vy) * FLY_ACCEL;
  s.vz += (forward * cos + strafe * sin - s.vz) * FLY_ACCEL;
  if (Math.abs(s.vx) < MOMENTUM_THRESHOLD) s.vx = 0;
  if (Math.abs(s.vy) < MOMENTUM_THRESHOLD) s.vy = 0;
  if (Math.abs(s.vz) < MOMENTUM_THRESHOLD) s.vz = 0;

  s.x = Math.min(Math.max(s.x + s.vx, bounds.minX), bounds.maxX);
  s.y = Math.min(Math.max(s.y + s.vy, bounds.minY), bounds.maxY);
  s.z = Math.min(Math.max(s.z + s.vz, bounds.minZ), bounds.maxZ);
  s.box = boxAt(s.x, s.y, s.z);
  s.onGround = false;
  s.collidedHorizontally = false;
  s.sneaking = false;
  s.inWater = false;
  setSprinting(s, false);

  s.bob *= 0.6;
  s.tilt *= 0.2;
  s.fov += (1 - s.fov) * 0.5;
}

export function eyePosition(s: PlayerState, alpha: number): Vec3 {
  return {
    x: s.prevX + (s.x - s.prevX) * alpha,
    y: s.prevY + (s.y - s.prevY) * alpha + (s.sneaking ? EYE_HEIGHT_SNEAK : EYE_HEIGHT),
    z: s.prevZ + (s.z - s.prevZ) * alpha,
  };
}

export function fovMultiplier(s: PlayerState, alpha: number): number {
  return s.prevFov + (s.fov - s.prevFov) * alpha;
}

export function viewBob(s: PlayerState, alpha: number): ViewBob {
  const p = -(s.distWalked + (s.distWalked - s.prevDistWalked) * alpha) * Math.PI;
  const b = s.prevBob + (s.bob - s.prevBob) * alpha;
  const t = s.prevTilt + (s.tilt - s.prevTilt) * alpha;
  return {
    x: Math.sin(p) * b * 0.5,
    y: -Math.abs(Math.cos(p) * b),
    roll: Math.sin(p) * b * 3,
    pitch: Math.abs(Math.cos(p - 0.2) * b) * 5 + t,
  };
}

export function degreesPerCount(sensitivity: number): number {
  const k = sensitivity * 0.6 + 0.2;
  return k * k * k * 8 * 0.15;
}

export function sensitivityFromPercent(percent: number): number {
  return percent / 200;
}
