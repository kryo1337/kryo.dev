export interface Box {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface BlockMaterial {
  slipperiness: number;
  water: boolean;
  ladder: boolean;
  slime: boolean;
}

export interface PhysicsWorld {
  collectBoxes(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, out: Box[]): void;
  material(x: number, y: number, z: number): BlockMaterial;
}

export interface TickInput {
  forward: -1 | 0 | 1;
  strafe: -1 | 0 | 1;
  jump: boolean;
  sneak: boolean;
  sprintKey: boolean;
  yaw: number;
  mayFly?: boolean;
}

export interface PlayerState {
  box: Box;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  onGround: boolean;
  collidedHorizontally: boolean;
  sprinting: boolean;
  sneaking: boolean;
  moveForward: number;
  jumpTicks: number;
  airFactor: number;
  sprintToggleTimer: number;
  sprintTicksLeft: number;
  inWater: boolean;
  flying: boolean;
  flyToggleTimer: number;
  jumpHeld: boolean;
  fov: number;
  prevFov: number;
  bob: number;
  prevBob: number;
  tilt: number;
  prevTilt: number;
  distWalked: number;
  prevDistWalked: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ViewBob {
  x: number;
  y: number;
  roll: number;
  pitch: number;
}
