import type { Vector3 } from 'three';
import { blockAt, isFlowing, isMachineCell } from '../map';

export type RayTarget = {
  hit: [number, number, number];
  prev: [number, number, number];
  normalY: number;
  yFrac: number;
  machine: boolean;
} | null;

export function raycastVoxel(origin: Vector3, dir: Vector3, maxDist: number): RayTarget {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = Math.abs(1 / (dir.x || 1e-10));
  const tDeltaY = Math.abs(1 / (dir.y || 1e-10));
  const tDeltaZ = Math.abs(1 / (dir.z || 1e-10));
  let tMaxX = tDeltaX * (dir.x > 0 ? x + 1 - origin.x : origin.x - x);
  let tMaxY = tDeltaY * (dir.y > 0 ? y + 1 - origin.y : origin.y - y);
  let tMaxZ = tDeltaZ * (dir.z > 0 ? z + 1 - origin.z : origin.z - z);
  let px = x;
  let py = y;
  let pz = z;
  let t = 0;
  let axis = 1;
  while (t <= maxDist) {
    const machine = isMachineCell(x, y, z);
    if (((blockAt(x, y, z) !== undefined && !isFlowing(x, y, z)) || machine) && t > 0) {
      const hitY = origin.y + dir.y * t;
      return {
        hit: [x, y, z],
        prev: [px, py, pz],
        normalY: axis === 1 ? -stepY : 0,
        yFrac: hitY - Math.floor(hitY),
        machine,
      };
    }
    px = x;
    py = y;
    pz = z;
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      t = tMaxX;
      tMaxX += tDeltaX;
      axis = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      t = tMaxY;
      tMaxY += tDeltaY;
      axis = 1;
    } else {
      z += stepZ;
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      axis = 2;
    }
  }
  return null;
}
