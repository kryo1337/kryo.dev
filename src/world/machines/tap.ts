import type { Vector3 } from 'three';
import { WORLD } from '../map';
import { raycastVoxel } from '../player/raycast';
import { PANEL, PANEL_HEIGHT, TABLE_TOP } from './hologram';

const MIDDLE = TABLE_TOP + PANEL.lift + PANEL_HEIGHT / 2;

function panelDistance(origin: Vector3, dir: Vector3, x: number, y: number, z: number): number {
  const away = Math.hypot(origin.x - x, origin.z - z) || 1;
  const nx = (origin.x - x) / away;
  const nz = (origin.z - z) / away;
  const distance = away / -(dir.x * nx + dir.z * nz);
  const across = (origin.x + dir.x * distance - x) * nz - (origin.z + dir.z * distance - z) * nx;
  const up = origin.y + dir.y * distance - y;
  return distance > 0 && Math.abs(across) <= PANEL.width / 2 && Math.abs(up) <= PANEL_HEIGHT / 2 ? distance : Infinity;
}

export function tappedTable(origin: Vector3, dir: Vector3, reach: number): number | null {
  const tables = WORLD.machines.map((m) => panelDistance(origin, dir, m.x + 0.5, m.y + MIDDLE, m.z + 0.5));
  const nearest = Math.min(reach, ...tables);
  const index = tables.indexOf(nearest);
  return index >= 0 && raycastVoxel(origin, dir, nearest) === null ? index : null;
}
