import { personalProjects } from '@/projects';
import type { Place } from './camera';
import { TABLE_FIELDS } from './format';

type Look = Omit<Place, 'at' | 'facing'>;

const LOOK: Look = { distance: 24, height: 4, side: 0, pitch: -0.05, field: 62, reach: 140 };

const LOOKS: Record<string, Partial<Look>> = {
  preaim: { reach: 262 },
  valdog: { distance: 17 },
  infiniteJumps: { reach: 220 },
  kurwahub: { reach: 220 },
  'YTVOD Pipeline': { reach: 180 },
  tracker: { reach: 180 },
};

export const placesOf = (tables: Int16Array): Place[] =>
  personalProjects.map(({ title }, i) => {
    const [x, y, z, turn] = tables.subarray(i * TABLE_FIELDS);
    return { ...LOOK, ...LOOKS[title], at: [x, y, z], facing: (turn * Math.PI) / 2 };
  });
