import { CODES } from '../map/blocks';
import { SIZE_Y, type Voxels, Y0 } from '../map/voxels';
import type { Blueprint, Part } from './parts';

const GROUND = 0;

const plaza: Part = {
  name: 'plaza',
  origin: [0, 0, 0],
  min: [-14, 0, -14],
  max: [14, 4, 14],
  build(at) {
    at.fill([-14, 0, -14], [14, 0, 14], 'smoothStone');
    at.machine({ x: 0, y: 1, z: -11, rotationY: 0, projectIndex: 1 });
    at.machine({ x: -6, y: 1, z: -11, rotationY: 0, projectIndex: 3 });
    at.machine({ x: 6, y: 1, z: -11, rotationY: 0, projectIndex: 2 });
    at.machine({ x: -11, y: 1, z: -3, rotationY: Math.PI / 2, projectIndex: 4 });
    at.machine({ x: -11, y: 1, z: 3, rotationY: Math.PI / 2, projectIndex: 5 });
    at.machine({ x: 11, y: 1, z: -3, rotationY: -Math.PI / 2, projectIndex: 0 });
    at.machine({ x: 11, y: 1, z: 3, rotationY: -Math.PI / 2, projectIndex: 6 });
    at.machine({ x: 0, y: 1, z: 11, rotationY: Math.PI, projectIndex: 7 });
  },
};

export const BLUEPRINT: Blueprint = {
  ground({ codes }: Voxels) {
    for (let base = 0; base < codes.length; base += SIZE_Y) codes.fill(CODES.sand, base, base + GROUND - Y0 + 1);
  },
  parts: [plaza],
};
