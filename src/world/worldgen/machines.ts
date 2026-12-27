import { MACHINE_FORWARD, type MachineBox, type MachineSpot } from '../map/layout';
import { voxelIndex } from '../map/voxels';

const HALF_WIDTH = 0.95;
const BACK = -0.55 + MACHINE_FORWARD;
const FRONT = 0.61 + MACHINE_FORWARD;
const HEIGHT = 2.5;
const CELL_COVER = 0.25;

export function machineBox(m: MachineSpot): MachineBox {
  const cx = m.x + 0.5;
  const cz = m.z + 0.5;
  const cos = Math.cos(m.rotationY);
  const sin = Math.sin(m.rotationY);
  const xs: number[] = [];
  const zs: number[] = [];
  for (const lx of [-HALF_WIDTH, HALF_WIDTH]) {
    for (const lz of [BACK, FRONT]) {
      xs.push(cx + lx * cos + lz * sin);
      zs.push(cz - lx * sin + lz * cos);
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: m.y,
    maxY: m.y + HEIGHT,
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

function covered(min: number, max: number): number[] {
  const out: number[] = [];
  for (let c = Math.floor(min); c < max; c++) {
    if (Math.min(max, c + 1) - Math.max(min, c) >= CELL_COVER) out.push(c);
  }
  return out;
}

export const machineCells = (box: MachineBox): number[] =>
  covered(box.minX, box.maxX).flatMap((x) =>
    covered(box.minY, box.maxY).flatMap((y) => covered(box.minZ, box.maxZ).map((z) => voxelIndex(x, y, z)))
  );
