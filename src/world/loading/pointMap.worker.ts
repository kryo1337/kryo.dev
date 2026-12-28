import { createPoints, type Landing, type Place, type Points } from './points';

export type Order = { canvas: OffscreenCanvas; still: boolean } | { place: Place } | { land: Landing[] };

let points: Points | null = null;

self.onmessage = ({ data }: MessageEvent<Order>) => {
  if ('canvas' in data) points = createPoints(data.canvas, data.still);
  else if ('place' in data) points?.place(data.place);
  else points?.land(data.land);
};
