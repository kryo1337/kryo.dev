import type { DecorSpot, PlantKind } from '../../map/layout';
import { hash2, valueNoise } from '../../map/noise';
import { columnIndex } from '../../map/voxels';
import { plantAt } from '../plants';
import { growTree, shadesSun, treeChance, treePriority } from '../trees';
import type { Canvas } from './canvas';
import { PLANT_FREE } from './hand-terrain';
import { inPond, MAX, MIN, PLAZA } from './shape';

const CLEARED_TREES: [number, number][] = [
  [-18, 14],
  [-18, 18],
  [25, -22],
  [14, -18],
];

interface Tree {
  x: number;
  z: number;
}

export function scatterBushesAndRocks({ set, get, has, heightAt, isClearGrass }: Canvas) {
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const h = heightAt(x, z);
      if (h > 0 && h < 8 && !PLANT_FREE.has(columnIndex(x, z)) && get(x, h, z) === 'grass' && !has(x, h + 1, z) && hash2(x * 19, z * 23 + h) < 0.025) {
        set(x, h + 1, z, 'leaves');
      }
      if (!isClearGrass(x, z) || inPond(x, z)) continue;
      if (Math.abs(x) <= PLAZA + 2 && Math.abs(z) <= PLAZA + 2) continue;
      const r = hash2(x * 23 + 5, z * 29 + 3);
      if (r < 0.006) {
        if (PLANT_FREE.has(columnIndex(x, z))) continue;
        set(x, 1, z, 'leaves');
        if (hash2(x, z + 77) < 0.5 && isClearGrass(x + 1, z) && !PLANT_FREE.has(columnIndex(x + 1, z))) set(x + 1, 1, z, 'leaves');
      } else if (r > 0.994 && heightAt(x + 3, z) + heightAt(x - 3, z) + heightAt(x, z + 3) + heightAt(x, z - 3) > 0) {
        set(x, 1, z, 'stone');
        if (hash2(x + 5, z) < 0.5 && isClearGrass(x + 1, z)) set(x + 1, 1, z, 'stone');
        if (hash2(x + 6, z) < 0.3) set(x, 2, z, 'stone');
      }
    }
  }
}

function treeSpots({ get, has, heightAt, isClearGrass }: Canvas): [number, number, number, number][] {
  const groundFor = (x: number, z: number): number | null => {
    const h = heightAt(x, z);
    if (h === 0) return isClearGrass(x, z) && !inPond(x, z) ? 0 : null;
    if (h > 6) return null;
    return get(x, h, z) === 'grass' && !has(x, h + 1, z) ? h : null;
  };

  const spots: [number, number, number, number][] = [];
  for (let px = MIN; px <= MAX; px++) {
    for (let pz = MIN; pz <= MAX; pz++) {
      if (hash2(px + 13, pz + 29) >= treeChance(px, pz, -0.3)) continue;
      if (px < 0 && pz < -14 && -px < (-4 - pz) * 1.2) continue;
      const base = groundFor(px, pz);
      if (base === null || CLEARED_TREES.some(([x, z]) => x === px && z === pz)) continue;
      let clear = true;
      for (let x = px - 1; x <= px + 1 && clear; x++) {
        for (let z = pz - 1; z <= pz + 1 && clear; z++) {
          const g = groundFor(x, z);
          if (g === null || Math.abs(g - base) > 1) clear = false;
          if (Math.abs(x) <= 2 && z >= 13 && z <= 18) clear = false;
          if (Math.abs(x) <= PLAZA + 2 && Math.abs(z) <= PLAZA + 2) clear = false;
        }
      }
      let top = 0;
      growTree(px, pz, base, 0, (x, y, z) => {
        top = Math.max(top, y);
        if (Math.max(Math.abs(x), Math.abs(z)) > MAX || PLANT_FREE.has(columnIndex(x, z))) clear = false;
      });
      if (clear && !shadesSun(px, pz, top, PLAZA)) spots.push([treePriority(px, pz), px, pz, base]);
    }
  }
  return spots.sort((a, b) => b[0] - a[0]);
}

export function plantTrees(canvas: Canvas): Tree[] {
  const { set, has } = canvas;
  const trees: Tree[] = [];
  for (const [, px, pz, base] of treeSpots(canvas)) {
    if (trees.some((t) => Math.max(Math.abs(t.x - px), Math.abs(t.z - pz)) < 5)) continue;
    growTree(px, pz, base, 0, (x, y, z, id) => {
      if (id === 'log' || id === 'logBirch' || !has(x, y, z)) set(x, y, z, id);
    });
    trees.push({ x: px, z: pz });
  }
  return trees;
}

export function fountainFlowers({ get }: Canvas): DecorSpot[] {
  const flowers: DecorSpot[] = [];
  for (let x = -4; x <= 4; x++) {
    for (let z = -4; z <= 4; z++) {
      if (get(x, 1, z) !== 'hedge') continue;
      flowers.push({ x, z, v: Math.floor(hash2(x + 9, z + 4) * 12), y: 1.38 + hash2(x, z) * 0.3 });
    }
  }
  return flowers;
}

export function sowPlants({ shore, get, has, heightAt, isClearGrass }: Canvas, trees: Tree[], flowers: DecorSpot[]): Record<PlantKind, DecorSpot[]> {
  const tufts: DecorSpot[] = [];
  const mushrooms: DecorSpot[] = [];
  const rocks: DecorSpot[] = [];
  const decor = { tufts, mushrooms, rocks, flowers };
  for (let x = MIN; x <= MAX; x++) {
    for (let z = MIN; z <= MAX; z++) {
      const r = hash2(x * 3 + 7, z * 5 + 11);
      const h = heightAt(x, z);
      const meadow = valueNoise(x + 100, z - 100, 9);
      const flowerKind = () => Math.floor(hash2(x + 3, z + 8) * 12);
      const tuftChance = 0.15 + valueNoise(x, z, 6) * 0.3;
      const flowerChance = meadow > 0.62 || shore[columnIndex(x, z)] < 3.5 ? 0.35 : 0.05;
      if (h > 0) {
        if (get(x, h, z) !== 'grass' || has(x, h + 1, z)) continue;
        if (h > 3) {
          const plant = plantAt(x, z, false);
          if (plant) decor[plant[0]].push({ x, z, v: plant[1], y: h + 1 });
        } else if (r < tuftChance) {
          tufts.push({ x, z, v: Math.floor(hash2(x, z) * 3), y: h + 1 });
        } else if (r < tuftChance + flowerChance) {
          flowers.push({ x, z, v: flowerKind(), y: h + 1 });
        }
        continue;
      }
      if (!isClearGrass(x, z) || inPond(x, z)) continue;
      if (r < tuftChance) {
        tufts.push({ x, z, v: Math.floor(hash2(x, z) * 3) });
      } else if (r < tuftChance + flowerChance) {
        flowers.push({ x, z, v: flowerKind() });
      } else if (r > 0.988) {
        rocks.push({ x, z, v: 0 });
      }
    }
  }
  const shroomKeys = new Set<number>();
  for (const t of trees) {
    for (let x = t.x - 2; x <= t.x + 2; x++) {
      for (let z = t.z - 2; z <= t.z + 2; z++) {
        if (!isClearGrass(x, z) || inPond(x, z) || shroomKeys.has(columnIndex(x, z))) continue;
        if (hash2(x * 11 + 3, z * 13 + 17) < 0.18) {
          shroomKeys.add(columnIndex(x, z));
          mushrooms.push({ x, z, v: hash2(x, z + 1) < 0.5 ? 0 : 1 });
        }
      }
    }
  }
  return decor;
}
