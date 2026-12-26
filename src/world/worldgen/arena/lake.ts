import { columnIndex } from '../../map/voxels';
import type { Canvas } from './canvas';
import { inLake, KNOLL, LAKE, MIN } from './shape';

export function lowerLakeShore({ heights, shore }: Canvas) {
  const lakeCells: [number, number][] = [];
  for (let x = LAKE.x - LAKE.rx - 2; x <= LAKE.x + LAKE.rx + 2; x++) {
    for (let z = LAKE.z - LAKE.rz - 2; z <= LAKE.z + LAKE.rz + 2; z++) {
      if (inLake(x, z)) lakeCells.push([x, z]);
    }
  }
  for (let x = Math.max(MIN + 2, LAKE.x - LAKE.rx - 14); x <= LAKE.x + LAKE.rx + 14; x++) {
    for (let z = Math.max(MIN + 2, LAKE.z - LAKE.rz - 14); z <= LAKE.z + LAKE.rz + 14; z++) {
      if (Math.hypot(x - KNOLL.x, z - KNOLL.z) <= KNOLL.r) continue;
      let d2 = Infinity;
      for (const [lx, lz] of lakeCells) d2 = Math.min(d2, (x - lx) ** 2 + (z - lz) ** 2);
      const d = Math.sqrt(d2);
      const c = columnIndex(x, z);
      shore[c] = d;
      heights[c] = Math.min(heights[c], Math.max(0, Math.floor((d - 2) * 1.2)));
    }
  }
}
