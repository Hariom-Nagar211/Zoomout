import { expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listSourceFiles } from '../src/scan.js';
import { createTsResolver } from '../src/resolve/typescript.js';
import { createPyResolver } from '../src/resolve/python.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));
const FILES = new Set(await listSourceFiles(FIXTURE));

test('TS: @/ alias, relative, index-less, packages ignored', async () => {
  const r = await createTsResolver(FIXTURE, FILES);
  expect(r('frontend/components/ItemCard.tsx', {specifier:'@/lib/api',names:['getItem'],line:1})).toEqual([{localName:'getItem',path:'frontend/lib/api.ts'}]);
  expect(r('frontend/components/ItemCard.tsx', {specifier:'../lib/format',names:['fmt'],line:2})).toEqual([{localName:'fmt',path:'frontend/lib/format.ts'}]);
  expect(r('frontend/app/page.tsx', {specifier:'react',names:['*'],line:1})).toEqual([]);
  expect(r('frontend/app/page.tsx', {specifier:'@/lib/missing',names:['x'],line:1})).toEqual([]);
});

test('Python: submodule import, package-name import, aliased, relative', () => {
  const r = createPyResolver(FIXTURE, FILES);
  expect(r('backend/main.py', {specifier:'routers',names:['items','users'],line:2})).toEqual([
    {localName:'items',path:'backend/routers/items.py'},{localName:'users',path:'backend/routers/users.py'}]);
  expect(r('backend/routers/items.py', {specifier:'services.items',names:['load'],line:2})).toEqual([{localName:'load',path:'backend/services/items.py'}]);
  expect(r('backend/x.py', {specifier:'routers',names:['items:it'],line:1})).toEqual([{localName:'it',path:'backend/routers/items.py'}]);
  expect(r('backend/routers/items.py', {specifier:'.',names:['users'],line:1})).toEqual([{localName:'users',path:'backend/routers/users.py'}]);
  expect(r('backend/main.py', {specifier:'fastapi',names:['FastAPI'],line:1})).toEqual([]);
});

test('Python: plain import X.Y and malformed input never throw', () => {
  const r = createPyResolver(FIXTURE, FILES);
  expect(r('backend/main.py', {specifier:'services.items',names:['services'],line:1})).toEqual([{localName:'services.items',path:'backend/services/items.py'}]);
  expect(r('backend/main.py', {specifier:'',names:['x'],line:1})).toEqual([]);
  expect(r('backend/main.py', {specifier:'....',names:['x'],line:1})).toEqual([]);
});

test('Python: sibling services do not see each other\'s modules', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zo-py-'));
  try {
    for (const s of ['a', 'b']) { mkdirSync(join(dir, s)); writeFileSync(join(dir, s, 'main.py'), ''); }
    writeFileSync(join(dir, 'b', 'models.py'), '');
    const files = new Set(['a/main.py', 'b/main.py', 'b/models.py']);
    const r = createPyResolver(dir, files);
    expect(r('a/main.py', {specifier:'models',names:['X'],line:1})).toEqual([]);
    expect(r('b/main.py', {specifier:'models',names:['X'],line:1})).toEqual([{localName:'X',path:'b/models.py'}]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Python: sibling services do not see each other', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zo-py-'));
  try {
    for (const s of ['a', 'b']) { mkdirSync(join(dir, s)); writeFileSync(join(dir, s, 'main.py'), ''); }
    writeFileSync(join(dir, 'b', 'models.py'), '');
    const r = createPyResolver(dir, new Set(['a/main.py', 'b/main.py', 'b/models.py']));
    expect(r('a/main.py', {specifier:'models',names:['X'],line:1})).toEqual([]);
    expect(r('b/main.py', {specifier:'models',names:['X'],line:1})).toEqual([{localName:'X',path:'b/models.py'}]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
