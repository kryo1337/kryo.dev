import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import type { Plugin } from 'vite';
import HomePage from '../src/home/HomePage';
import { WORLD_URL } from '../src/world/worldgen/bake';
import { LAYERS_URL } from '../src/world/render/layers';
import WorldClient from '../src/world/WorldClient';

const IMAGE_PRELOADS = /^(?:<link rel="preload"[^>]*>)+/;
const ROOT = '<div id="root"></div>';

const worldData = [WORLD_URL, LAYERS_URL]
  .map((url) => `<link rel="preload" as="fetch" crossorigin="anonymous" href="${url}"/>`)
  .join('');

const PAGES: Record<string, { page: ReactNode; preloads: string; chunks: string[]; workers: string[] }> = {
  '/index.html': { page: <HomePage />, preloads: '', chunks: [], workers: [] },
  '/world.html': { page: <WorldClient />, preloads: worldData, chunks: ['World'], workers: ['mesh', 'scenery', 'pointMap'] },
};

export function prerender(): Plugin {
  return {
    name: 'prerender',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { path, bundle = {} }) {
        if (!(path in PAGES)) return;
        const { page, preloads, chunks, workers } = PAGES[path];
        const modules = Object.values(bundle)
          .filter((file) => file.type === 'chunk' && chunks.includes(file.name))
          .map(({ fileName }) => `<link rel="modulepreload" crossorigin href="/${fileName}"/>`)
          .join('');
        const scripts = workers.map((name) => {
          const file = Object.keys(bundle).find((built) => built.includes(`/${name}.worker-`));
          if (!file) throw new Error(`${path} needs the ${name} worker, but the build has none`);
          return `/${file}`;
        });
        const later = scripts.length ? `<meta name="world-workers" content="${scripts.join(' ')}"/>` : '';
        const markup = renderToString(page);
        const images = markup.match(IMAGE_PRELOADS)?.[0] ?? '';
        const [head, body] = html.split(ROOT);
        if (body === undefined) throw new Error(`${path} has no empty root element`);
        return [
          head.replace('</title>', () => `</title>${images}${preloads}${modules}${later}`),
          `<div id="root">${markup.slice(images.length)}</div>`,
          body,
        ].join('');
      },
    },
  };
}
