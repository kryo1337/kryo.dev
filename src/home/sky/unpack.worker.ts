import { type Cloud, unpackCloud } from './format';

const scope = self as unknown as { postMessage(message: Cloud | string, transfer?: Transferable[]): void; onmessage: ((event: MessageEvent<ArrayBuffer>) => void) | null };

scope.onmessage = ({ data }) => {
  try {
    const cloud = unpackCloud(new Uint8Array(data));
    const { quads, starts, layers, spans, tops, filled } = cloud;
    scope.postMessage(cloud, [quads, starts, layers, spans, tops, filled].map(({ buffer }) => buffer as ArrayBuffer));
  } catch (error) {
    scope.postMessage(String(error));
  }
};
