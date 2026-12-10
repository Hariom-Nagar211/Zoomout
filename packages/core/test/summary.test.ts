import { expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../src/indexer.js';
import { summarize } from '../src/summary.js';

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
