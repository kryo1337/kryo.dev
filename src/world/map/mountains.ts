import { hash2, smooth, valueNoise } from './noise';

export type MountainKind = 'massif' | 'mesa' | 'spires' | 'ridge' | 'domes' | 'arch' | 'temple';

export interface Mountain {
  kind: MountainKind;
  x: number;
  z: number;
  long: number;
  wide: number;
  height: number;
  turn?: number;
}

export interface MountainShape {
  top(x: number, z: number): number;
  hollow(x: number, z: number): number;
}

interface Tower {
  u: number;
  v: number;
  radius: number;
  height: number;
}

type Profile = (u: number, v: number, rough: number, wave: number) => number;

const NOTHING = -1000;

function towersOf(mountain: Mountain, count: number, plan: (along: number, pick: (n: number) => number) => Tower): Tower[] {
  return Array.from({ length: count }, (_, i) => {
    const pick = (n: number) => hash2(i * 3.7 + n * 11.3 + mountain.x * 0.13, mountain.z * 0.17 + n * 5.9);
    return plan(((i + 0.15 + 0.7 * pick(1)) / count) * 2 - 1, pick);
  });
}

function overTowers(towers: Tower[], dome: (away: number) => number, scree: number, reach: number): Profile {
  return (u, v, rough, wave) => {
    let top = NOTHING;
    let gap = Infinity;
    for (const tower of towers) {
      const away = Math.hypot(u - tower.u, v - tower.v) / tower.radius + rough * 0.13 + wave * 0.32;
      gap = Math.min(gap, (away - 1) * tower.radius);
      if (away < 1) top = Math.max(top, tower.height * dome(Math.max(0, away)));
    }
    return Math.max(top, gap < reach ? scree * (1 - Math.max(0, gap) / reach) ** 1.6 * (1 + 0.5 * rough) : NOTHING);
  };
}

function terraced(profile: Profile, band: number, foot: number): Profile {
  return (u, v, rough, wave) => {
    const top = profile(u, v, rough, wave);
    if (top < foot) return top;
    const level = top / band + 0.4 * wave;
    return Math.max(foot, band * (Math.floor(level) + smooth(0.1, 0.95, level - Math.floor(level)) - 0.4 * wave));
  };
}

const PROFILES: Record<MountainKind, (mountain: Mountain) => Profile> = {
  massif(mountain) {
    const { long, wide, height } = mountain;
    const towers = towersOf(mountain, Math.max(4, Math.round((long / wide) * 6)), (along, pick) => {
      const taper = Math.sqrt(Math.max(0.06, 1 - along * along));
      const aside = (pick(2) - 0.5) * 1.2 * taper;
      const middle = 1 - 0.6 * Math.abs(along + 0.2) ** 1.8 - 0.3 * Math.abs(aside);
      return { u: along * long * 0.84, v: aside * wide, radius: wide * (0.36 + 0.3 * pick(3)) * (0.55 + 0.45 * taper), height: height * Math.max(0.18, middle) * (0.72 + 0.32 * pick(4)) };
    });
    return terraced(overTowers(towers, (away) => (1 - away ** 3.6) ** 0.6, height * 0.15, wide * 0.4), Math.max(4, height / 9), height * 0.17);
  },
  mesa({ x, z, long, wide, height }) {
    const buttes = [
      { u: -0.2, v: 0, long: 0.72, wide: 0.86, height: 1, turn: 0.12 },
      { u: 0.3, v: 0.22, long: 0.46, wide: 0.6, height: 0.8, turn: -0.5 },
      { u: 0.82, v: -0.12, long: 0.2, wide: 0.4, height: 0.92, turn: 0.3 },
      { u: -0.86, v: -0.3, long: 0.18, wide: 0.34, height: 0.52, turn: 0.9 },
    ].map((butte) => ({ ...butte, cos: Math.cos(butte.turn), sin: Math.sin(butte.turn) }));
    const cliff = (deep: number) => 0.36 * smooth(0, 0.24, deep) ** 0.7 + 0.42 * smooth(0.26, 0.56, deep) ** 0.8 + 0.22 * smooth(0.52, 1, deep);
    return (u, v, rough, wave) => {
      const gully = Math.abs(valueNoise(u + x, v - z, wide * 0.3) - 0.5) * 2;
      const crown = valueNoise(u - z, v + x, wide * 0.55) - 0.5;
      let best = NOTHING;
      for (const butte of buttes) {
        const [du, dv] = [u - butte.u * long, v - butte.v * wide];
        const round = Math.hypot((du * butte.cos + dv * butte.sin) / (butte.long * long), (dv * butte.cos - du * butte.sin) / (butte.wide * wide));
        const span = Math.min(butte.long * long, butte.wide * wide);
        const deep = 1 - round - wave * 0.4 - (1 - gully) ** 3 * 0.3 - rough * 0.1;
        if (deep > 0) best = Math.max(best, butte.height * height * cliff(deep) * (1 + 0.2 * crown * smooth(0.3, 0.6, deep)));
        const spill = 1 + (deep * span) / (wide * 0.55);
        if (deep <= 0 && spill > 0) best = Math.max(best, height * 0.2 * spill ** 1.7 * (1 + 0.5 * rough));
      }
      return best;
    };
  },
  spires(mountain) {
    const { long, wide, height } = mountain;
    const towers = towersOf(mountain, Math.round(5 + long / wide), (along, pick) => ({
      u: along * long * 0.8,
      v: (pick(2) - 0.5) * wide * 0.9,
      radius: wide * (0.2 + 0.2 * pick(3)),
      height: height * (0.36 + 0.64 * pick(4) ** 0.8) * (1 - 0.35 * along * along),
    }));
    const plinth = overTowers([{ u: 0, v: 0, radius: wide, height: height * 0.24 }], (away) => (1 - away ** 2) ** 0.7, 0, 1);
    const needles = overTowers(towers, (away) => (1 - away ** 1.5) ** 0.42, height * 0.12, wide * 0.4);
    return (u, v, rough, wave) => Math.max(needles(u, v, rough, wave * 0.6), plinth((u * wide) / long, v, rough, wave));
  },
  ridge({ long, wide, height }) {
    return (u, v, rough, wave) => {
      const along = u / long;
      const aside = v / wide + wave * 0.3 + rough * 0.05;
      const ends = 1 - Math.abs(along + 0.5 * wave * Math.abs(along)) ** 2.6;
      if (ends <= 0 || aside < -1 || aside > 1.5) return NOTHING;
      const notch = 0.5 + 0.56 * valueNoise(u + 90, wide * 3, long * 0.17) + 0.22 * valueNoise(u - 400, wide, long * 0.07);
      const cliff = aside < 0.72 ? 0.08 + 0.92 * smooth(-1.15, 0.5, aside) : aside < 0.86 ? 0.5 : 0.24 * (1 - (aside - 0.86) / 0.64) ** 1.4;
      return height * notch * ends ** 0.8 * cliff;
    };
  },
  domes(mountain) {
    const { long, wide, height } = mountain;
    const towers = towersOf(mountain, Math.max(3, Math.round((long / wide) * 2.4)), (along, pick) => ({
      u: along * long * 0.76,
      v: (pick(2) - 0.5) * wide * 0.8,
      radius: wide * (0.5 + 0.34 * pick(3)),
      height: height * (0.5 + 0.5 * pick(4)) * (1 - 0.3 * Math.abs(along)),
    }));
    return overTowers(towers, (away) => (1 - away ** 2.3) ** 0.56, height * 0.07, wide * 0.3);
  },
  temple({ long, wide, height }) {
    const towers = [
      { u: 0.44, v: -0.42, radius: 0.5, height: 0.64 },
      { u: 0.62, v: -0.5, radius: 0.42, height: 0.4 },
      { u: 0.4, v: 0.5, radius: 0.56, height: 0.8 },
      { u: 0.74, v: 0.34, radius: 0.42, height: 0.52 },
      { u: 0.86, v: -0.2, radius: 0.34, height: 0.34 },
      { u: 0.1, v: 0.86, radius: 0.5, height: 0.62 },
    ].map((tower) => ({ u: tower.u * long, v: tower.v * wide, radius: tower.radius * wide, height: tower.height * height }));
    return terraced(overTowers(towers, (away) => (1 - away ** 3.6) ** 0.6, height * 0.08, wide * 0.25), height / 8, height * 0.12);
  },
  arch({ long, wide, height }) {
    return (u, v, rough, wave) => {
      const along = Math.abs(u / long + 0.1 * wave);
      const thick = wide * (0.62 + 0.38 * smooth(0.3, 0.9, along)) * (1 + 0.5 * wave + 0.12 * rough);
      if (along >= 1) return NOTHING;
      const aside = Math.abs(v) / thick;
      const crown = height * (1 - along ** 3.4) ** 0.6 * (0.94 + 0.2 * wave);
      if (aside < 1) return crown * (1 - aside ** 5) ** 0.4;
      return aside < 2 && along > 0.4 ? height * 0.14 * (2 - aside) ** 1.5 * smooth(0.4, 0.6, along) : NOTHING;
    };
  },
};

export function mountainShape(mountain: Mountain, cell = 1): MountainShape {
  const { kind, x: cx, z: cz, long, height, turn = 0 } = mountain;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const profile = PROFILES[kind](mountain);
  const fine = Math.max(3 * cell, mountain.wide * 0.09);
  const broad = Math.max(6 * cell, mountain.wide * 0.4);
  const along = (x: number, z: number) => (x - cx) * cos + (z - cz) * sin;
  return {
    top(at, z) {
      const x = kind === 'temple' ? cx + Math.abs(at - cx) : at;
      const rough = valueNoise(x + cx, z - cz, fine) - 0.5;
      const wave = valueNoise(x - cz, z + cx, broad) - 0.5;
      return profile(along(x, z), (z - cz) * cos - (x - cx) * sin, rough, wave);
    },
    hollow(x, z) {
      if (kind !== 'arch') return 0;
      const across = (along(x, z) / long + 0.08) / 0.5;
      return Math.abs(across) < 1 ? height * 0.7 * Math.sqrt(1 - Math.abs(across) ** 2.4) : 0;
    },
  };
}

export const mountainReach = ({ long, wide }: Mountain) => Math.max(long * 1.12, wide * 1.6) + wide * 0.35;
