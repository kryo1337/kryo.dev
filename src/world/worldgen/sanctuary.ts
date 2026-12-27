import type { BlockId } from '../map/blocks';
import type { Builder, Part, Vec3 } from './parts';
import { ease, groundOf, mix, reshape } from './ribs';
import { paveRoad } from './roads';
import { disc } from './shapes';

const ORIGIN: Vec3 = [-87, 4, 104];
const ground = groundOf(ORIGIN);
const HEART = { z: 1, radius: 11, wall: 17, top: 27 };
const DRUM = { radius: 16, cornice: 30, top: 48, ribs: 16 };
const NAVE = { from: -25, to: -12, half: 10, top: 33 };
const FACE = { pylon: 13, wing: 28, back: -19, crown: 32 };
const LEAF = { from: 6, rim: 13, mouth: 27, to: 44, height: 22, halves: [4.2, 6, 7.6, 9.4] };
const SIDES = [-1, 1] as const;

const isRock = (at: Builder, x: number, y: number, z: number) => at.get(x, y, z)?.startsWith('rock') === true;

function sandLevel(x: number, z: number): number {
  const aside = Math.abs(x);
  const dune = ground(x, z);
  const valley = mix(mix(0, dune, ease(14, 34, aside)), dune, ease(-26, -14, z));
  if (aside < 18) return valley;
  const low = Math.min(valley, mix(0.1, valley, ease(LEAF.mouth + 1, 46, aside)));
  return mix(low, valley, ease(5, 20, Math.abs(z - HEART.z)));
}

function terrain(at: Builder) {
  for (let x = -46; x <= 46; x++) for (let z = -48; z <= 30; z++) reshape(at, x, z, ground(x, z), sandLevel(x, z));
}

function slotSand(at: Builder) {
  for (const side of SIDES) {
    for (let far = LEAF.mouth + 1; far <= 46; far++) {
      for (let z = -20; z <= 22; z++) if (!isRock(at, side * far, 0, z)) reshape(at, side * far, z, 0, sandLevel(side * far, z));
    }
  }
}

function forecourt(at: Builder) {
  for (let z = -47; z < -40; z++) for (let x = -3; x <= 3; x++) paveRoad(at, x, z, Math.abs(x) === 3);
  for (let x = -15; x <= 15; x++) for (let z = -40; z <= -26; z++) paveRoad(at, x, z, z === -40 && Math.abs(x) >= 3);
  for (const side of SIDES) {
    at.fill([side * 5, -3, -47], [side * 11, -1, -41], 'sandstone');
    at.fill([side * 5, 0, -47], [side * 11, 2, -41], null);
    at.fill([side * 6, -1, -46], [side * 10, -1, -42], 'water');
    obelisk(at, side * 15, -44);
  }
}

function obelisk(at: Builder, x: number, z: number) {
  at.fill([x - 2, -4, z - 2], [x + 2, 0, z + 2], 'sandstone');
  at.fill([x - 1, 1, z - 1], [x + 1, 7, z + 1], 'plasterSand');
  at.fill([x, 3, z - 1], [x, 6, z + 1], 'lampGlow');
  at.fill([x, 8, z], [x, 9, z], 'sandstone');
}

interface Bay {
  front: number;
  top: number;
  block: BlockId;
}

function bayAt(aside: number): Bay {
  if (aside <= 6) return { front: -32, top: 41, block: 'plasterSand' };
  if (aside <= FACE.pylon) return { front: -35, top: 46 - Math.round(((aside - 7) / 6) ** 1.6 * 9), block: 'sandstone' };
  const step = Math.floor((aside - FACE.pylon - 1) / 3);
  const inBay = (aside - FACE.pylon - 1) % 3;
  if (inBay === 0) return { front: -30 + step, top: 30 - step * 5, block: 'ribbedStone' };
  return { front: -33 + step, top: 34 - step * 5 - (inBay - 1), block: 'plasterSand' };
}

const lean = (y: number) => Math.floor(Math.max(0, y) / 9);

function facade(at: Builder) {
  for (let aside = 0; aside <= FACE.wing; aside++) {
    const { front, top, block } = bayAt(aside);
    for (let y = -4; y <= top; y++) {
      const plinth = aside > 6 && y < 3;
      const face = front + lean(y) - (plinth ? 1 : 0);
      const back = y > FACE.crown ? -24 : FACE.back;
      const skin: BlockId = plinth ? (y === 2 ? 'glyphStone' : 'masonry') : y === top ? 'sandstone' : block;
      for (const side of SIDES) {
        at.fill([side * aside, y, face + 1], [side * aside, y, back], block === 'ribbedStone' ? 'sandstone' : block);
        at.set(side * aside, y, face, skin);
      }
    }
  }
  for (const side of SIDES) {
    for (let y = 6; y <= 26; y++) {
      const face = -35 + lean(y);
      at.set(side * 10, y, face, null);
      at.set(side * 10, y, face + 1, 'lampGlow');
    }
  }
}

function sunCrest(at: Builder) {
  const y = 36;
  at.fill([-6, 28, -32], [6, 30, -29], 'sandstone');
  at.fill([-6, 29, -32], [6, 29, -32], 'glyphStone');
  for (let dx = -6; dx <= 6; dx++) {
    for (let dy = -5; dy <= 5; dy++) {
      const r = Math.hypot(dx, dy);
      const face = -32 + lean(y + dy);
      const back = -32 + lean(41) + 1;
      if (r > 5.4) continue;
      const deep = r > 4.4 ? -1 : r > 3.2 ? 1 : r > 2.3 ? 2 : 0;
      if (deep > 0) at.fill([dx, y + dy, face], [dx, y + dy, face + deep - 1], null);
      at.fill([dx, y + dy, Math.min(back, face + deep)], [dx, y + dy, back + 1], r > 4.4 || r <= 2.3 ? 'bronze' : r > 3.2 ? 'rockDark' : 'lampGlow');
    }
  }
}

const FRAMES: { z: number; half: number; top: number; block: BlockId }[] = [
  { z: -32, half: 5, top: 26, block: 'sandstone' },
  { z: -30, half: 4, top: 23, block: 'lampGlow' },
  { z: -28, half: 3, top: 20, block: 'rockDark' },
];

const frameHalf = ({ half, top }: (typeof FRAMES)[number], y: number) => Math.min(half - lean(y), Math.floor((top - y) * 0.6));

function portal(at: Builder) {
  at.fill([-5, -1, -32], [5, -1, -26], 'floorSlab');
  FRAMES.forEach((frame, i) => {
    const around = FRAMES[i - 1];
    for (let y = 0; y <= (around?.top ?? frame.top + 1); y++) {
      const half = Math.max(-1, y > frame.top ? -1 : frameHalf(frame, y));
      const outer = around ? frameHalf(around, y) : half + 1;
      if (half >= 0) at.fill([-half, y, frame.z], [half, y, frame.z + 1], null);
      for (const side of SIDES) for (let x = half + 1; x <= outer; x++) at.set(side * x, y, frame.z, frame.block);
    }
  });
  for (const side of SIDES) {
    for (const x of [7, 13]) {
      at.set(side * x, 0, -38, 'glyphStone');
      at.set(side * x, 1, -38, 'brazier');
    }
  }
}

function nave(at: Builder) {
  for (let z = NAVE.from; z <= NAVE.to; z++) {
    const rib = (z - NAVE.from) % 4 === 2;
    for (let x = -NAVE.half; x <= NAVE.half; x++) {
      const top = NAVE.top - Math.round((Math.abs(x) / NAVE.half) ** 2.2 * 8) + (rib ? 1 : 0);
      at.fill([x, -4, z], [x, top, z], rib ? 'sandstone' : 'masonry');
    }
  }
}

function drumRadius(y: number): number {
  if (y <= DRUM.cornice) return y > DRUM.cornice - 2 ? DRUM.radius + 1 : DRUM.radius;
  return DRUM.radius * (1 - ((y - DRUM.cornice) / (DRUM.top - DRUM.cornice)) ** 2.2) ** 0.6;
}

function rotunda(at: Builder) {
  const turn = (2 * Math.PI) / DRUM.ribs;
  for (let y = -4; y < DRUM.top; y++) {
    const radius = drumRadius(y);
    const inside = y > HEART.top + 1 ? 0 : HEART.radius + 1;
    disc(at, [0, y, HEART.z], radius + 1, (r, _, x, z) => {
      if (r < inside) return undefined;
      if (y > DRUM.cornice) {
        const rib = Math.min(Math.abs(x), Math.abs(z)) <= 1;
        return r > radius + (rib ? 1 : 0) ? undefined : rib ? 'sandstone' : 'plasterSand';
      }
      if (r > radius) return undefined;
      if (y > DRUM.cornice - 2) return y === DRUM.cornice ? 'bronze' : 'sandstone';
      const angle = Math.atan2(z, Math.abs(x)) / turn;
      const slit = y >= 18 && y <= 26 && r > radius - 1.5 && Math.abs(r * Math.sin((angle - Math.floor(angle) - 0.5) * turn)) < 0.7;
      return slit ? (r > radius - 0.7 ? null : 'lampGlow') : 'masonry';
    });
  }
  disc(at, [0, DRUM.top, HEART.z], 2.3, () => 'bronze');
  disc(at, [0, DRUM.top + 1, HEART.z], 1.5, () => 'bronze');
  at.fill([0, DRUM.top + 2, HEART.z], [0, DRUM.top + 5, HEART.z], 'bronze');
}

const passageHalf = (y: number) => (y < 8 ? 2 : y < 13 ? 1 : y <= 16 ? 0 : -1);

function passage(at: Builder) {
  for (let z = -26; z <= HEART.z - HEART.radius + 2; z++) {
    for (let y = 0; y <= 16; y++) {
      const half = passageHalf(y);
      for (const side of SIDES) at.set(side * (half + 1), y, z, y < 2 || y > 12 ? 'sandstone' : 'ribbedStone');
      at.fill([-half, y, z], [half, y, z], null);
    }
    at.fill([-2, -1, z], [2, -1, z], 'floorSlab');
  }
  for (const z of [-24, -18, -12]) for (const side of SIDES) at.set(side * 2, 0, z, 'lampGlobe');
}

const chamberRadius = (y: number) => (y <= HEART.wall ? HEART.radius : HEART.radius - 8.6 * ((y - HEART.wall) / (HEART.top - HEART.wall)) ** 1.15);

const FINS = [35, 55, 75, -35, -55, -75].map((degrees) => (degrees * Math.PI) / 180);

const onFin = (r: number, x: number, z: number) => {
  const angle = Math.atan2(z, Math.abs(x));
  return FINS.some((fin) => Math.abs(r * Math.sin(angle - fin)) < (r < 5 ? 0.5 : 0.8));
};

function chamber(at: Builder) {
  for (let y = 0; y <= HEART.top; y++) {
    const radius = chamberRadius(y) + 0.3;
    const wall: BlockId = y === HEART.wall ? 'bronze' : y < HEART.wall ? 'rockDark' : 'rock';
    const depth = 0.3 + Math.min(y, HEART.wall) * 0.13;
    disc(at, [0, y, HEART.z], radius + 2.2, (r, _, x, z) => {
      if (r <= radius) return y > 2 && r > Math.max(1.5, radius - depth) && onFin(r, x, z) ? 'rock' : null;
      const door = Math.abs(x) <= passageHalf(y) && z < 0 && y <= 16;
      return door ? undefined : wall;
    });
  }
}

const leafTop = (step: number) => LEAF.height + step * 3;
const leafHalf = (y: number, step: number) => (y >= leafTop(step) ? -1 : Math.floor(LEAF.halves[step] * (1 - y / leafTop(step))));

function leaf(at: Builder) {
  for (let far = LEAF.from; far <= LEAF.to; far++) {
    const step = far <= LEAF.rim ? 0 : Math.min(3, 1 + Math.floor((far - LEAF.rim - 1) / 5));
    const outside = far > LEAF.mouth;
    const frame = far > LEAF.mouth - 2;
    const top = leafTop(step);
    for (const side of SIDES) {
      const x = side * far;
      for (let y = 0; y < top + 3; y++) {
        const half = leafHalf(y, step);
        const reach = half < 0 ? 3 - y + top : half + (frame ? 4 : 3);
        for (let aside = -reach; aside <= reach; aside++) {
          const z = HEART.z + aside;
          const open = outside || Math.abs(aside) <= half;
          if (open && (!outside || isRock(at, x, y, z))) at.set(x, y, z, null);
          else if (!open && (frame || (at.get(x, y, z) && far > HEART.radius - 1))) at.set(x, y, z, frame || Math.abs(aside) === half + 1 ? 'sandstone' : 'plasterSand');
        }
      }
      if (far > HEART.radius && far < 31) at.fill([x, -1, HEART.z - 5], [x, -1, HEART.z + 5], 'floorSlab');
    }
  }
}

function crumbs(at: Builder) {
  for (let y = 16; y <= 36; y++) {
    for (let far = LEAF.rim + 1; far <= LEAF.to; far++) {
      for (const side of SIDES) {
        for (let z = -20; z <= 20; z++) {
          const x = side * far;
          if (!at.get(x, y, z) || at.get(x, y - 1, z)) continue;
          const held = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => at.get(x + dx, y, z + dz)).length;
          if (held < 2) at.set(x, y, z, null);
        }
      }
    }
  }
}

function niche(at: Builder) {
  const z = HEART.z + HEART.radius;
  for (let y = 0; y <= 13; y++) {
    const half = 3 - Math.floor(y / 4);
    for (let k = 0; k < 3; k++) if (half - k >= 0) at.fill([k - half, y, z], [half - k, y, z + k], null);
  }
  at.fill([-3, 0, z + 1], [3, 0, z + 2], 'rockDark');
  at.set(0, 1, z + 2, 'brazier');
}

function floors(at: Builder) {
  disc(at, [0, -2, HEART.z], HEART.radius + 1, () => 'sandstone');
  disc(at, [0, -1, HEART.z], HEART.radius + 0.3, (r, _, x, z) => (Math.min(Math.abs(x), Math.abs(z)) > 2 && r > 7 && r <= 9 ? 'water' : 'floorDark'));
  disc(at, [0, 0, HEART.z], 6.2, (r) => (r > 5.1 ? 'slabDark' : r > 4.2 ? 'floorDark' : r < 2.3 ? 'floorStar' : 'floorSlab'));
  for (const side of SIDES) {
    for (const z of [-7, 7]) {
      at.set(side * 7, 0, HEART.z + z, 'glyphStone');
      at.set(side * 7, 1, HEART.z + z, 'brazier');
    }
  }
  at.set(0, 1, HEART.z, 'stoneTableN');
  at.machine({ x: 0, y: 1, z: HEART.z, rotationY: Math.PI, projectIndex: 7 });
}

export const sanctuary: Part = {
  name: 'sanctuary',
  origin: ORIGIN,
  min: [-46, -6, -48],
  max: [46, 56, 30],
  build(at) {
    terrain(at);
    forecourt(at);
    nave(at);
    rotunda(at);
    facade(at);
    sunCrest(at);
    portal(at);
    passage(at);
    chamber(at);
    leaf(at);
    crumbs(at);
    slotSand(at);
    niche(at);
    floors(at);
  },
};
