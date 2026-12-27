import { MathUtils } from 'three';
import { WORLD } from '../map';
import { EYE_HEIGHT } from '../physics/mc189';
import type { Pose } from '../player/camera';
import { floorAt } from '../player/parkour';
import { PANEL_TITLE } from './hologram';

const DISTANCE = 5;

export function arrivalPose(project: number): Pose | null {
  const table = WORLD.machines.find(({ projectIndex }) => projectIndex === project);
  if (!table) return null;
  const [dx, dz] = [Math.sin(table.rotationY), Math.cos(table.rotationY)];
  const x = table.x + 0.5 + dx * DISTANCE;
  const z = table.z + 0.5 + dz * DISTANCE;
  const y = floorAt(x, table.y, z) ?? table.y;
  return {
    position: [x, y, z],
    yaw: MathUtils.radToDeg(Math.atan2(dx, -dz)),
    pitch: MathUtils.radToDeg(Math.atan2(y + EYE_HEIGHT - table.y - PANEL_TITLE, DISTANCE)),
  };
}
