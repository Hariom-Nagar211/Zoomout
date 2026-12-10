import { expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../src/indexer.js';
import { summarize, ROUTES_BUDGET, CALLS_BUDGET } from '../src/summary.js';
import type { ParsedFile, StructureIndex } from '../src/types.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));

test('summary of the fixture has all sections and the matched calls', async () => {
  const s = summarize(await buildIndex(FIXTURE));
  for (const h of ['# Repo summary', '## Directories', '## Cross-directory imports', '## HTTP routes', '## Frontend→backend calls', '## Entry points']) expect(s).toContain(h);
  expect(s).toContain('GET /api/items/{item_id} -> backend/routers/items.py');
  expect(s).toContain('frontend/lib/api.ts -> POST /api/users');
  expect(s).toContain('backend/main.py');
});

test('summary is deterministic and in section order', async () => {
  const idx = await buildIndex(FIXTURE);
  const a = summarize(idx);
  expect(summarize(idx)).toBe(a);
  const order = ['# Repo summary', '## Directories', '## Cross-directory imports', '## HTTP routes', '## Frontend→backend calls', '## Entry points'].map((h) => a.indexOf(h));
  expect([...order].sort((x, y) => x - y)).toEqual(order);
  expect(a).toMatch(/Source files: \d+ \(\+\d+ test files\)/);
});

test('large route/call sets are grouped within budget and deterministic', () => {
  const files: Record<string, ParsedFile> = {};
  const edges: StructureIndex['edges'] = [];
  for (let i = 0; i < 40; i++) {
    const path = `backend/routers/r${i}.py`;
    files[path] = {
      path, lang: 'py', isTest: false, parseError: false, symbols: [], imports: [], routers: [{ varName: 'router', prefix: '' }], includes: [], httpCalls: [], contentHash: 'h',
      routes: Array.from({ length: 10 }, (_, j) => ({ method: 'GET' as const, path: `/api/resource${i}/endpoint${j}/{id}`, routerVar: 'router', handler: `h${j}`, line: j + 1 })),
    };
  }
  for (let i = 0; i < 30; i++) {
    const from = `frontend/lib/c${i}.ts`;
    files[from] = { path: from, lang: 'ts', isTest: false, parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h' };
    for (let j = 0; j < 10; j++) edges.push({ from, to: `backend/routers/r${(i + j) % 40}.py`, kind: 'call', exact: true, detail: `GET /api/resource${j}/endpoint${i}/{id}` });
  }
  const idx: StructureIndex = { root: '/nonexistent-zoomout-root', files, edges };
  const s = summarize(idx);
  expect(summarize(idx)).toBe(s);
  const section = (h: string, next: string) => s.slice(s.indexOf(h), s.indexOf(next));
  const routes = section('## HTTP routes', '## Frontend→backend calls');
  const calls = section('## Frontend→backend calls', '## Entry points');
  expect(routes).toContain('(grouped: 400 routes total)');
  expect(calls).toContain('(grouped: 300 calls total)');
  expect(routes.length).toBeLessThanOrEqual(ROUTES_BUDGET);
  expect(calls.length).toBeLessThanOrEqual(CALLS_BUDGET);
});
