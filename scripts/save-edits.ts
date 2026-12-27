import { readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';
import { SAVE_URL } from '../src/world/build/saving';

const FILE = normalizePath(fileURLToPath(new URL('../src/world/worldgen/edits.txt', import.meta.url)));
const EDITS = '/src/world/worldgen/edits.ts';

type Edits = typeof import('../src/world/worldgen/edits');

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

export function saveEdits(): Plugin {
  return {
    name: 'save-world-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(SAVE_URL, async (request, response) => {
        if (request.method !== 'POST' || request.headers['content-type'] !== 'application/json') {
          response.writeHead(400).end('Expected a JSON POST request');
          return;
        }
        try {
          const { text, base } = JSON.parse(await readBody(request)) as { text: string; base: string };
          const current = readFileSync(FILE, 'utf8');
          if (base !== current) {
            response.writeHead(409).end('edits.txt changed since this page loaded. Reload the page first.');
            return;
          }
          const { formatEdits, parseEdits } = (await server.ssrLoadModule(EDITS)) as Edits;
          const next = formatEdits(parseEdits(text));
          if (next !== current) writeFileSync(FILE, next);
          response.writeHead(204).end();
        } catch (error) {
          response.writeHead(400).end((error as Error).message);
        }
      });
    },
    hotUpdate({ file }) {
      if (file === FILE) return [];
    },
  };
}
