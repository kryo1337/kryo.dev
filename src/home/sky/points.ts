import url from './points.bin?url';

const RETRY_MS = 3000;

async function load(signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.arrayBuffer();
}

export const fetchPoints = (signal: AbortSignal) =>
  load(signal).catch(async () => {
    await new Promise((retry) => setTimeout(retry, RETRY_MS));
    return load(signal);
  });
