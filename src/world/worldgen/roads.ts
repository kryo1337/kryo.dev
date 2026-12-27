import type { Builder } from './parts';

export function paveRoad(at: Builder, x: number, z: number, kerb: boolean) {
  at.fill([x, -3, z], [x, -2, z], 'sandstone');
  at.set(x, -1, z, kerb ? 'sandstone' : 'floorSlab');
  at.fill([x, 0, z], [x, 3, z], null);
}
