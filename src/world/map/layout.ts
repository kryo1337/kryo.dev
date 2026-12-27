import type { Voxels } from './voxels';

export interface MachineSpot {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  projectIndex: number;
}

export interface MachineBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface DecorSpot {
  x: number;
  z: number;
  v: number;
  y?: number;
}

export type PlantKind = 'tufts' | 'flowers' | 'mushrooms' | 'rocks';

export interface WorldContent {
  voxels: Voxels;
  machines: MachineSpot[];
  machineCells: Set<number>;
  machineBoxes: MachineBox[];
  decor: Record<PlantKind, DecorSpot[]>;
  decorCells: Set<number>;
}

export interface RoomLight {
  window: { x: number; y: number; z: number; radius: number };
  slot: boolean;
  from: readonly [number, number, number];
  to: readonly [number, number, number];
}

export const PALACE_ORIGIN = [0, 4, 0] as const;
export const FLOOR = 12;
export const HALL_ORIGIN = [10, FLOOR, 0] as const;
export const HALL_WINDOW = { x: 42, y: 8, radius: 6.6 };
export const POOL_ORIGIN = [18, FLOOR, -36] as const;
export const POOL_WINDOW = { x: 52, y: 9, radius: 7 };
export const THRONE_ORIGIN = [18, FLOOR, 36] as const;
export const THRONE_WINDOW = { x: 52, y: 11, radius: 9 };

type Spot = readonly [number, number, number];

const roomLight = (
  [ox, oy, oz]: Spot,
  { x, y, radius }: { x: number; y: number; radius: number },
  slot: boolean,
  [x0, y0, z0]: Spot,
  [x1, y1, z1]: Spot
): RoomLight => ({
  window: { x: x + ox, y: y + oy + 0.5, z: oz + 0.5, radius },
  slot,
  from: [x0 + ox, y0 + oy, z0 + oz],
  to: [x1 + ox, y1 + oy, z1 + oz],
});

export const ROOM_LIGHTS: RoomLight[] = [
  roomLight(HALL_ORIGIN, HALL_WINDOW, true, [0, 0, -8.9], [38, 19.5, 9.9]),
  roomLight(POOL_ORIGIN, POOL_WINDOW, true, [0, 0, -17.9], [50, 20, 18.9]),
  roomLight(THRONE_ORIGIN, THRONE_WINDOW, false, [0, 0, -17.9], [50, 22, 18.9]),
];

export const decorSupportY = (spot: DecorSpot) => Math.ceil(spot.y ?? 1) - 1;
