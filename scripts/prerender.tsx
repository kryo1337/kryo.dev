import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import type { Plugin } from 'vite';
import HomeContent from '../src/components/HomeContent';
import { WORLD_URL } from '../src/components/world/bake';
import { LAYERS_URL } from '../src/components/world/render/layers';
import WorldClient from '../src/components/world/WorldClient';

const DESKTOP = '(min-width: 768px) and (pointer: fine), (min-width: 768px) and (pointer: none)';
const IMAGE_PRELOADS = /^(?:<link rel="preload"[^>]*>)+/;
const ROOT = '<div id="root"></div>';

const worldData = [WORLD_URL, LAYERS_URL]
  .map((url) => `<link rel="preload" as="fetch" crossorigin="anonymous" href="${url}" media="${DESKTOP}"/>`)
  .join('');

const PAGES: Record<string, { page: ReactNode; preloads: string }> = {
  '/index.html': { page: <HomeContent />, preloads: '' },
  '/world.html': { page: <WorldClient />, preloads: worldData },
};

export function prerender(): Plugin {
  return {
    name: 'prerender',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { path }) {
        if (!(path in PAGES)) return;
        const { page, preloads } = PAGES[path];
        const markup = renderToString(page);
        const images = markup.match(IMAGE_PRELOADS)?.[0] ?? '';
        const [head, body] = html.split(ROOT);
        if (body === undefined) throw new Error(`${path} has no empty root element`);
        return [
          head.replace('</title>', () => `</title>${images}${preloads}`),
          `<div id="root">${markup.slice(images.length)}</div>`,
          body,
        ].join('');
      },
    },
  };
}
