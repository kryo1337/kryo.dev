import type { Vector3 } from 'three';
import { blockAt, isFlowing, isMachineCell, voxelCoords } from '../map';
import type { Box } from '../physics/types';
import { type Cell, widePartsAt } from '../physics/world';

export type RayTarget = {
  hit: Cell;
  cell: Cell;
  prev: Cell;
  normalY: number;
  yFrac: number;
  machine: boolean;
} | null;

function crosses(o: Vector3, d: Vector3, reach: number, b: Box): boolean {
  let near = 0;
  let far = reach;
  const clip = (at: number, along: number, min: number, max: number) => {
    const a = (min - at) / (along || 1e-10);
    const c = (max - at) / (along || 1e-10);
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  };
  clip(o.x, d.x, b.minX, b.maxX);
  clip(o.y, d.y, b.minY, b.maxY);
  clip(o.z, d.z, b.minZ, b.maxZ);
  return near <= far;
}

function widePieceAt(x: number, y: number, z: number, o: Vector3, d: Vector3, reach: number): Cell | null {
  const part = widePartsAt(x, y, z).find(({ fillsCell, boxes }) => fillsCell || boxes.some((box) => crosses(o, d, reach, box)));
  return part ? voxelCoords(part.anchor) : null;
}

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
    const filled = machine || (blockAt(x, y, z) !== undefined && !isFlowing(x, y, z));
    const hit: Cell | null = t === 0 ? null : filled ? [x, y, z] : widePieceAt(x, y, z, origin, dir, maxDist);
    if (hit) {
      const hitY = origin.y + dir.y * t;
      return {
        hit,
        cell: [x, y, z],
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
