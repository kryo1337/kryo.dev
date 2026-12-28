import { type Cloud, unpackCloud } from './format';

const scope = self as unknown as { postMessage(message: Cloud | string, transfer?: Transferable[]): void; onmessage: ((event: MessageEvent<string>) => void) | null };

scope.onmessage = async ({ data }) => {
  try {
    const response = await fetch(data);
    if (!response.ok) throw new Error(`${data} answered ${response.status}`);
    const cloud = unpackCloud(new Uint8Array(await response.arrayBuffer()));
    scope.postMessage(cloud, [cloud.quads.buffer, cloud.starts.buffer, cloud.spans.buffer, cloud.tops.buffer, cloud.filled.buffer]);
  } catch (error) {
    scope.postMessage(String(error));
  }
};
