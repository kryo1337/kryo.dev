import type { BlockId } from '../map/blocks';
import { PALACE_ORIGIN } from '../map/layout';
import { hash2, valueNoise } from '../map/noise';
import { buttress, DISH, niche, NECK, planter, PODIUM, SIDES, TERRACE } from './palace';
import type { Builder, Part } from './parts';
import { palm, stairs } from './shapes';

export const PORTAL = { half: 14.5, y: 29 };

const LANDING = TERRACE + 2;
const EYE = 4.8;
const PLASTER: BlockId = 'plasterSand';

const isCove = (r: number) => r > 7.9 && r <= 9;

function ringAt(y: number, z: number): [number, BlockId] | null {
  const away = Math.abs(z);
  const r = Math.hypot(z, y - PORTAL.y);
  const above = y > PORTAL.y;
  if (above && away === 3 && r > EYE - 1) return [-18, PLASTER];
  if (above && away === 4 && r > EYE - 1) return [-17, 'sandstone'];
  if (r > PORTAL.half) return null;
  const end = above ? away - 4 : 9;
  if (r > 13.4) return [-18, PLASTER];
  if (r > 12.4) return [-17, 'sandstone'];
  if (r > 11.4) return above && away === 5 ? [-16, PLASTER] : [-15, 'lampGlow'];
  if (r > 7.9) return Math.min(r - 7.9, 11.4 - r, end) < 1.1 ? [-16, PLASTER] : [-14, 'ribbedStone'];
  if (r > 6.9) return [-15, 'sandstone'];
  if (r > 5.8) return [-12, 'ribbedStone'];
  if (r > EYE) return [-14, PLASTER];
  return null;
}

function gate(at: Builder) {
  for (let z = -NECK.half; z <= NECK.half; z++) {
    for (let y = PODIUM; y < NECK.top; y++) {
      const away = Math.abs(z);
      if (away <= 6 && y <= TERRACE) continue;
      const eye = Math.hypot(z, y - PORTAL.y) <= EYE;
      if (eye || (away <= 2 && y > PORTAL.y)) {
        const open = y >= LANDING && y < LANDING + 8;
        at.fill([-18, y, z], [open ? -11 : y < LANDING ? -14 : -10, y, z], null);
        if (open) at.set(-12, y, z, 'latticeGridZ');
        else at.set(y < LANDING ? -14 : -9, y, z, y < LANDING ? 'sandstone' : 'bronze');
        continue;
      }
      const ring = ringAt(y, z);
      if (!ring) continue;
      const [front, block] = ring;
      if (front > -16) at.fill([-16, y, z], [front - 1, y, z], null);
      at.fill([front, y, z], [Math.max(front, -16), y, z], block);
      if (block === PLASTER && front > -17 && isCove(Math.hypot(z, y - PORTAL.y))) at.set(front + 1, y, z, 'lampGlow');
    }
  }
  for (const y of [36, 42, 48]) {
    for (const z of [-3, 3]) at.set(-10, y, z, 'lampGlow');
  }
  for (let d = 0; d < 4; d++) {
    const top = TERRACE - Math.max(0, d - 1);
    for (let y = PODIUM; y <= top; y++) {
      const k = y - PODIUM;
      const outer = (d < 2 ? 8 : 7) - Math.floor(k / 9);
      const inner = y < top - 1 - (d < 1 ? 1 : 0) ? 3 + d - Math.floor(k / 9) : -1;
      for (let z = -outer; z <= outer; z++) {
        const away = Math.abs(z);
        const trim: BlockId = d === 0 ? 'bronze' : d === 2 ? 'ribbedStone' : PLASTER;
        at.set(-17 - d, y, z, away <= inner ? null : away === inner + 1 || inner < 0 ? trim : 'sandstone');
      }
    }
  }
}

function beacons(at: Builder) {
  for (const side of SIDES) {
    at.fill([-19, PODIUM, side * 6], [-19, PODIUM + 1, side * 6], 'lampGlow');
    at.fill([-17, PODIUM, side * 11], [-17, PODIUM, side * 14], 'lampGlow');
    at.fill([-18, PODIUM, side * 10], [-18, PODIUM, side * 15], 'sandstone');
    at.fill([-17, PODIUM, side * 10], [-17, PODIUM, side * 10], 'sandstone');
    at.fill([-17, PODIUM, side * 15], [-17, PODIUM, side * 15], 'sandstone');
    const z = side * 13;
    at.fill([-26, PODIUM, z - 1], [-24, PODIUM + 1, z + 1], 'sandstone');
    at.fill([-25, PODIUM + 2, z], [-25, PODIUM + 3, z], 'glyphStone');
    at.set(-25, PODIUM + 4, z, 'brazier');
    for (const x of [-46, -36]) at.set(x, PODIUM, side * 16, 'urn');
  }
}

function climbs(at: Builder) {
  at.fill([-57, -1, -18], [-57, -1, 18], 'floorSlab');
  at.fill([-57, 0, -18], [-57, 0, 18], 'slabSand');
  stairs(at, [-56, 0, -18], 'E', 37, PODIUM, 'sandstone');
  at.fill([-48, -2, -18], [-37, PODIUM - 1, 18], 'sandstone');
  at.fill([-48, PODIUM - 1, -18], [-37, PODIUM - 1, 18], 'floorSlab');
  for (const side of SIDES) {
    at.fill([-48, PODIUM - 1, side * 5], [-21, PODIUM - 1, side * 5], 'floorDark');
    cheek(at, side);
    wayUp(at, side);
    const wall = (from: number, to: number) => [side * from, side * to] as const;
    const [z0, z1] = wall(19, 25);
    at.fill([-59, -2, z0], [-37, 3, z1], 'masonry');
    at.fill([-57, 4, z0], [-37, 5, z1], 'glyphStone');
    at.fill([-55, 6, z0], [-37, PODIUM, z1], 'sandstone');
    planter(at, [-52, z0], [-38, z1], PODIUM + 1);
    palm(at, -45, PODIUM + 2, side * 22, 7);
    at.fill([-55, PODIUM + 1, side * 21], [-54, PODIUM + 2, side * 23], 'glyphStone');
    at.set(-55, PODIUM + 3, side * 22, 'brazier');
    terraceStair(at, side);
  }
}

function cheek(at: Builder, side: -1 | 1) {
  const [z0, z1] = [side * 5, side * 6];
  at.fill([-58, 0, z0], [-57, 1, z1], 'glyphStone');
  for (let i = 0; i < PODIUM; i++) at.fill([-56 + i, i, z0], [-56 + i, i + 1, z1], 'sandstone');
  at.fill([-48, PODIUM, z0], [-47, PODIUM, z1], 'glyphStone');
}

function wayUp(at: Builder, side: -1 | 1) {
  const turn = 28 + TERRACE - PODIUM + 2;
  at.fill([-30, PODIUM - 1, side * 6], [-30, PODIUM - 1, side * turn], 'floorDark');
  at.fill([-30, PODIUM - 1, side * turn], [-22, PODIUM - 1, side * turn], 'floorDark');
  for (let z = 10; z < turn; z += 12) at.set(-30, PODIUM - 1, side * z, 'lampGlow');
  for (const x of [-30, -22]) at.set(x, PODIUM - 1, side * turn, 'lampGlow');
}

function wayIn(at: Builder, side: -1 | 1) {
  const y = TERRACE - 1;
  at.fill([-22, y, side * 22], [-10, y, side * 22], 'floorDark');
  at.fill([-9, y, side * 8], [-8, y, side * 22], 'floorDark');
  at.set(-22, y, side * 22, 'lampGlow');
  for (const z of [22, 9]) at.fill([-9, y, side * z], [-8, y, side * z], 'lampGlow');
}

function terraceStair(at: Builder, side: -1 | 1) {
  const rise = TERRACE - PODIUM;
  const foot = 25 + rise;
  at.fill([-19, PODIUM, side * 17], [-14, TERRACE - 1, side * 41], 'masonry');
  at.fill([-25, PODIUM, side * 18], [-19, TERRACE - 1, side * 25], 'masonry');
  at.fill([-26, TERRACE - 3, side * 18], [-26, TERRACE - 1, side * 25], 'sandstone');
  stairs(at, [-24, PODIUM, side * foot], side > 0 ? 'N' : 'S', 5, rise, 'sandstone');
  for (let i = 0; i <= rise; i++) {
    const z = side * (foot - i);
    if (i < rise) at.fill([-26, PODIUM, z], [-25, PODIUM + i, z], 'masonry');
    if (i < rise) at.fill([-26, PODIUM + i, z], [-25, PODIUM + i + 1, z], 'sandstone');
    if (i < rise) for (const x of [-26, -25]) at.set(x, PODIUM + i + 2, z, side > 0 ? 'slopeN' : 'slopeS');
  }
  at.fill([-27, PODIUM, side * (foot + 1)], [-25, PODIUM + 1, side * (foot + 3)], 'sandstone');
  at.fill([-26, PODIUM + 2, side * (foot + 2)], [-26, PODIUM + 3, side * (foot + 2)], 'glyphStone');
  at.set(-26, PODIUM + 4, side * (foot + 2), 'brazier');
  at.fill([-25, TERRACE - 1, side * 19], [-14, TERRACE - 1, side * 25], 'floorSlab');
  for (const i of [2, 7, 12]) {
    at.fill([-19, PODIUM + i + 1, side * (foot - i)], [-19, PODIUM + i + 2, side * (foot - i)], 'lampGlow');
  }
  for (const z of [20, 23]) {
    at.fill([-25, PODIUM + 2, side * z], [-24, PODIUM + 9, side * z], null);
    at.fill([-23, PODIUM + 2, side * z], [-23, PODIUM + 9, side * z], 'lampGlow');
  }
}

function terrace(at: Builder) {
  for (const side of SIDES) {
    const rail = ([x0, z0]: [number, number], [x1, z1]: [number, number]) =>
      at.fill([x0, TERRACE, side * z0], [x1, TERRACE, side * z1], 'sandstone');
    at.fill([-18, TERRACE - 1, side * 17], [9, TERRACE - 1, side * 41], 'floorSlab');
    at.fill([-13, TERRACE - 1, side * 41], [9, TERRACE - 1, side * 61], 'floorSlab');
    rail([-26, 18], [-26, 25]);
    for (const z of [18, 25]) at.set(-26, TERRACE + 1, side * z, 'urn');
    rail([-26, 18], [-17, 18]);
    rail([-19, 26], [-19, 41]);
    rail([-19, 41], [-14, 41]);
    rail([-14, 41], [-14, 62]);
    rail([-14, 62], [9, 62]);
    planter(at, [-17, side * 28], [-13, side * 39], TERRACE);
    planter(at, [-12, side * 44], [-6, side * 58], TERRACE);
    planter(at, [4, side * 22], [9, side * 58], TERRACE);
    for (const [x, z, height] of [[-9, 53, 8], [6, 27, 6]]) palm(at, x, TERRACE + 1, side * z, height);
    for (let z = 42; z <= 61; z++) {
      const strand = hash2(z, side);
      const fall = Math.round(valueNoise(z, side * 40, 5) * 11 * (0.3 + strand) - 2);
      for (let y = 0; y < fall; y++) at.set(-15, TERRACE - y, side * z, strand > 0.6 ? 'leavesDry' : 'leaves');
    }
    for (const z of [45, 54]) buttress(at, 'W', -16, [side * z - (side < 0 ? 3 : 0), PODIUM], 4, 6, PLASTER);
    niche(at, 'W', -16, [side * 51, PODIUM], 2, 7, 'verdigris');
    at.fill([-11, TERRACE, side * 16], [-6, TERRACE + 8, side * 18], PLASTER);
    at.fill([-11, TERRACE + 7, side * 16], [-6, TERRACE + 7, side * 18], 'glyphStone');
    at.fill([-10, TERRACE, side * 6], [-7, TERRACE + 6, side * 18], null);
    at.fill([-10, TERRACE + 5, side * 17], [-7, TERRACE + 6, side * 18], PLASTER);
    at.fill([-9, TERRACE + 6, side * 18], [-8, TERRACE + 6, side * 18], 'lampGlow');
    for (const x of [-13, -4]) at.set(x, TERRACE, side * 18, 'brazier');
    wayIn(at, side);
    for (const [x, z] of [[-13, 28], [-12, 44], [4, 34], [4, 46], [-6, 58]]) at.set(x, TERRACE + 1, side * z, 'lampGlobe');
  }
}

function skyStair(at: Builder) {
  const rise = DISH.floor - LANDING;
  const start = 34 - rise;
  at.fill([-11, LANDING, -5], [start - 1, LANDING + 7, 5], null);
  at.fill([-11, LANDING - 1, -5], [start - 1, LANDING - 1, 5], 'floorSlab');
  at.fill([-10, LANDING + 8, -2], [-8, LANDING + 8, 2], 'lampGlow');
  for (const side of SIDES) {
    for (const k of [0, 1]) {
      at.fill([-10, TERRACE, side * (7 - k)], [-7, TERRACE + k, side * (7 - k)], 'sandstone');
      at.fill([-10, TERRACE + k, side * (7 - k)], [-7, TERRACE + k, side * (7 - k)], side > 0 ? 'stairSandN' : 'stairSandS');
      at.fill([-10, TERRACE + k + 1, side * (7 - k)], [-7, TERRACE + 7, side * (7 - k)], null);
    }
    at.set(-11, LANDING, side * 5, 'lampGlobe');
  }
  for (let i = 0; i < rise; i++) {
    const x = start + i;
    const y = LANDING + i;
    const open = x >= 24;
    const frame = i % 10 < 3;
    at.fill([x, y, -3], [x, open ? DISH.rim - 1 : y + 6, 3], null);
    if (open) continue;
    if (y + 10 < DISH.floor - 1) at.set(x, y + 10, 0, 'lampGlow');
    at.fill([x, y + 7, -2], [x, y + 7, 2], null);
    at.fill([x, y + 8, -1], [x, y + 9, 1], null);
    if (frame) {
      at.fill([x, y + 6, -3], [x, y + 7, 3], PLASTER);
      for (const side of SIDES) at.set(x, y + 5, side * 3, PLASTER);
    } else {
      for (const side of SIDES) {
        at.fill([x, y, side * 4], [x, y + 5, side * 4], null);
        at.set(x, y, side * 4, 'sandstone');
        if (i % 10 === 6) at.set(x, y + 1, side * 4, 'lampGlobe');
      }
    }
  }
  stairs(at, [start, LANDING, -3], 'E', 7, rise, 'sandstone', 2);
}

export const facade: Part = {
  name: 'facade',
  origin: PALACE_ORIGIN,
  min: [-64, -4, -64],
  max: [40, DISH.rim, 64],
  build(at) {
    climbs(at);
    terrace(at);
    gate(at);
    skyStair(at);
    beacons(at);
  },
};
