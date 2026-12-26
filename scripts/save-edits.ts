import { readFileSync, writeFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { fileURLToPath } from 'node:url';
import { normalizePath, type Plugin } from 'vite';
import { SAVE_URL } from '../src/world/build/saving';
import type { WorldEditRow } from '../src/world/worldgen/edits';

const FILE = normalizePath(fileURLToPath(new URL('../src/world/worldgen/world-edits.json', import.meta.url)));
const BLOCKS = '/src/world/map/index.ts';
const FILE_END = '\n]\n';

type Blocks = typeof import('../src/world/map');

function isRow(row: unknown, { CODES, voxelIndex }: Blocks): row is WorldEditRow {
  if (!Array.isArray(row) || row.length !== 4) return false;
  const [x, y, z, id] = row;
  return [x, y, z].every(Number.isInteger) && voxelIndex(x, y, z) >= 0 && (id === null || (typeof id === 'string' && Object.hasOwn(CODES, id)));
}

function parseRows(body: string, blocks: Blocks): WorldEditRow[] {
  const rows: unknown = JSON.parse(body);
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Expected a list of rows');
  const bad = rows.find((row) => !isRow(row, blocks));
  if (bad !== undefined) throw new Error(`Not a valid row: ${JSON.stringify(bad)}`);
  return rows;
}

function appendRows(rows: WorldEditRow[]) {
  const text = readFileSync(FILE, 'utf8');
  if (!text.endsWith(FILE_END)) throw new Error('world-edits.json does not end with a row list');
  const lines = rows.map((row) => `,\n  [${row.map((value) => JSON.stringify(value)).join(', ')}]`);
  writeFileSync(FILE, text.slice(0, -FILE_END.length) + lines.join('') + FILE_END);
}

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
          const body = await readBody(request);
          const blocks = (await server.ssrLoadModule(BLOCKS)) as Blocks;
          appendRows(parseRows(body, blocks));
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
