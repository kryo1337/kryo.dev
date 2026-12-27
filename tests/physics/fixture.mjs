const W = new URL('../../src/world', import.meta.url).pathname;
const map = await import(W + '/map/index.ts');
const { buildParts } = await import(W + '/worldgen/parts.ts');
const { BLOCK_IDS, CODES, MODEL_IDS, LIQUID_KIND, SIZE_X, SIZE_Y, SIZE_Z, X0, Y0, Z0, hash2, valueNoise } = map;

const GROUND = 0, SEA_BED = -6, SHORE = 162, BEACH = 6, CLEARING = 32, SAMPLE_EDGE = 156, SAMPLE_GAP = 3;
const SAMPLES = BLOCK_IDS.filter((id) => !LIQUID_KIND[CODES[id]] && !MODEL_IDS.includes(id));

export const START = [0.5, 1, -4.6];

function ground({ codes }) {
  const put = (base, from, to, id) => codes.fill(CODES[id], base + from - Y0, base + to - Y0 + 1);
  for (let cx = 0; cx < SIZE_X; cx++) {
    for (let cz = 0; cz < SIZE_Z; cz++) {
      const x = cx + X0, z = cz + Z0;
      const base = (cx * SIZE_Z + cz) * SIZE_Y;
      const inland = SHORE + 14 * valueNoise(x, z, 9) - Math.max(Math.abs(x), Math.abs(z));
      if (inland < 0) {
        put(base, Y0, SEA_BED, 'sand');
        put(base, SEA_BED + 1, GROUND, 'water');
      } else {
        put(base, Y0, GROUND - 1, 'stone');
        put(base, GROUND, GROUND, inland < BEACH ? 'sand' : 'grass');
      }
    }
  }
}

const samples = {
  name: 'samples',
  origin: [0, 1, 0],
  min: [-SAMPLE_EDGE, 0, -SAMPLE_EDGE],
  max: [SAMPLE_EDGE, 11, SAMPLE_EDGE],
  build(at) {
    let next = 0;
    for (let x = -SAMPLE_EDGE; x <= SAMPLE_EDGE; x += SAMPLE_GAP) {
      for (let z = -SAMPLE_EDGE; z <= SAMPLE_EDGE; z += SAMPLE_GAP) {
        if (Math.max(Math.abs(x), Math.abs(z)) <= CLEARING) continue;
        const height = 2 + Math.floor(hash2(x, z) * 10);
        for (let y = 0; y < height; y++) at.set(x, y, z, SAMPLES[next++ % SAMPLES.length]);
      }
    }
  },
};

const yard = {
  name: 'yard',
  origin: [2, 0, -1],
  min: [-16, 0, -13],
  max: [12, 12, 15],
  build(at) {
    at.fill([-16, 0, -13], [12, 0, 15], 'smoothStone');
  },
};

const steps = {
  name: 'steps',
  origin: [20, 1, 0],
  min: [0, 0, -6],
  max: [0, 0, 6],
  build(at) {
    at.set(0, 0, 0, 'brick');
    at.set(0, 0, 6, 'slabBrick');
    at.set(0, 0, -6, 'fenceBrick');
  },
};

const machines = {
  name: 'machines',
  origin: [20, 1, -20],
  min: [-2, 0, -2],
  max: [10, 3, 2],
  build(at) {
    at.machine({ x: 0, y: 0, z: 0, rotationY: 0, projectIndex: 0 });
    at.machine({ x: 8, y: 0, z: 0, rotationY: Math.PI / 2, projectIndex: 1 });
  },
};

const lake = {
  name: 'lake',
  origin: [0, 0, -22],
  min: [-4, -3, -4],
  max: [4, 0, 4],
  build(at) {
    at.fill([-4, -3, -4], [4, 0, 4], 'sand');
    at.fill([-3, -2, -3], [3, 0, 3], 'water');
  },
};

const river = {
  name: 'river',
  origin: [-28, 1, 24],
  min: [-3, 0, -10],
  max: [3, 2, 10],
  build(at) {
    at.fill([-3, 0, -10], [3, 2, 10], 'cobble');
    at.fill([-2, 0, -9], [2, 2, 9], 'water');
  },
};

const lavaColumn = {
  name: 'lava-column',
  origin: [-28, 1, -10],
  min: [-1, 0, -1],
  max: [1, 7, 1],
  build(at) {
    at.fill([-1, 0, -1], [1, 7, 1], 'darkStone');
    at.fill([0, 0, 0], [0, 6, 0], 'lavaFall');
    at.set(0, 7, 0, 'lava');
  },
};

const spring = (id, x, z) => ({
  name: `${id}-spring`,
  origin: [x, 1, z],
  min: [-7, 0, -7],
  max: [7, 0, 7],
  build(at) {
    for (let dx = -7; dx <= 7; dx++) {
      for (let dz = -7; dz <= 7; dz++) {
        const level = Math.abs(dx) + Math.abs(dz);
        if (level <= 7) at.set(dx, 0, dz, level ? `${id}${level}` : id);
      }
    }
  },
});

const tower = {
  name: 'tower',
  origin: [28, 1, 28],
  min: [-3, 0, -3],
  max: [3, 23, 3],
  build(at) {
    at.fill([-3, 0, -3], [3, 11, 3], 'brick');
    at.fill([-1, 12, -1], [1, 23, 1], 'chiseled');
  },
};

export const PARTS = [samples, yard, steps, machines, lake, river, lavaColumn, spring('water', -24, -24), spring('lava', -8, 24), tower];

const world = buildParts({ ground, parts: PARTS });
export const generated = { codes: world.voxels.codes.slice() };
map.fillWorld(world);
for (const indexing = map.indexWorld(); !indexing.next().done; );
map.finishWorld();
