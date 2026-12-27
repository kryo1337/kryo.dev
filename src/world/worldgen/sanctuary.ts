import type { BlockId } from '../map/blocks';
import { hash2, valueNoise } from '../map/noise';
import type { Builder, Part, Vec3 } from './parts';
import { ease, groundOf, mix, reshape } from './ribs';
import { disc, sandDrift } from './shapes';

const ORIGIN: Vec3 = [-92, 4, 104];
const ground = groundOf(ORIGIN);
const HEART = { x: 2, z: 1, radius: 11, wall: 17, top: 27 };
const GATE = -31;
const LEAF = { from: HEART.x + 6, rim: HEART.x + 13, mouth: 29, to: 44, height: 22, halves: [3.2, 4.8, 6.6, 8.4] };

const sunward = (x: number) => HEART.z - 0.194 * (x - HEART.x);

const isRock = (at: Builder, x: number, y: number, z: number) => at.get(x, y, z)?.startsWith('rock') === true;

const wayLevel = (z: number) => Math.max(0, Math.round(Math.min(ground(HEART.x, z), (GATE - 7 - z) * 0.1)));

const heap = (x: number, z: number) => {
  const aside = Math.abs(x - HEART.x);
  const slab = Math.hypot(Math.max(0, aside - 16), (z - GATE + 3) * 0.9);
  const pylon = Math.hypot(aside - 13, z + 44);
  return aside < 9 ? 0 : 3.4 * Math.max(0, 1 - slab / 7) ** 1.4 * ease(9, 16, aside) + 1.6 * Math.max(0, 1 - pylon / 5);
};

function terrain(at: Builder) {
  for (let x = -26; x <= 48; x++) {
    for (let z = -48; z <= 30; z++) {
      const dune = ground(x, z);
      const north = z > -20 ? 1 : ease(9, 21, Math.abs(x - HEART.x)) ** 0.8;
      const inside = z > -20 ? dune : mix(wayLevel(z), dune, north);
      const hollow = x < 20 ? 1 : ease(5, 20, Math.abs(z - sunward(x)));
      const low = Math.min(inside, 0.1 + Math.max(0, x - 29) * 0.17);
      const nook = z > -31 && z < -19 && x > 9 ? 9.3 - 0.6 * Math.max(0, x - 15) : -9;
      const height = Math.max(nook, mix(low, inside, hollow) + (z < -20 ? heap(x, z) : 0));
      if (height !== dune) reshape(at, x, z, dune, height);
    }
  }
}

function approach(at: Builder) {
  for (let z = -47; z <= GATE; z++) {
    const y = wayLevel(z);
    const stair = wayLevel(z - 1) > y;
    for (let dx = -3; dx <= 3; dx++) {
      if (valueNoise(dx + 30, z + 60, 5) + Math.abs(dx) * 0.13 > 0.88) continue;
      at.set(HEART.x + dx, y - 1, z, 'floorSlab');
      at.set(HEART.x + dx, y, z, stair ? 'stairSandN' : null);
    }
  }
  for (const side of [-1, 1]) {
    const x = HEART.x + side * 11;
    const foot = wayLevel(-44);
    at.fill([x - 2, foot - 3, -46], [x + 2, foot + 1, -42], 'sandstone');
    at.fill([x - 1, foot + 2, -45], [x + 1, foot + 15, -43], 'plasterSand');
    at.fill([x, foot + 8, -45], [x, foot + 13, -45], null);
    at.fill([x, foot + 8, -44], [x, foot + 13, -44], 'lampGlow');
    at.fill([x - 2, foot + 16, -46], [x + 2, foot + 16, -42], 'sandstone');
    at.set(x, foot + 17, -44, 'brazier');
  }
}

function neckMass(at: Builder) {
  for (let z = GATE + 5; z <= -12; z++) {
    for (let y = -4; y <= 30 - Math.max(0, z + 20); y++) {
      const half = 9 - Math.floor(y * 0.16) - (hash2(Math.floor(y / 4), z) > 0.6 ? 1 : 0);
      for (let dx = -half; dx <= half; dx++) {
        const front = z < GATE + 7 && Math.abs(dx) < 5;
        if (front || !isRock(at, HEART.x + dx, y, z)) at.set(HEART.x + dx, y, z, front ? 'sandstone' : 'rock');
      }
    }
  }
}

function slabs(at: Builder) {
  const layers: { z: number; gap: number; wide: number; tall: [number, number]; block: BlockId }[] = [
    { z: GATE + 2, gap: 4.5, wide: 8, tall: [36, 32], block: 'sandstone' },
    { z: GATE - 1, gap: 7, wide: 8, tall: [33, 28], block: 'plasterSand' },
    { z: GATE - 4, gap: 9.5, wide: 8, tall: [29, 24], block: 'sandstone' },
  ];
  for (const { z, gap, wide, tall, block } of layers) {
    for (const side of [-1, 1]) {
      const height = tall[side < 0 ? 0 : 1];
      const inner = (y: number) => Math.max(1, Math.round(gap - y * 0.5));
      for (let y = -4; y <= height; y++) {
        const a = inner(y);
        for (let r = a; r <= gap + wide; r++) {
          const over = y - height + (r - 1) * 2;
          if (over > 1) break;
          const from: Vec3 = [HEART.x + side * r, y, z + Math.floor(y * 0.06)];
          at.fill(from, [HEART.x + side * r, y, z + 3], over <= 0 ? block : r > 1 ? `steep${side > 0 ? 'W' : 'E'}` : null);
        }
        if (inner(y + 1) < a && y > 0) {
          const lean = `steepTop${side > 0 ? 'E' : 'W'}` as const;
          for (let d = Math.floor(y * 0.06); d < 3; d++) at.set(HEART.x + side * (a - 1), y - 1, z + d, lean);
        }
      }
    }
  }
}

function threshold(at: Builder) {
  for (let x = HEART.x - 9; x <= HEART.x + 9; x++) {
    for (let z = GATE - 5; z <= GATE + 4; z++) {
      at.set(x, -1, z, 'floorSlab');
      for (let y = 0; y < 20; y++) if (isRock(at, x, y, z)) at.set(x, y, z, null);
    }
  }
  for (const side of [-1, 1]) {
    for (const [dx, z] of [[8, GATE - 2], [5, GATE + 1]]) {
      at.set(HEART.x + side * dx, 0, z, 'glyphStone');
      at.set(HEART.x + side * dx, 1, z, 'brazier');
    }
  }
}

const passageHalf = (y: number) => (y < 5 ? 2 : y < 11 ? 1 : 0);

function passage(at: Builder) {
  for (let z = GATE + 1; z <= HEART.z - HEART.radius + 2; z++) {
    const roof = z < -21 ? 38 : 16;
    for (let y = 0; y <= roof; y++) {
      const half = passageHalf(y);
      if (z > GATE + 4) {
        for (const side of [-1, 1]) if (y <= 28) at.set(HEART.x + side * (half + 1), y, z, y < 2 || y > 11 ? 'sandstone' : 'ribbedStone');
      }
      at.fill([HEART.x - half, y, z], [HEART.x + half, y, z], null);
    }
    at.fill([HEART.x - 2, -1, z], [HEART.x + 2, -1, z], 'floorSlab');
  }
  for (const z of [-25, -18, -12]) for (const side of [-1, 1]) at.set(HEART.x + side * 2, 0, z, 'lampGlobe');
}

const chamberRadius = (y: number) => (y <= HEART.wall ? HEART.radius : HEART.radius - 8.6 * ((y - HEART.wall) / (HEART.top - HEART.wall)) ** 1.15);

const FINS = [35, 55, 75, 105, 125, 145, 215, 235, 255, 285, 305, 325].map((degrees) => (degrees * Math.PI) / 180);

const onFin = (r: number, angle: number) =>
  FINS.some((fin) => Math.cos(angle - fin) > 0 && Math.abs(r * Math.sin(angle - fin)) < (r < 5 ? 0.5 : 0.8));

function chamber(at: Builder) {
  for (let y = 0; y <= HEART.top; y++) {
    const radius = chamberRadius(y) + 0.3;
    const wall: BlockId = y === HEART.wall ? 'bronze' : y < HEART.wall ? 'rockDark' : 'rock';
    const depth = 0.3 + Math.min(y, HEART.wall) * 0.13;
    disc(at, [HEART.x, y, HEART.z], radius + 2.2, (r, angle) => {
      if (r <= radius) return y > 2 && r > Math.max(1.5, radius - depth) && onFin(r, angle) ? 'rock' : null;
      const door = Math.abs(Math.cos(angle) * r) <= passageHalf(y) && Math.sin(angle) < 0 && y <= 16;
      return door ? undefined : wall;
    });
  }
}

const leafCentre = (step: number) => Math.round(sunward(LEAF.rim + step * 5));

const leafTop = (step: number) => LEAF.height + step * 3;

function leafSpan(y: number, step: number): [low: number, high: number] | null {
  if (y >= leafTop(step)) return null;
  const half = Math.floor(LEAF.halves[step] * (1 - y / leafTop(step)));
  return [leafCentre(step) - half, leafCentre(step) + half];
}

function leaf(at: Builder) {
  for (let x = LEAF.from; x <= LEAF.to; x++) {
    const step = x <= LEAF.rim ? 0 : Math.min(3, 1 + Math.floor((x - LEAF.rim - 1) / 5));
    const outside = x > LEAF.mouth;
    const frame = x > LEAF.mouth - 2;
    const top = leafTop(step);
    const centre = leafCentre(step);
    for (let y = 0; y < top + 3; y++) {
      const span = leafSpan(y, step);
      const [low, high] = span ?? [centre - 3 + y - top, centre + 3 - y + top];
      const reach = !span ? 0 : frame ? 4 : 3;
      for (let z = low - reach; z <= high + reach; z++) {
        const open = outside || (span && z >= low && z <= high);
        if (open && (!outside || isRock(at, x, y, z))) at.set(x, y, z, null);
        else if (!open && (frame || isRock(at, x, y, z))) at.set(x, y, z, frame ? 'sandstone' : step ? 'plasterSand' : 'rock');
      }
    }
    if (x > HEART.x + HEART.radius && x < 33) at.fill([x, -1, centre - 4], [x, -1, centre + 5], 'floorSlab');
  }
}

function crumbs(at: Builder) {
  for (let y = 16; y <= 36; y++) {
    for (let x = LEAF.rim + 1; x <= LEAF.to; x++) {
      for (let z = -20; z <= 20; z++) {
        if (!at.get(x, y, z) || at.get(x, y - 1, z)) continue;
        const held = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => at.get(x + dx, y, z + dz)).length;
        if (held < 2) at.set(x, y, z, null);
      }
    }
  }
}

const ringDepth = (r: number) => (r > 5.6 ? 0 : r > 4.6 ? 2 : r > 3.5 ? 1 : r > 2.3 ? 3 : 2);

function sunTarget(at: Builder) {
  const front = HEART.x - 8;
  const middle = Math.round(sunward(front));
  for (let y = 0; y <= 15; y++) {
    const half = Math.round(6.6 - y * 0.12);
    for (let dz = -half; dz <= half; dz++) {
      const r = Math.hypot(dz, y - 7);
      const depth = ringDepth(r) + (dz === 0 && r < 5.6 ? 1 : 0);
      const face: BlockId = r > 5.6 ? 'rock' : r <= 2.3 ? 'bronze' : depth % 2 ? 'sandstone' : 'rockDark';
      at.fill([front - 6, y, middle + dz], [front - depth, y, middle + dz], face);
      if (depth) at.fill([front - depth + 1, y, middle + dz], [front, y, middle + dz], null);
    }
  }
}

function niche(at: Builder) {
  const z = HEART.z + HEART.radius;
  for (let y = 0; y <= 13; y++) {
    const half = 3 - Math.floor(y / 4);
    for (let k = 0; k < 3; k++) if (half - k >= 0) at.fill([HEART.x - half + k, y, z], [HEART.x + half - k, y, z + k], null);
  }
  at.fill([HEART.x - 3, 0, z + 1], [HEART.x + 3, 0, z + 2], 'rockDark');
  at.set(HEART.x, 1, z + 2, 'brazier');
}

function floors(at: Builder) {
  const centre = (y: number): Vec3 => [HEART.x, y, HEART.z];
  disc(at, centre(-2), HEART.radius + 1, () => 'sandstone');
  disc(at, centre(-1), HEART.radius + 0.3, (r, angle) => {
    const crossing = Math.min(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))) * r <= 2.2;
    return crossing ? 'floorDark' : r > 7 && r <= 9 ? 'water' : 'floorDark';
  });
  disc(at, centre(0), 6.2, (r) => (r > 5.1 ? 'slabDark' : r > 4.2 ? 'floorDark' : r < 2.3 ? 'floorStar' : 'floorSlab'));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    at.set(HEART.x + sx * 7, 0, HEART.z + sz * 7, 'glyphStone');
    at.set(HEART.x + sx * 7, 1, HEART.z + sz * 7, 'brazier');
  }
  at.set(HEART.x, 1, HEART.z, 'stoneTableN');
  at.machine({ x: HEART.x, y: 1, z: HEART.z, rotationY: Math.PI, projectIndex: 7 });
}

function drifts(at: Builder) {
  for (let z = GATE - 5; z <= -12; z++) {
    for (let dx = -9; dx <= 9; dx++) {
      const x = HEART.x + dx;
      const corner = z < GATE + 5 ? (Math.abs(dx) - 3.5) / 5 : (Math.abs(dx) - 1.4) * Math.max(0, -13 - z) * 0.09;
      sandDrift(at, x, 0, z, Math.min(7, 9 * corner * valueNoise(x + 80, z + 9, 4)));
    }
  }
}

export const sanctuary: Part = {
  name: 'sanctuary',
  origin: ORIGIN,
  min: [-26, -6, -48],
  max: [48, 38, 30],
  build(at) {
    terrain(at);
    neckMass(at);
    slabs(at);
    threshold(at);
    passage(at);
    chamber(at);
    leaf(at);
    crumbs(at);
    sunTarget(at);
    niche(at);
    floors(at);
    approach(at);
    drifts(at);
  },
};
