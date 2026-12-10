# Zoomout Core Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A standalone TypeScript library + CLI that parses a TS/JS + Python repo into an exact structure index (files, symbols, imports, frontend→backend calls), loads/saves the committed `.codemap/` box files, builds the per-layer views the map shows, and diffs two indexes into per-box "what changed" notes.

**Architecture:** npm-workspaces monorepo; this plan builds `packages/core` only. Parsing uses `web-tree-sitter` (WASM, so the VS Code extension never needs native builds). Everything is pure functions over plain JSON-able data; no network, no AI calls. Later plans: **Plan 2** = the AI coding assistant plugin (hooks, `/zoomout:map`, guard script) consuming this CLI; **Plan 3** = VS Code extension (webview, change view, turn list, click-to-prompt spike) consuming this library.

**Tech Stack:** Node 20+, TypeScript (strict), vitest, web-tree-sitter + prebuilt grammar `.wasm` files (tree-sitter-wasms), `picomatch` for globs.

**Spec:** `docs/superpowers/specs/2026-12-10-zoomout-design.md`

## Global Constraints

- All paths inside data structures are **repo-relative POSIX** (`frontend/lib/api.ts`), never backslashes, never absolute. The primary dev machine is Windows.
- Source text is normalised CRLF → LF before parsing and hashing.
- Supported languages v1: `.ts .tsx .js .jsx .mjs .cjs .py`. Everything else is ignored.
- Files larger than `MAX_FILE_BYTES = 1_000_000` are skipped.
- File listing respects `.gitignore` (via `git ls-files --cached --others --exclude-standard` when in a git repo); `.codemap/` itself and `node_modules/` are always excluded.
- Limits (from spec §6.2), in `packages/core/src/limits.ts`: `MAX_CHILD_BOXES = 7`, `MAX_LEAF_FILES = 25`, `MAX_LISTED_SYMBOLS = 15`.
- Box files live at `.codemap/boxes/<id>.json`, one per box; the root box id is `app`. Local, uncommitted data goes under `.codemap/.local/` (gitignored).
- Every user-editable box field carries `setBy: 'user' | 'ai'` (spec §6.2).
- Every edge carries `exact: boolean` — parsed edges `true`, AI-inferred edges `false`.
- Test files are never assigned to boxes; they only contribute test counts.
- Core never throws on a single bad source file or a single bad box file; it reports and continues.

## Review Focus

1. **Half-written files** (AI mid-edit, syntax errors): `parseFile` must return what tree-sitter recovered with `parseError: true`, not throw. → test in Task 2 and Task 3.
2. **Windows paths / CRLF**: indexes built on Windows must have POSIX paths and identical symbol hashes for CRLF vs LF content. → tests in Task 4.
3. **Generated / huge / ignored files** (`.next/`, `node_modules/`, minified bundles): never indexed. → test in Task 4.
4. **Corrupt or hand-edited box JSON** (invalid JSON, missing parent, cycle, a file claimed by two boxes): `loadMap` reports problems and still returns a usable map; assignment picks a deterministic winner. → tests in Task 7 and Task 8.
5. **Unresolvable imports and unmatched calls** (packages, typos, dynamic URLs): produce no edge, never a wrong "exact" edge. → tests in Task 5 and Task 6.

---

## File Structure

```
package.json                      # npm workspaces: ["packages/*"]
tsconfig.base.json
packages/core/
  package.json                    # name "@zoomout/core", bin "zoomout-core"
  tsconfig.json
  vitest.config.ts
  src/
    types.ts        # all shared types (below)
    limits.ts       # constants
    scan.ts         # listSourceFiles, detectLang, isTestFile, toPosix
    parse/loader.ts       # web-tree-sitter init + grammar cache
    parse/typescript.ts   # TS/JS extractor
    parse/python.ts       # Python extractor
    parse/index.ts        # parseFile
    resolve/typescript.ts # tsconfig-aware import resolver
    resolve/python.ts     # package import resolver
    calls.ts        # FastAPI route prefixes + fetch→route matching
    indexer.ts      # buildIndex, updateIndex
    map/store.ts    # loadMap, saveBox, deleteBox
    map/guard.ts    # guardUserFields
    map/assign.ts   # assignFiles
    map/view.ts     # buildView, buildFileView
    diff.ts         # diffIndex, diffEdges, boxNote
    summary.ts      # summarize (input for AI's /map)
    cli.ts          # zoomout-core index|summary|view
    index.ts        # public exports
  test/
    fixtures/mini-app/...   # created in Task 4
    *.test.ts
```

## Shared types (`packages/core/src/types.ts`, written in Task 1, extended by nothing later)

```ts
export type Lang = 'ts' | 'tsx' | 'js' | 'py';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ANY';
export type SetBy = 'user' | 'ai';

export interface CodeSymbol { name: string; kind: 'function' | 'class' | 'method'; startLine: number; endLine: number; hash: string; }
export interface RawImport { specifier: string; names: string[]; line: number; }   // names = local bound names ('*' for side-effect / re-export / require); Python `from` imports use 'imported:local' when the two differ
export interface RouteDef { method: HttpMethod; path: string; routerVar: string; handler: string; line: number; }
export interface RouterDecl { varName: string; prefix: string; }                   // router = APIRouter(prefix="/items")
export interface RouterInclude { target: string; prefix: string; line: number; }   // app.include_router(items.router, prefix="/api")
export interface HttpCall { method: HttpMethod; path: string; line: number; }       // path already normalised, e.g. "/items/:param"

export interface ParsedFile {
  path: string; lang: Lang; isTest: boolean; parseError: boolean;
  symbols: CodeSymbol[]; imports: RawImport[];
  routes: RouteDef[]; routers: RouterDecl[]; includes: RouterInclude[]; httpCalls: HttpCall[];
}
export interface ResolvedImport { localName: string; path: string; }
export interface Edge { from: string; to: string; kind: 'import' | 'call'; exact: true; detail?: string; }  // detail e.g. "GET /items/{id}"
export interface StructureIndex { root: string; files: Record<string, ParsedFile>; edges: Edge[]; }

export interface Field<T> { value: T; setBy: SetBy; }
export interface Assignment { pattern: string; setBy: SetBy; }        // exact path or glob
export interface InferredEdge { to: string; label: string; setBy: SetBy; }
export interface Box {
  id: string; parent: string | null; kind: 'app' | 'area' | 'module';
  name: Field<string>; description: Field<string>;
  files: Assignment[]; inferredEdges: InferredEdge[];
}
export interface CodeMap { boxes: Record<string, Box>; }
export interface MapProblem { file: string; message: string; }

export interface FileAssignment { byFile: Record<string, string>; unsorted: Record<string, string[]>; }  // unsorted keyed by area id

export type ViewFlag = 'needs-regrouping' | 'empty-user-box';
export interface ViewNode { id: string; kind: 'box' | 'file' | 'unsorted'; label: string; description: string; fileCount: number; testCount: number; flags: ViewFlag[]; }
export interface ViewEdge { from: string; to: string; kind: 'import' | 'call' | 'inferred'; exact: boolean; weight: number; }
export interface View { boxId: string; title: string; nodes: ViewNode[]; edges: ViewEdge[]; }
export interface FileView { path: string; symbols: CodeSymbol[]; more: number; }

export interface FileChange {
  path: string; status: 'added' | 'removed' | 'changed';
  symbolsAdded: CodeSymbol[]; symbolsRemoved: CodeSymbol[]; symbolsChanged: CodeSymbol[];
}
```

---

### Task 1: Workspace scaffold and tree-sitter loader

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore` (`node_modules/`, `dist/`, `.codemap/.local/`), `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/vitest.config.ts`, `packages/core/src/types.ts` (exactly as above), `packages/core/src/limits.ts`, `packages/core/src/parse/loader.ts`
- Test: `packages/core/test/loader.test.ts`

**Interfaces:**
- Produces: `getParser(lang: Lang): Promise<Parser>` (cached per lang; `tsx` uses the tsx grammar, `js` uses the javascript grammar). Grammar `.wasm` files are resolved from the `tree-sitter-wasms` package with `require.resolve`, so they work from `node_modules` and later from a bundled extension (Plan 3 copies them).

- [ ] **Step 1: Write the failing test**

```ts
test('parses TypeScript, TSX, JavaScript and Python', async () => {
  for (const [lang, src] of [['ts','const a: number = 1;'],['tsx','const A = () => <div/>;'],['js','function f(){}'],['py','def f():\n  pass\n']] as const) {
    const tree = (await getParser(lang)).parse(src);
    expect(tree.rootNode.hasError).toBe(false);
  }
});
test('returns the same parser instance on repeat calls', async () => {
  expect(await getParser('py')).toBe(await getParser('py'));
});
```

- [ ] **Step 2: Run it and see it fail**

Run: `npm test -w @zoomout/core -- loader`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the scaffold and `getParser`**

Start with `web-tree-sitter@0.22.6` + `tree-sitter-wasms@0.1.12`. If loading a grammar fails with a language-version/ABI error, switch to `web-tree-sitter@0.20.8`. Pin whichever pair passes, with exact versions (no `^`), and note it in a comment in `loader.ts`.

- [ ] **Step 4: Run tests, expect PASS**

Run: `npm test -w @zoomout/core -- loader`

- [ ] **Step 5: Commit**

`git add -A && git commit -m "chore: scaffold core package with tree-sitter loader"`

---

### Task 2: TypeScript / JavaScript extractor

**Files:**
- Create: `packages/core/src/parse/typescript.ts`
- Test: `packages/core/test/parse-typescript.test.ts`

**Interfaces:**
- Consumes: `getParser` (Task 1).
- Produces: `extractTs(source: string, lang: 'ts'|'tsx'|'js'): Promise<Pick<ParsedFile,'parseError'|'symbols'|'imports'|'httpCalls'>>`. `routes/routers/includes` are always `[]` for TS. Also exports `normalizeCallPath(raw: string): string | null` (used by Task 6 tests).

**Rules this extractor implements:**
- Symbols: function declarations, exported arrow/function-expression consts (`export const f = () => …`, and top-level `const f = () => …`), classes, and class methods (kind `method`, name `Class.method`). Lines are 1-based. `hash` = sha1 of the node's text after CRLF→LF.
- Imports: `import … from 'x'` (names = local bindings; `* as ns` → `ns`; side-effect import → `['*']`), `export … from 'x'` (names `['*']`), `require('x')` and `import('x')` with string-literal argument (names `['*']`).
- HTTP calls: a call whose first argument is a string or template literal that, after normalisation, starts with `/`, **and** whose callee is `fetch` or whose callee text matches `/(fetch|request|api|http|client|axios)/i` or ends in `.get|.post|.put|.patch|.delete`. Method: from the callee member name (`get`→GET …), else from a `method: '…'` property in the 2nd-argument object literal, else `ANY`.
- `normalizeCallPath`: drop leading `${…}` template expressions; replace remaining `${…}` with `:param`; strip `?query` and `#hash`; strip trailing `/` (except root); return `null` if the result does not start with `/`.

- [ ] **Step 1: Write the failing tests**

```ts
test('symbols: functions, arrow consts, classes, methods', async () => {
  const r = await extractTs(`export function a(){}\nexport const b = () => 1;\nclass C { m(){} }\n`, 'ts');
  expect(r.symbols.map(s => [s.name, s.kind, s.startLine])).toEqual([['a','function',1],['b','function',2],['C','class',3],['C.m','method',3]]);
});
test('imports: named, namespace, side-effect, re-export, require, dynamic', async () => {
  const r = await extractTs(`import x, {y as z} from '@/lib/a';\nimport * as ns from './b';\nimport './c';\nexport * from './d';\nconst e = require('./e');\nconst f = await import('./f');\n`, 'ts');
  expect(r.imports).toEqual([
    {specifier:'@/lib/a',names:['x','z'],line:1},{specifier:'./b',names:['ns'],line:2},{specifier:'./c',names:['*'],line:3},
    {specifier:'./d',names:['*'],line:4},{specifier:'./e',names:['*'],line:5},{specifier:'./f',names:['*'],line:6}]);
});
test('http calls: fetch with template base, method option, client.post', async () => {
  const r = await extractTs("fetch(`${API}/items/${id}?x=1`);\nfetch('/api/users', { method: 'POST' });\napiClient.delete('/items/' + id);\nconsole.log('/not/a/call');\n", 'ts');
  expect(r.httpCalls).toEqual([{method:'ANY',path:'/items/:param',line:1},{method:'POST',path:'/api/users',line:2},{method:'DELETE',path:'/items/:param',line:3}]);
});
test('half-written file returns recovered symbols with parseError', async () => {
  const r = await extractTs(`export function ok(){}\nexport function broken( {\n`, 'ts');
  expect(r.parseError).toBe(true);
  expect(r.symbols.map(s => s.name)).toContain('ok');
});
test('CRLF and LF give identical hashes', async () => {
  const a = await extractTs('function f(){\n return 1;\n}\n','ts'); const b = await extractTs('function f(){\r\n return 1;\r\n}\r\n','ts');
  expect(a.symbols[0].hash).toBe(b.symbols[0].hash);
});
```

Note the third case: `'/items/' + id` is a string concatenation. Flatten it left to right, keep string literals as text and turn every non-literal part into `${…}`, then normalise as a template (`/items/${…}` → `/items/:param`).

- [ ] **Step 2: Run, expect FAIL** — `npm test -w @zoomout/core -- parse-typescript`
- [ ] **Step 3: Implement `extractTs` and `normalizeCallPath`** with tree-sitter queries.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `git commit -am "feat(core): TS/JS extractor"` (add new files first).

---

### Task 3: Python extractor

**Files:**
- Create: `packages/core/src/parse/python.ts`
- Test: `packages/core/test/parse-python.test.ts`

**Interfaces:**
- Consumes: `getParser` (Task 1).
- Produces: `extractPy(source: string): Promise<Pick<ParsedFile,'parseError'|'symbols'|'imports'|'routes'|'routers'|'includes'>>` (`httpCalls` always `[]`).

**Rules:**
- Symbols: top-level `def`/`async def` (function), `class` (class), methods inside classes (`Class.method`). Decorated definitions use the decorator's start line.
- Imports: `import a.b` → `{specifier:'a.b', names:['a']}`; `import a.b as c` → names `['c']`; `from x.y import p, q as r` → `{specifier:'x.y', names:['p','r']}`; relative `from . import m` → specifier `'.'`; `from ..pkg import m` → `'..pkg'`.
- Routers: `<var> = APIRouter(...)` → `RouterDecl` with `prefix` from the `prefix=` string kwarg, else `''`. `<var> = FastAPI(...)` → `RouterDecl` with prefix `''`.
- Routes: decorators `@<var>.get|post|put|patch|delete("<path>")` → `RouteDef` (method upper-cased, `handler` = function name, `routerVar` = `<var>`).
- Includes: `<x>.include_router(<target>, prefix="<p>")` → `RouterInclude` with `target` as source text (`items.router`, `router`) and prefix (default `''`).

- [ ] **Step 1: Write the failing tests**

```ts
test('symbols, imports, routers, routes, includes', async () => {
  const src = [
    'from fastapi import APIRouter, FastAPI',
    'from routers import items as it',
    'from . import deps',
    'import services.billing',
    'router = APIRouter(prefix="/items")',
    '@router.get("/{item_id}")',
    'async def read_item(item_id: int): ...',
    'class Repo:',
    '    def save(self): ...',
    'app = FastAPI()',
    'app.include_router(it.router, prefix="/api")',
  ].join('\n');
  const r = await extractPy(src);
  expect(r.imports).toEqual([
    {specifier:'fastapi',names:['APIRouter','FastAPI'],line:1},{specifier:'routers',names:['items:it'],line:2},
    {specifier:'.',names:['deps'],line:3},{specifier:'services.billing',names:['services'],line:4}]);
  expect(r.routers).toEqual([{varName:'router',prefix:'/items'},{varName:'app',prefix:''}]);
  expect(r.routes).toEqual([{method:'GET',path:'/{item_id}',routerVar:'router',handler:'read_item',line:6}]);
  expect(r.includes).toEqual([{target:'it.router',prefix:'/api',line:11}]);
  expect(r.symbols.map(s => [s.name, s.kind, s.startLine])).toEqual([['read_item','function',6],['Repo','class',8],['Repo.save','method',9]]);
});
test('half-written python returns recovered symbols with parseError', async () => {
  const r = await extractPy('def ok():\n    pass\ndef broken(:\n');
  expect(r.parseError).toBe(true);
  expect(r.symbols.map(s => s.name)).toContain('ok');
});
```

Note: for `from` imports the resolver (Task 5) needs both the imported and the local name, so a name is stored as `'imported:local'` when they differ (`'items:it'`) and plain `'p'` when equal. Task 5 splits on `:`.

- [ ] **Step 2: Run, expect FAIL** — `npm test -w @zoomout/core -- parse-python`
- [ ] **Step 3: Implement `extractPy`.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `"feat(core): Python extractor with FastAPI routes"`

---

### Task 4: Repo scan, `parseFile`, fixture repo

**Files:**
- Create: `packages/core/src/scan.ts`, `packages/core/src/parse/index.ts`
- Create fixture: `packages/core/test/fixtures/mini-app/` (below)
- Test: `packages/core/test/scan.test.ts`

**Interfaces:**
- Consumes: `extractTs`, `extractPy`.
- Produces:
  - `toPosix(p: string): string`
  - `detectLang(path: string): Lang | null` (`.ts`→ts, `.tsx`→tsx, `.js .jsx .mjs .cjs`→js — `.jsx` parsed with the tsx grammar is **not** needed; javascript grammar handles JSX — `.py`→py)
  - `isTestFile(path: string): boolean` — true if any segment is `__tests__`, `tests`, `test` or `e2e`, or basename matches `*.test.*`, `*.spec.*`, `test_*.py`, `*_test.py`, `conftest.py`
  - `listSourceFiles(root: string): Promise<string[]>` — sorted POSIX paths with a supported extension, ≤ `MAX_FILE_BYTES`, excluding `.codemap/` and `node_modules/`; uses `git ls-files --cached --others --exclude-standard -z` when `root` is a git work tree, else a recursive walk honouring the root `.gitignore` via the `ignore` package
  - `parseFile(root: string, path: string): Promise<ParsedFile | null>` — reads, normalises CRLF, dispatches by `detectLang`, fills `path`, `lang`, `isTest`; `null` for unsupported

**Fixture `mini-app`** (keep files tiny; later tasks depend on exactly these):
```
.gitignore                         -> ".next/\n"
.next/build.js                     -> "function huge(){}"            (must be ignored)
frontend/tsconfig.json             -> {"compilerOptions":{"baseUrl":".","paths":{"@/*":["./*"]}}}
frontend/lib/api.ts                -> export const API = process.env.NEXT_PUBLIC_API; export async function getItem(id: string){ return fetch(`${API}/api/items/${id}`); } export async function createUser(){ return fetch(`${API}/api/users`, { method: 'POST' }); }
frontend/lib/format.ts             -> export function fmt(s: string){ return s.trim(); }
frontend/components/ItemCard.tsx   -> import { getItem } from '@/lib/api'; import { fmt } from '../lib/format'; export function ItemCard(){ return null; }
frontend/app/page.tsx              -> import { ItemCard } from '@/components/ItemCard'; export default function Page(){ return null; }
frontend/__tests__/api.test.ts     -> import { getItem } from '@/lib/api';
backend/main.py                    -> from fastapi import FastAPI \n from routers import items, users \n app = FastAPI() \n app.include_router(items.router, prefix="/api") \n app.include_router(users.router, prefix="/api")
backend/routers/__init__.py        -> (empty)
backend/routers/items.py           -> from fastapi import APIRouter \n from services.items import load \n router = APIRouter(prefix="/items") \n @router.get("/{item_id}") \n def read_item(item_id: str): return load(item_id)
backend/routers/users.py           -> from fastapi import APIRouter \n router = APIRouter(prefix="/users") \n @router.post("") \n def create_user(): ...
backend/services/__init__.py       -> (empty)
backend/services/items.py          -> from core.db import session \n def load(item_id): ...
backend/core/__init__.py           -> (empty)
backend/core/db.py                 -> session = None
backend/requirements.txt           -> fastapi
backend/tests/test_items.py        -> from services.items import load
```
(`\n` above = real newlines.) The fixture is **not** a git repo, so it exercises the walk + `.gitignore` path; one test also runs `git init` on a temp copy to exercise the git path.

- [ ] **Step 1: Write the failing tests**

```ts
test('lists supported files, honours .gitignore, POSIX paths', async () => {
  const files = await listSourceFiles(FIXTURE);
  expect(files).toContain('frontend/components/ItemCard.tsx');
  expect(files).toContain('backend/routers/items.py');
  expect(files.some(f => f.startsWith('.next/'))).toBe(false);
  expect(files.every(f => !f.includes('\\'))).toBe(true);
});
test('git path gives the same list as the walk path', async () => { /* copy fixture to tmp, git init + add, compare listSourceFiles results */ });
test('skips files over MAX_FILE_BYTES', async () => { /* tmp dir with a 1_000_001-byte big.js -> not listed */ });
test('isTestFile', () => {
  for (const p of ['frontend/__tests__/a.ts','backend/tests/test_x.py','x/foo.spec.tsx','e2e/login.ts','backend/conftest.py']) expect(isTestFile(p)).toBe(true);
  for (const p of ['frontend/lib/api.ts','backend/services/testing_utils.py']) expect(isTestFile(p)).toBe(false);
});
test('parseFile fills path, lang, isTest', async () => {
  const f = await parseFile(FIXTURE, 'frontend/__tests__/api.test.ts');
  expect([f!.path, f!.lang, f!.isTest]).toEqual(['frontend/__tests__/api.test.ts','ts',true]);
  expect(await parseFile(FIXTURE, 'backend/requirements.txt')).toBeNull();
});
```

- [ ] **Step 2: Run, expect FAIL** — `npm test -w @zoomout/core -- scan`
- [ ] **Step 3: Implement the five functions and create the fixture.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `"feat(core): repo scan and parseFile with fixture repo"`

---

### Task 5: Import resolution (TS + Python)

**Files:**
- Create: `packages/core/src/resolve/typescript.ts`, `packages/core/src/resolve/python.ts`
- Test: `packages/core/test/resolve.test.ts`

**Interfaces:**
- Consumes: `ParsedFile`, `RawImport`, fixture.
- Produces: `type Resolver = (fromPath: string, imp: RawImport) => ResolvedImport[]` and
  - `createTsResolver(root: string, files: Set<string>): Promise<Resolver>`
  - `createPyResolver(root: string, files: Set<string>): Resolver`

**TS rules:** find the nearest `tsconfig.json` / `jsconfig.json` walking up from `fromPath` (read with a JSON-with-comments tolerant parser, e.g. `jsonc-parser`; follow `extends` only for relative paths); apply `compilerOptions.paths` (with `baseUrl`, default the config's dir) then relative specifiers. Candidate suffixes, in order: as-is, `.ts .tsx .js .jsx .mjs .cjs`, `/index` + each. Only paths in `files` count. Bare package specifiers → `[]`. Return one entry per local name (all to the same path).

**Python rules:** source roots = repo root plus every directory containing `pyproject.toml`, `setup.py`, `requirements.txt` or `main.py`. For `from X import n` try, per root, module `X.n` (file `X/n.py` or `X/n/__init__.py`), then module `X`. For `import X.Y` try `X/Y.py`, `X/Y/__init__.py`. Relative specifiers resolve from `fromPath`'s package. Names are `imported:local` or `name` (Task 3); `ResolvedImport.localName` is the local part. Unresolvable → omitted.

- [ ] **Step 1: Write the failing tests**

```ts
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
```

- [ ] **Step 2: Run, expect FAIL.** — `npm test -w @zoomout/core -- resolve`
- [ ] **Step 3: Implement both resolvers.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `"feat(core): TS and Python import resolution"`

---

### Task 6: Frontend → backend call matching

**Files:**
- Create: `packages/core/src/calls.ts`
- Test: `packages/core/test/calls.test.ts`

**Interfaces:**
- Consumes: `ParsedFile[]`, a `Resolver` per language (Task 5).
- Produces:
  - `routeTable(files: ParsedFile[], resolve: Resolver): { method: HttpMethod; path: string; file: string; handler: string }[]` — full path = include prefixes along the chain from the app + the router's own `prefix` + route path. Include `target` `x.router` resolves `x` through the including file's resolved imports; bare `router` means a router declared in the same file. Chains of any depth; a router included by nobody uses its own prefix only. Cycles are cut.
  - `matchCalls(files: ParsedFile[], resolve: Resolver): Edge[]` — one `Edge{kind:'call', exact:true, detail:'<METHOD> <route path>'}` per (calling file, route file, route) match, deduplicated.

**Matching rule:** split both paths on `/`. Segments match if equal, or the call segment is `:param`, or the route segment is `{…}`. Same segment count required. Method must match unless the call's method is `ANY`. If no route matches and the call path starts with `/api/`, retry once with `/api` removed (covers proxies that strip `/api`). Calls matching more than one route of the same method → no edge (ambiguous is not exact).

- [ ] **Step 1: Write the failing tests** (on the fixture, using `parseFile` + resolvers)

```ts
test('route table composes include + router prefixes', async () => {
  expect(routeTable(PARSED, RESOLVE)).toEqual(expect.arrayContaining([
    {method:'GET',path:'/api/items/{item_id}',file:'backend/routers/items.py',handler:'read_item'},
    {method:'POST',path:'/api/users',file:'backend/routers/users.py',handler:'create_user'}]));
});
test('fetch calls become exact call edges', async () => {
  expect(matchCalls(PARSED, RESOLVE)).toEqual([
    {from:'frontend/lib/api.ts',to:'backend/routers/items.py',kind:'call',exact:true,detail:'GET /api/items/{item_id}'},
    {from:'frontend/lib/api.ts',to:'backend/routers/users.py',kind:'call',exact:true,detail:'POST /api/users'}]);
});
test('unmatched and ambiguous calls give no edge', () => {
  // synthetic ParsedFiles: a call to /nothing/here, and a call ANY /x/:param against routes GET /x/{a} and GET /x/{b}
  expect(matchCalls(SYNTHETIC, RESOLVE_SYNTH)).toEqual([]);
});
test('/api prefix fallback', () => { /* call GET /api/ping, route GET /ping -> one edge */ });
```

Note the fixture's `@router.post("")` plus prefix `/users` plus include `/api` must produce `/api/users` (no trailing slash).

- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement `routeTable` and `matchCalls`.**
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** — `"feat(core): match frontend fetch calls to FastAPI routes"`

---

### Task 7: Index build + incremental update

**Files:**
- Create: `packages/core/src/indexer.ts`
- Test: `packages/core/test/indexer.test.ts`

**Interfaces:**
- Consumes: Tasks 4–6.
- Produces:
  - `buildIndex(root: string): Promise<StructureIndex>` — parse all listed files (concurrency 8), import edges (`kind:'import'`, one per (from,to) pair, deduplicated) + call edges.
  - `updateIndex(index: StructureIndex, changedPaths: string[]): Promise<StructureIndex>` — returns a new index: re-parse changed paths (deleted files removed), then recompute **all** edges (edge computation is cheap; parsing is not).

- [ ] **Step 1: Write the failing tests**

```ts
test('fixture index: files, import edges, call edges', async () => {
  const idx = await buildIndex(FIXTURE);
  expect(Object.keys(idx.files)).toHaveLength(14);   // all .ts/.tsx/.py in the fixture, .next excluded
  expect(idx.edges).toEqual(expect.arrayContaining([
    {from:'frontend/components/ItemCard.tsx',to:'frontend/lib/api.ts',kind:'import',exact:true},
    {from:'backend/routers/items.py',to:'backend/services/items.py',kind:'import',exact:true},
    {from:'frontend/lib/api.ts',to:'backend/routers/items.py',kind:'call',exact:true,detail:'GET /api/items/{item_id}'}]));
});
test('updateIndex picks up an edited file and a deleted file', async () => {
  // tmp copy; edit format.ts to add `export function shout(){}`, delete core/db.py
  // expect symbols of format.ts to include 'shout'; expect no file 'backend/core/db.py' and no edge to it
});
```

(Count check: the fixture has 5 TS/TSX files incl. the test and 9 `.py` files incl. the three `__init__.py`s and the test = 14. Fix the number if the fixture in Task 4 changed.)

- [ ] **Step 2–4:** FAIL → implement → PASS (`npm test -w @zoomout/core -- indexer`).
- [ ] **Step 5: Commit** — `"feat(core): buildIndex and updateIndex"`

---

### Task 8: `.codemap/` store and user-field guard

**Files:**
- Create: `packages/core/src/map/store.ts`, `packages/core/src/map/guard.ts`
- Test: `packages/core/test/map-store.test.ts`

**Interfaces:**
- Produces:
  - `loadMap(root: string): Promise<{ map: CodeMap; problems: MapProblem[] }>` — reads every `.codemap/boxes/*.json`. Problems (box skipped, others kept): invalid JSON; missing required field; `id` ≠ file name; unknown `parent`; a parent cycle (all boxes in the cycle are dropped). If `app` is missing, an empty map is returned with one problem.
  - `saveBox(root: string, box: Box): Promise<void>` — writes `.codemap/boxes/<id>.json`, 2-space JSON, keys in the order of the `Box` interface, trailing newline (stable diffs). Ids must match `/^[a-z0-9][a-z0-9-]*$/`; otherwise throw.
  - `deleteBox(root: string, id: string): Promise<void>`
  - `guardUserFields(before: CodeMap, after: CodeMap): { map: CodeMap; restored: string[] }` — for each box in `before`: if `name.setBy==='user'`, the `after` box's `name` is reset to `before`'s; same for `description`; every `files` entry with `setBy:'user'` must still be present in the same box (re-added if missing, and removed from any other box that took it); a user-set box deleted in `after` is restored. `restored` lists human-readable messages like `"app/payments: name restored"`. AI may add boxes and sub-boxes freely.

- [ ] **Step 1: Write the failing tests**

```ts
test('round trip: saveBox then loadMap', async () => { /* save app + area + module, load, deep-equal */ });
test('bad box files are reported, the rest still load', async () => {
  // write: app.json ok; broken.json "{"; orphan.json with parent "nope"; a.json/b.json parents pointing at each other
  const { map, problems } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
  expect(problems.map(p => p.file).sort()).toEqual(['a.json','b.json','broken.json','orphan.json']);
});
test('saveBox rejects unsafe ids', async () => { await expect(saveBox(TMP, {...BOX, id:'../evil'})).rejects.toThrow(); });
test('guard restores user name, description, file assignment and deleted user box', () => {
  const { map, restored } = guardUserFields(BEFORE, AFTER_AI_REFRESH);
  expect(map.boxes['payments'].name.value).toBe('Billing (mine)');
  expect(map.boxes['payments'].files).toContainEqual({pattern:'backend/services/stripe.py',setBy:'user'});
  expect(map.boxes['notifications']).toBeDefined();
  expect(restored).toHaveLength(3);
});
test('guard lets AI change ai-set fields and add sub-boxes', () => { /* unchanged ai edits survive, restored = [] */ });
```

- [ ] **Step 2–4:** FAIL → implement → PASS (`-- map-store`).
- [ ] **Step 5: Commit** — `"feat(core): codemap store and user-field guard"`

---

### Task 9: File assignment and views

**Files:**
- Create: `packages/core/src/map/assign.ts`, `packages/core/src/map/view.ts`
- Test: `packages/core/test/view.test.ts`

**Interfaces:**
- Consumes: `StructureIndex` (Task 7), `CodeMap` (Task 8), limits.
- Produces:
  - `assignFiles(map: CodeMap, index: StructureIndex): FileAssignment` — test files skipped. For each file, candidate boxes = boxes with an assignment matching it (exact path or `picomatch` glob). Winner: exact path over glob; then deepest box; then `setBy:'user'` over `ai`; then lexically smallest box id. No candidate → `unsorted[areaId]` where `areaId` is the area whose assigned files share the longest common directory prefix with the file (ties → smallest id); if there are no areas, `unsorted['app']`.
  - `buildView(map: CodeMap, index: StructureIndex, assignment: FileAssignment, boxId: string): View`
  - `buildFileView(index: StructureIndex, path: string): FileView` — symbols sorted by `startLine`, first `MAX_LISTED_SYMBOLS`, `more` = remainder.

**View rules:**
- Nodes: child boxes of `boxId` (kind `box`), files assigned directly to `boxId` (kind `file`, label = basename), and one `unsorted` node `unsorted:<boxId>` if `boxId` is an area with unsorted files.
- `fileCount` = non-test files in the subtree; `testCount` = distinct test files with an import edge into any file in the subtree.
- Flags: `needs-regrouping` on a box node if it has more than `MAX_CHILD_BOXES` child boxes, or no child boxes and more than `MAX_LEAF_FILES` files; `empty-user-box` if the box's name is `setBy:'user'` and `fileCount===0`.
- Edges: lift each index edge (non-test endpoints only) to the pair of nodes in this view containing its endpoints; drop if either endpoint is outside `boxId`'s subtree or both land on the same node; aggregate by (from,to,kind) with `weight` = count, `exact:true`. Inferred edges: for each box `B` in the subtree with `inferredEdges`, lift `B` and `to` the same way → `kind:'inferred'`, `exact:false`, `weight:1`.
- Nodes sorted: boxes (by name), then unsorted, then files (by path).

- [ ] **Step 1: Write the failing tests** — use a hand-written `CodeMap` over the fixture index:
  `app` → areas `frontend` (glob `frontend/**`) and `backend` (glob `backend/**`); `backend` → module `api` (glob `backend/routers/**`) and module `data` (files `backend/services/items.py`, `backend/core/db.py`); `data.inferredEdges = [{to:'api', label:'serves', setBy:'ai'}]`.

```ts
test('app view: two areas, call edge frontend->backend, exact', () => {
  const v = buildView(MAP, IDX, assignFiles(MAP, IDX), 'app');
  expect(v.nodes.map(n => n.id)).toEqual(['backend','frontend']);
  expect(v.edges).toContainEqual({from:'frontend',to:'backend',kind:'call',exact:true,weight:2});
});
test('backend view: modules, loose main.py, inferred edge marked as guess', () => {
  const v = buildView(MAP, IDX, assignFiles(MAP, IDX), 'backend');
  expect(v.nodes.map(n => [n.id, n.kind])).toEqual([['api','box'],['data','box'],['backend/main.py','file']]);
  expect(v.edges).toContainEqual({from:'data',to:'api',kind:'inferred',exact:false,weight:1});
  expect(v.edges).toContainEqual({from:'api',to:'data',kind:'import',exact:true,weight:1});
});
test('test counts and test files never become nodes', () => {
  const v = buildView(MAP, IDX, assignFiles(MAP, IDX), 'app');
  expect(v.nodes.find(n => n.id==='frontend')!.testCount).toBe(1);
  expect(v.nodes.find(n => n.id==='backend')!.testCount).toBe(1);
});
test('overlapping assignments: exact path beats glob, deeper beats shallower', () => { /* backend/services/items.py -> data, not backend */ });
test('unassigned file goes to unsorted of nearest area', () => { /* map without the backend glob -> backend/main.py in unsorted['backend'] when backend has explicit files */ });
test('needs-regrouping when a leaf holds more than 25 files; empty-user-box when user box has no files', () => { /* synthetic */ });
test('buildFileView caps at 15 symbols', () => { /* synthetic file with 20 symbols -> 15 + more:5 */ });
```

(`__init__.py` files are real files and count; adjust `fileCount` expectations accordingly if asserting them.)

- [ ] **Step 2–4:** FAIL → implement → PASS (`-- view`).
- [ ] **Step 5: Commit** — `"feat(core): file assignment and layered views"`

---

### Task 10: Structural diff and "what changed" notes

**Files:**
- Create: `packages/core/src/diff.ts`
- Test: `packages/core/test/diff.test.ts`

**Interfaces:**
- Produces:
  - `diffIndex(before: StructureIndex, after: StructureIndex): FileChange[]` — test files included (the extension decides what to show). Symbols are matched by `name`+`kind`; same key + different `hash` = changed. Sorted by path.
  - `diffEdges(before: Edge[], after: Edge[]): { added: Edge[]; removed: Edge[] }` — keyed by `from|to|kind|detail`.
  - `boxNote(changes: FileChange[], newImportsFromBoxes: string[]): string`

**`boxNote` format (exact):** parts in this order — `new file \`<basename>\`` per added file; `added \`<sym>\`` per added symbol; `changed \`<sym>\``; `removed \`<sym>\``; `deleted \`<basename>\`` per removed file; `new import from <BoxName>` per entry of `newImportsFromBoxes`. A symbol renders as `name()` for function/method and `name` for class; methods render as `Class.method()`. Symbols of an added/removed file are not listed separately. Join with `, `. If more than 3 parts: first 3 + `, +<n> more`. No parts → `""`.

- [ ] **Step 1: Write the failing tests**

```ts
test('diffIndex: added, removed, changed files and symbols', () => { /* two small synthetic indexes */ });
test('reformatting only (CRLF) is not a change', () => { /* hashes equal via LF normalisation -> [] */ });
test('boxNote matches the spec example', () => {
  expect(boxNote([{path:'backend/routers/items.py',status:'changed',symbolsAdded:[sym('rateLimit','function')],symbolsChanged:[sym('handler','function')],symbolsRemoved:[]}], ['Auth']))
    .toBe('added `rateLimit()`, changed `handler()`, new import from Auth');
});
test('boxNote caps at 3 parts', () => {
  expect(boxNote([{path:'a.ts',status:'changed',symbolsAdded:[sym('a','function'),sym('b','function'),sym('C','class'),sym('C.d','method')],symbolsChanged:[],symbolsRemoved:[]}], []))
    .toBe('added `a()`, added `b()`, added `C`, +1 more');
});
test('new and deleted files', () => {
  expect(boxNote([{path:'x/new.ts',status:'added',symbolsAdded:[sym('f','function')],symbolsChanged:[],symbolsRemoved:[]},{path:'x/old.py',status:'removed',symbolsAdded:[],symbolsChanged:[],symbolsRemoved:[]}], []))
    .toBe('new file `new.ts`, deleted `old.py`');
});
```

- [ ] **Step 2–4:** FAIL → implement → PASS (`-- diff`).
- [ ] **Step 5: Commit** — `"feat(core): structural diff and box notes"`

---

### Task 11: Summary for AI + CLI, verified on the real repo

**Files:**
- Create: `packages/core/src/summary.ts`, `packages/core/src/cli.ts`, `packages/core/src/index.ts` (re-exports every function above)
- Test: `packages/core/test/summary.test.ts`, `packages/core/test/cli.test.ts`

**Interfaces:**
- Produces (consumed by Plan 2's `/zoomout:map` skill):
  - `summarize(index: StructureIndex): string` — Markdown, sections in this order, each capped so the whole summary of a ~2,000-file repo stays under ~25k characters:
    1. `# Repo summary` + `Source files: <n> (+<m> test files)`
    2. `## Directories` — directories up to depth 4, each line `<dir>/ — <n> files — <up to 8 symbol names>`; a directory with fewer than 3 files is folded into its parent's count.
    3. `## Cross-directory imports` — top 40 `(<dirA>/ -> <dirB>/, count)` by count, directories at depth ≤ 3.
    4. `## HTTP routes` — `<METHOD> <path> -> <file>` (all).
    5. `## Frontend→backend calls` — `<caller file> -> <METHOD> <path>` (all matched).
    6. `## Entry points` — files named `main.py`, `app.py`, `page.tsx`/`layout.tsx` under an `app/` directory, `index.ts(x)` at a package root.
  - CLI `zoomout-core`:
    - `index <root>` → prints the `StructureIndex` JSON.
    - `summary <root>` → prints `summarize(...)`.
    - `view <root> [boxId=app]` → loads `.codemap/`, prints `{ view, problems }` JSON; with no `.codemap/`, prints an error and exits with code 2.
    - Never writes anything to `<root>`.

- [ ] **Step 1: Write the failing tests**

```ts
test('summary of the fixture has all sections and the matched calls', async () => {
  const s = summarize(await buildIndex(FIXTURE));
  for (const h of ['# Repo summary','## Directories','## Cross-directory imports','## HTTP routes','## Frontend→backend calls','## Entry points']) expect(s).toContain(h);
  expect(s).toContain('GET /api/items/{item_id} -> backend/routers/items.py');
  expect(s).toContain('frontend/lib/api.ts -> POST /api/users');
  expect(s).toContain('backend/main.py');
});
test('cli summary prints and writes nothing', async () => { /* spawn node dist/cli.js summary FIXTURE; exit 0; fixture dir listing unchanged */ });
test('cli view without .codemap exits 2', async () => { /* … */ });
```

- [ ] **Step 2–4:** FAIL → implement → PASS (`-- summary cli`).
- [ ] **Step 5: Real-repo check (read-only).** Run against the team repo (the success-test repo, spec §7) **without writing into it**:

```bash
npm run build -w @zoomout/core
node packages/core/dist/cli.js summary "D:/Work/Copilot_internal" > .codemap-check-summary.md
node packages/core/dist/cli.js index "D:/Work/Copilot_internal" > .codemap-check-index.json
```

Expected: both complete in under 60 s; the summary is under ~25k characters; source-file count ≈ 1,070 (+ ≈ 1,000 test files); `## HTTP routes` lists the FastAPI routes; `## Frontend→backend calls` is non-empty. Write the numbers (time, file count, routes, matched calls, unresolved-import rate if easy) into `docs/superpowers/plans/2026-12-10-zoomout-core-results.md`. If matched calls are near zero, record which fetch wrapper the frontend uses — that's the input for a follow-up fix, not a reason to block. Delete the two `.codemap-check-*` files (they contain company code structure and must never be committed).

- [ ] **Step 6: Commit** — `git add packages docs/superpowers/plans/2026-12-10-zoomout-core-results.md && git commit -m "feat(core): summary and CLI; real-repo check results"`

---

## Plan 2 and Plan 3 (written after this plan lands)

- **Plan 2 — the AI coding assistant plugin:** the plugin manifest (`plugin.json`); hooks (UserPromptSubmit / PostToolUse / Stop → `.codemap/.local/events.jsonl`); `/zoomout:map` and `/zoomout:map refresh` skills that run `zoomout-core summary`, have AI write box files, then run a guard script (`guardUserFields`); a regroup skill; optional Stop-hook description refresh (off by default, checks `stop_hook_active`). Starts by verifying exact hook field names against https://code.ai.com/docs/en/hooks.md.
- **Plan 3 — VS Code extension:** starts with the click-to-prompt feasibility spike; then the webview (React Flow + ELK), layered navigation, file watcher + `updateIndex`, git-operation detection, change view (badges, notes via `boxNote`, parent counts, diffs), turn list, Keep, inline rename, empty state.
