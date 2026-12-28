import { SIDE, TALL } from '../../src/home/sky/format';

export type Quad = number[];
export type Placed = [cell: number, quad: Quad];

export const PLANE = [
  [2, 1],
  [0, 2],
  [0, 1],
];

export const indexOf = (x: number, y: number, z: number) => (x * SIDE + z) * TALL + y;
export const inside = (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x < SIDE && y < TALL && z < SIDE;

export function cornerOf(cell: number): [number, number, number] {
  const y = cell % TALL;
  const column = (cell - y) / TALL;
  const z = column % SIDE;
  return [(column - z) / SIDE, y, z];
}
