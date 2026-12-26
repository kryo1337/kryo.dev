import { MACHINE_FORWARD, type MachineBox, type MachineSpot } from '../../map/layout';
import { voxelIndex } from '../../map/voxels';
import type { Canvas } from './canvas';

const MACHINE_HALF_WIDTH = 0.95;
const MACHINE_BACK = -0.55 + MACHINE_FORWARD;
const MACHINE_FRONT = 0.61 + MACHINE_FORWARD;
const MACHINE_BASE_Y = 1;
const MACHINE_TOP_Y = 3.5;
const MACHINE_CELL_COVER = 0.25;

const MACHINES: MachineSpot[] = [
  { x: 0, z: -11, rotationY: 0, projectIndex: 1 },
  { x: -6, z: -11, rotationY: 0, projectIndex: 3 },
  { x: 6, z: -11, rotationY: 0, projectIndex: 2 },
  { x: -11, z: -3, rotationY: Math.PI / 2, projectIndex: 4 },
  { x: -11, z: 3, rotationY: Math.PI / 2, projectIndex: 5 },
  { x: 11, z: -3, rotationY: -Math.PI / 2, projectIndex: 0 },
  { x: 11, z: 3, rotationY: -Math.PI / 2, projectIndex: 6 },
  { x: 0, z: 11, rotationY: Math.PI, projectIndex: 7 },
];

function machineBox(m: MachineSpot): MachineBox {
  const cx = m.x + 0.5;
  const cz = m.z + 0.5;
  const cos = Math.cos(m.rotationY);
  const sin = Math.sin(m.rotationY);
  const xs: number[] = [];
  const zs: number[] = [];
  for (const lx of [-MACHINE_HALF_WIDTH, MACHINE_HALF_WIDTH]) {
    for (const lz of [MACHINE_BACK, MACHINE_FRONT]) {
      xs.push(cx + lx * cos + lz * sin);
      zs.push(cz - lx * sin + lz * cos);
    }
  }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: MACHINE_BASE_Y,
    maxY: MACHINE_TOP_Y,
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

function coveredCells(min: number, max: number): number[] {
  const out: number[] = [];
  for (let c = Math.floor(min); c < max; c++) {
    if (Math.min(max, c + 1) - Math.max(min, c) >= MACHINE_CELL_COVER) out.push(c);
  }
  return out;
}

export function placeMachines({ set }: Canvas) {
  const machineCells = new Set<number>();
  const machineBoxes: MachineBox[] = [];
  for (const m of MACHINES) {
    const box = machineBox(m);
    machineBoxes.push(box);
    for (const cx of coveredCells(box.minX, box.maxX)) {
      for (const cy of coveredCells(box.minY, box.maxY)) {
        for (const cz of coveredCells(box.minZ, box.maxZ)) {
          machineCells.add(voxelIndex(cx, cy, cz));
        }
      }
    }
    const alongX = m.rotationY === 0 || Math.abs(m.rotationY) === Math.PI;
    for (let i = -1; i <= 1; i++) {
      const bx = alongX ? m.x + i : m.x;
      const bz = alongX ? m.z : m.z + i;
      set(bx, 0, bz, 'darkStone');
      const fx = alongX ? bx : bx + (m.rotationY > 0 ? 1 : -1);
      const fz = alongX ? bz + (m.rotationY === 0 ? 1 : -1) : bz;
      set(fx, 0, fz, i ? 'chiseled' : 'clayTile');
    }
  }
  return { machines: MACHINES, machineCells, machineBoxes };
}
