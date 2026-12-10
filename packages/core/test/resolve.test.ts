import { expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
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
  expect(r('backend/main.py', {specifier:'services.items',names:['services'],line:1,plain:true})).toEqual([{localName:'services.items',path:'backend/services/items.py'}]);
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

test('C4: package wins over module of the same name; `from . import x` never hits a sibling module', () => {
  const files = new Set(['backend/main.py', 'backend/pkg.py', 'backend/pkg/__init__.py', 'backend/pkg/mod.py']);
  const r = createPyResolver('/nonexistent-zoomout-root', files);
  expect(r('backend/main.py', {specifier:'backend.pkg',names:['helper'],line:1})).toEqual([{localName:'helper',path:'backend/pkg/__init__.py'}]);
  expect(r('backend/pkg/mod.py', {specifier:'.',names:['helper'],line:1})).toEqual([{localName:'helper',path:'backend/pkg/__init__.py'}]);
  expect(r('backend/main.py', {specifier:'backend',names:['pkg'],line:1})).toEqual([{localName:'pkg',path:'backend/pkg/__init__.py'}]);
  // only a sibling module, no package: `from . import x` must not resolve to backend/pkg.py
  const r2 = createPyResolver('/nonexistent-zoomout-root', new Set(['backend/main.py', 'backend/pkg.py']));
  expect(r2('backend/pkg.py', {specifier:'.',names:['helper'],line:1})).toEqual([]);
});

test('C4: plain `import a.b` does not append the name (a/b/a.py)', () => {
  const r = createPyResolver('/nonexistent-zoomout-root', new Set(['a/b.py', 'a/b/a.py', 'a/__init__.py']));
  expect(r('main.py', {specifier:'a.b',names:['a'],line:1,plain:true})).toEqual([{localName:'a.b',path:'a/b.py'}]);
});

test('C4b: every plain import skips name-append; from-imports keep their semantics', () => {
  const r = createPyResolver('/nonexistent-zoomout-root', new Set([
    'models/__init__.py', 'models/models.py', 'pkg/utils.py', 'pkg/utils/utils.py', 'pkg/__init__.py',
    'app/__init__.py', 'app/main.py', 'main.py']));
  expect(r('main.py', {specifier:'models',names:['models'],line:1,plain:true})).toEqual([{localName:'models',path:'models/__init__.py'}]);
  const alias = r('main.py', {specifier:'pkg.utils',names:['utils'],line:1,plain:true});
  expect(alias).toEqual([{localName:'utils',path:'pkg/utils.py'}]);
  // from-import: `app` is a name inside app/main.py, so the module is app/main.py
  expect(r('main.py', {specifier:'app.main',names:['app'],line:1})).toEqual([{localName:'app',path:'app/main.py'}]);
});
