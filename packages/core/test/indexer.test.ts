import { afterEach, expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildIndex, updateIndex } from '../src/indexer.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));
const tmps: string[] = [];
function tmpCopy(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'zoomout-idx-'));
  tmps.push(d);
  fs.cpSync(FIXTURE, d, { recursive: true });
  return d;
}
afterEach(() => { while (tmps.length) fs.rmSync(tmps.pop()!, { recursive: true, force: true }); });

test('fixture index: files, import edges, call edges', async () => {
  const idx = await buildIndex(FIXTURE);
  expect(idx.root).toBe(FIXTURE);
  expect(Object.keys(idx.files)).toHaveLength(14);
  expect(idx.edges).toEqual(expect.arrayContaining([
    { from: 'frontend/components/ItemCard.tsx', to: 'frontend/lib/api.ts', kind: 'import', exact: true },
    { from: 'backend/routers/items.py', to: 'backend/services/items.py', kind: 'import', exact: true },
    { from: 'frontend/lib/api.ts', to: 'backend/routers/items.py', kind: 'call', exact: true, detail: 'GET /api/items/{item_id}' },
  ]));
  expect(idx.edges.some((e) => e.from === e.to)).toBe(false);
  const keys = idx.edges.filter((e) => e.kind === 'import').map((e) => `${e.from}>${e.to}`);
  expect(new Set(keys).size).toBe(keys.length);
});

test('updateIndex picks up an edited file and a deleted file', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  expect(idx.edges.some((e) => e.to === 'backend/core/db.py')).toBe(true);
  const fmt = path.join(root, 'frontend/lib/format.ts');
  fs.appendFileSync(fmt, '\nexport function shout(){}\n');
  fs.rmSync(path.join(root, 'backend/core/db.py'));
  const next = await updateIndex(idx, ['frontend/lib/format.ts', 'backend/core/db.py']);
  expect(next.files['frontend/lib/format.ts'].symbols.map((s) => s.name)).toContain('shout');
  expect(next.files['backend/core/db.py']).toBeUndefined();
  expect(next.edges.some((e) => e.from === 'backend/core/db.py' || e.to === 'backend/core/db.py')).toBe(false);
});

test('unreadable changed paths do not throw', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.mkdirSync(path.join(root, 'frontend/dir.ts'));
  const next = await updateIndex(idx, ['frontend/dir.ts', 'nope/missing.py']);
  expect(Object.keys(next.files)).toHaveLength(14);
  // existing file vanished between listing and parsing
  fs.rmSync(path.join(root, 'backend/core/db.py'));
  const next2 = await updateIndex(idx, ['backend/core/db.py', 'frontend/dir.ts']);
  expect(next2.files['backend/core/db.py']).toBeUndefined();
});

test('updateIndex adds a new unignored file', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.writeFileSync(path.join(root, 'frontend/lib/extra.ts'), 'export function extra(){}\n');
  const next = await updateIndex(idx, ['frontend/lib/extra.ts']);
  expect(next.files['frontend/lib/extra.ts'].symbols.map((s) => s.name)).toContain('extra');
});

test('updateIndex ignores a new file under an ignored directory', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.mkdirSync(path.join(root, '.next/sub'), { recursive: true });
  fs.writeFileSync(path.join(root, '.next/sub/gen.ts'), 'export function gen(){}\n');
  const next = await updateIndex(idx, ['.next/sub/gen.ts']);
  expect(next.files['.next/sub/gen.ts']).toBeUndefined();
  expect(Object.keys(next.files)).toHaveLength(14);
});

test('updateIndex does not mutate the input index', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  const snapshot = JSON.parse(JSON.stringify(idx));
  const filesRef = idx.files, edgesRef = idx.edges;
  fs.appendFileSync(path.join(root, 'frontend/lib/format.ts'), '\nexport function shout(){}\n');
  fs.rmSync(path.join(root, 'backend/core/db.py'));
  const next = await updateIndex(idx, ['frontend/lib/format.ts', 'backend/core/db.py']);
  expect(next).not.toBe(idx);
  expect(idx.files).toBe(filesRef);
  expect(idx.edges).toBe(edgesRef);
  expect(JSON.parse(JSON.stringify(idx))).toEqual(snapshot);
});

test('I1: backslash and absolute changed paths are normalised', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.appendFileSync(path.join(root, 'frontend/lib/format.ts'), '\nexport function viaBackslash(){}\n');
  fs.appendFileSync(path.join(root, 'frontend/lib/api.ts'), '\nexport function viaAbsolute(){}\n');
  const next = await updateIndex(idx, ['frontend\\lib\\format.ts', path.join(root, 'frontend', 'lib', 'api.ts'), '../outside.ts']);
  expect(next.files['frontend/lib/format.ts'].symbols.map((s) => s.name)).toContain('viaBackslash');
  expect(next.files['frontend/lib/api.ts'].symbols.map((s) => s.name)).toContain('viaAbsolute');
  expect(Object.keys(next.files).sort()).toEqual(Object.keys(idx.files).sort());
});

test('I1: a deleted directory removes every indexed file under it', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.rmSync(path.join(root, 'backend/services'), { recursive: true });
  const next = await updateIndex(idx, ['backend/services']);
  expect(Object.keys(next.files).filter((f) => f.startsWith('backend/services/'))).toEqual([]);
  expect(next.files['backend/main.py']).toBeDefined();
  expect(next.edges.some((e) => e.to.startsWith('backend/services/'))).toBe(false);
});

test('I1: a renamed directory (old + new path) moves its files', async () => {
  const root = tmpCopy();
  const idx = await buildIndex(root);
  fs.renameSync(path.join(root, 'backend/services'), path.join(root, 'backend/svc'));
  const next = await updateIndex(idx, ['backend/services', 'backend/svc']);
  const keys = Object.keys(next.files);
  expect(keys.some((f) => f.startsWith('backend/services/'))).toBe(false);
  expect(keys).toContain('backend/svc/items.py');
  expect(keys).toContain('backend/svc/__init__.py');
});

test('I1b: a changed path of "." or "" (the root) triggers a full re-list', async () => {
  for (const marker of ['.', '']) {
    const root = tmpCopy();
    const idx = await buildIndex(root);
    fs.writeFileSync(path.join(root, 'frontend/lib/brand_new.ts'), 'export function brandNew(){}\n');
    fs.appendFileSync(path.join(root, 'frontend/lib/format.ts'), '\nexport function edited(){}\n');
    fs.rmSync(path.join(root, 'backend/core/db.py'));
    const next = await updateIndex(idx, [marker]);
    expect(next.files['frontend/lib/brand_new.ts']).toBeDefined();
    expect(next.files['frontend/lib/format.ts'].symbols.map((s) => s.name)).toContain('edited');
    expect(next.files['backend/core/db.py']).toBeUndefined();
  }
});
