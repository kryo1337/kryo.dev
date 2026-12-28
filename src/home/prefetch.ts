import { personalProjects, screenImage } from '@/projects';

const WORLD = '/world';
const NEEDED = 'link[rel=preload][as=fetch], link[rel=modulepreload], script[src]';
const LONGEST_WAIT_MS = 4000;

let started = false;

async function fetchWorld(priority: RequestPriority) {
  if (started) return;
  started = true;
  try {
    const page = await fetch(WORLD, { priority });
    const { head } = new DOMParser().parseFromString(await page.text(), 'text/html');
    const linked = [...head.querySelectorAll(NEEDED)].map((needed) => needed.getAttribute('href') ?? needed.getAttribute('src')!);
    const workers = head.querySelector<HTMLMetaElement>('meta[name=world-workers]')?.content.split(' ') ?? [];
    const screens = personalProjects.map(({ image }) => screenImage(image));
    await Promise.all([...linked, ...workers, ...screens].map((file) => fetch(file, { priority }).then((response) => response.arrayBuffer())));
  } catch {
    started = false;
  }
}

function savesData() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  return connection?.saveData || connection?.effectiveType?.endsWith('2g');
}

function holdPage() {
  if (!HTMLScriptElement.supports?.('speculationrules')) return;
  const rules = document.createElement('script');
  rules.type = 'speculationrules';
  rules.textContent = JSON.stringify({ prefetch: [{ urls: [WORLD], eagerness: 'immediate' }] });
  document.head.append(rules);
}

export const prefetchWorld = () => fetchWorld('auto');

export function prefetchWorldWhenIdle() {
  if (savesData()) return;
  const begin = () => {
    holdPage();
    fetchWorld('low');
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(begin, { timeout: LONGEST_WAIT_MS });
  else setTimeout(begin, LONGEST_WAIT_MS);
}
