import type { Vector3 } from 'three';
import { OPAQUE } from '../map/blocks';
import { voxelCode } from '../map/voxels';
import { WORLD } from '../map/world-data';

const REACH = 44;
const TURNS = 6;
const RAYS = [0.35, 0.8, 1.25].flatMap((elevation) =>
  Array.from({ length: TURNS }, (_, i) => {
    const angle = ((i + elevation) / TURNS) * Math.PI * 2;
    return [Math.cos(elevation) * Math.cos(angle), Math.sin(elevation), Math.cos(elevation) * Math.sin(angle)] as const;
  })
);

function seesSky({ x, y, z }: Vector3, [dx, dy, dz]: (typeof RAYS)[number]): boolean {
  for (let step = 1; step <= REACH; step++) {
    if (OPAQUE[voxelCode(WORLD.voxels, Math.floor(x + dx * step), Math.floor(y + dy * step), Math.floor(z + dz * step))]) return false;
  }
  return true;
}

export function skyShare(eye: Vector3): number {
  const share = RAYS.filter((ray) => seesSky(eye, ray)).length / RAYS.length;
  return Math.min(1, share * 1.6);
}
