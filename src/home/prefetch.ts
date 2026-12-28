const WORLD = '/world';
const NEEDED = 'link[rel=preload][as=fetch], link[rel=modulepreload], script[src]';

let started = false;

export async function prefetchWorld() {
  if (started) return;
  started = true;
  try {
    const page = await fetch(WORLD);
    const { head } = new DOMParser().parseFromString(await page.text(), 'text/html');
    const files = [...head.querySelectorAll(NEEDED)].map((needed) => needed.getAttribute('href') ?? needed.getAttribute('src')!);
    await Promise.all(files.map((file) => fetch(file).then((response) => response.arrayBuffer())));
  } catch {
    started = false;
  }
}
