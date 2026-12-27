import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Sphere, Vector3 } from 'three';
import type { MeshBuffers } from './mesher';
import { BYTES, COLOR_AT, LIGHT_AT, SHORTS, SIDE_AT, SURFACE_AT, WATER_NORMAL_AT, WATER_SHORTS, WATER_UV_AT } from './packing';
import { CUTOUT_GROUP } from './surfaces';

export interface Detail {
  near: { start: number; count: number };
  far: { start: number; count: number };
}

export function showDetail(geometry: BufferGeometry, level: keyof Detail) {
  const group = geometry.groups[0];
  if (group.materialIndex === 0) Object.assign(group, (geometry.userData as Detail)[level]);
}

export function sectorGeometry({ shorts, bytes, indices, groups, near, far, center, radius }: MeshBuffers): BufferGeometry {
  const geometry = new BufferGeometry();
  const spatial = new InterleavedBuffer(shorts, bytes ? SHORTS : WATER_SHORTS);
  if (bytes) {
    const surfaces = new InterleavedBuffer(bytes, BYTES);
    geometry.setAttribute('position', new InterleavedBufferAttribute(spatial, 4, 0));
    geometry.setAttribute('blockLight', new InterleavedBufferAttribute(spatial, 1, LIGHT_AT));
    geometry.setAttribute('normal', new InterleavedBufferAttribute(surfaces, 4, 0, true));
    geometry.setAttribute('surface', new InterleavedBufferAttribute(surfaces, 1, SURFACE_AT));
    geometry.setAttribute('uv', new InterleavedBufferAttribute(surfaces, 2, SIDE_AT));
    geometry.setAttribute('color', new InterleavedBufferAttribute(surfaces, 2, COLOR_AT));
  } else {
    geometry.setAttribute('position', new InterleavedBufferAttribute(spatial, 3, 0));
    geometry.setAttribute('normal', new InterleavedBufferAttribute(spatial, 3, WATER_NORMAL_AT, true));
    geometry.setAttribute('uv', new InterleavedBufferAttribute(spatial, 2, WATER_UV_AT));
  }
  geometry.setIndex(new BufferAttribute(indices, 1));
  for (const { start, count, material } of groups) geometry.addGroup(start, count, material);
  geometry.userData = { near, far } satisfies Detail;
  geometry.boundingSphere = new Sphere(new Vector3(...center), radius);
  return geometry;
}

export function cutoutGeometry(blocks: BufferGeometry): BufferGeometry | null {
  const groups = blocks.groups.filter((group) => group.materialIndex! >= CUTOUT_GROUP);
  if (!groups.length) return null;
  const geometry = new BufferGeometry();
  geometry.attributes = blocks.attributes;
  geometry.setIndex(blocks.index);
  for (const { start, count, materialIndex } of groups) geometry.addGroup(start, count, materialIndex! - CUTOUT_GROUP);
  geometry.boundingSphere = blocks.boundingSphere;
  return geometry;
}
