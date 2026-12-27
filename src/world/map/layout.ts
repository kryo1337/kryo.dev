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

export const SEA_LEVEL = 0;

export const HALL_ORIGIN = [10, 4, 0] as const;
export const HALL_WINDOW = { x: 42, y: 8, radius: 6.6 };

const inHall = (x: number, y: number, z: number): [number, number, number] => [x + HALL_ORIGIN[0], y + HALL_ORIGIN[1], z + HALL_ORIGIN[2]];

export const HALL_LIGHT = {
  window: { x: HALL_WINDOW.x + HALL_ORIGIN[0], y: HALL_WINDOW.y + HALL_ORIGIN[1] + 0.5, z: HALL_ORIGIN[2] + 0.5, radius: HALL_WINDOW.radius },
  from: inHall(0, 0, -8.9),
  to: inHall(38, 19.5, 9.9),
};

export const decorSupportY = (spot: DecorSpot) => Math.ceil(spot.y ?? 1) - 1;
