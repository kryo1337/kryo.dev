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
export const MACHINE_FORWARD = 0.15;
export const FOUNTAIN_FALLS: [number, number][] = [[0, -3], [3, 0], [0, 3], [-3, 0]];

export const decorSupportY = (spot: DecorSpot) => Math.ceil(spot.y ?? 1) - 1;
