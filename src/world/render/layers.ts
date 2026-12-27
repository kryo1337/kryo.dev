import { BLOCK_DEFS } from '../map/blocks';

const plant = (name: string) => `/textures/${name}.png`;

export const PLANT_TEXTURES = {
  tufts: ['grass1', 'grass2', 'grass4'].map(plant),
  mushrooms: ['mushroom_red', 'mushroom_brown'].map(plant),
  rocks: ['rock_moss'].map(plant),
  flowers: [
    'poppy',
    'dandelion',
    'blue_orchid',
    'allium',
    'cornflower',
    'daisy',
    'tulip_red',
    'tulip_orange',
    'tulip_pink',
    'tulip_white',
    'azure_bluet',
    'lily',
  ].map((name) => plant(`flower_${name}`)),
};

export const LAYERS = Array.from(
  new Set([
    ...Object.values(BLOCK_DEFS).flatMap((def) => [def.top, def.side, def.bottom, ...(def.bond ? [def.bond] : [])]),
    ...Object.values(PLANT_TEXTURES).flat(),
  ])
);

export const layerOf = (path: string) => LAYERS.indexOf(path);

export const LAYER_SIZE = 128;

const order = LAYERS.reduce((hash, path) => {
  for (let i = 0; i < path.length; i++) hash = (Math.imul(hash, 31) + path.charCodeAt(i)) >>> 0;
  return hash;
}, 7);

export const LAYERS_FILE = '/world/textures.png';
export const LAYERS_URL = `${LAYERS_FILE}?v=${order.toString(36)}`;
