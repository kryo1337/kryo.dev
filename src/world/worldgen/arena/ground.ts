import { hash2, valueNoise } from '../../map/noise';
import { columnIndex } from '../../map/voxels';
import type { Canvas } from './canvas';
import { TERRAIN_IDS } from './hand-terrain';
import { inLake, inPond, lakeShape, MAX, MIN, PLAZA } from './shape';
import type { Channel } from './stream';

export function fillGround({ shore, set, heightAt }: Canvas, channel: Channel) {
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const h = heightAt(x, z);
      const inPlaza = Math.abs(x) <= PLAZA && Math.abs(z) <= PLAZA;

      if (inPlaza) {
        const onEdge = Math.abs(x) === PLAZA || Math.abs(z) === PLAZA;
        set(x, 0, z, onEdge ? 'brick' : 'stone');
        continue;
      }
      if (h === 0 && inPond(x, z)) {
        set(x, -1, z, 'dirt');
        set(x, 0, z, 'water');
        continue;
      }
      const c = columnIndex(x, z);
      const stream = channel.get(c);
      if (stream) {
        for (let y = Math.min(0, stream.floor); y < stream.floor; y++) set(x, y, z, hash2(x * 13 + y, z * 17) < 0.3 ? 'stone' : 'dirt');
        set(x, stream.floor, z, valueNoise(x, z, 3) < 0.5 ? 'stone' : 'dirt');
        if (stream.level === 0 || inLake(x, z)) for (let y = stream.floor + 1; y <= stream.level; y++) set(x, y, z, 'water');
        continue;
      }
      if (inLake(x, z)) {
        const shape = lakeShape(x, z);
        const depth = shape < 0.4 ? 3 : shape < 0.75 ? 2 : 1;
        for (let y = 1 - depth; y <= 0; y++) set(x, y, z, 'water');
        set(x, -depth, z, valueNoise(x, z, 3) < 0.55 ? 'sand' : 'dirt');
        continue;
      }
      set(x, 0, z, h === 0 && shore[c] < 1.5 && valueNoise(x + 11, z - 7, 3) < 0.45 ? 'sand' : 'grass');

      const snowy = h >= 46;
      for (let y = 1; y <= h; y++) {
        if (y === h) {
          set(x, y, z, snowy ? 'snowCap' : 'grass');
        } else {
          set(x, y, z, hash2(x * 13 + y, z * 17) < 0.12 ? 'stone' : 'dirt');
        }
      }
    }
  }
}

export function buryCoveredGrass({ set, get, heightAt }: Canvas) {
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      for (let y = 0; y <= heightAt(x, z); y++) {
        const above = get(x, y + 1, z);
        if (get(x, y, z) === 'grass' && above !== undefined && TERRAIN_IDS.has(above)) set(x, y, z, 'dirt');
      }
    }
  }
}
