import { expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { listSourceFiles } from '../src/scan.js';
import { parseFile } from '../src/parse/index.js';
import { createTsResolver } from '../src/resolve/typescript.js';
import { createPyResolver } from '../src/resolve/python.js';
import { routeTable, matchCalls } from '../src/calls.js';
import type { Resolver } from '../src/resolve/typescript.js';
import type { ParsedFile, HttpMethod, RawImport, ResolvedImport } from '../src/types.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));
const LIST = await listSourceFiles(FIXTURE);
const FILES = new Set(LIST);
const tsR = await createTsResolver(FIXTURE, FILES);
const pyR = createPyResolver(FIXTURE, FILES);
const RESOLVE: Resolver = (from, imp) => (from.endsWith('.py') ? pyR(from, imp) : tsR(from, imp));
const PARSED = (await Promise.all(LIST.map((f) => parseFile(FIXTURE, f)))).filter((x): x is ParsedFile => !!x);

function pf(path: string, over: Partial<ParsedFile> = {}): ParsedFile {
  return { path, lang: path.endsWith('.py') ? 'py' : 'ts', isTest: false, parseError: false,
    symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h', ...over };
}
const route = (method: HttpMethod, path: string, routerVar: string, handler = 'h') => ({ method, path, routerVar, handler, line: 1 });
const call = (method: HttpMethod, path: string) => ({ method, path, line: 1 });
// synthetic resolver: map "from|specifier|name" -> path
const mapResolver = (m: Record<string, string>): Resolver => (from, imp: RawImport): ResolvedImport[] =>
  imp.names.flatMap((n) => {
    const local = n.includes(':') ? n.split(':')[1] : n;
    const p = m[`${from}|${imp.specifier}|${n}`] ?? m[`${from}|${imp.specifier}|*`];
    return p ? [{ localName: local, path: p }] : [];
  });
const NONE: Resolver = () => [];

test('route table composes include + router prefixes', () => {
  expect(routeTable(PARSED, RESOLVE)).toEqual(expect.arrayContaining([
    { method: 'GET', path: '/api/items/{item_id}', file: 'backend/routers/items.py', handler: 'read_item' },
    { method: 'POST', path: '/api/users', file: 'backend/routers/users.py', handler: 'create_user' }]));
});

test('fetch calls become exact call edges', () => {
  expect(matchCalls(PARSED, RESOLVE)).toEqual([
    { from: 'frontend/lib/api.ts', to: 'backend/routers/items.py', kind: 'call', exact: true, detail: 'GET /api/items/{item_id}' },
    { from: 'frontend/lib/api.ts', to: 'backend/routers/users.py', kind: 'call', exact: true, detail: 'POST /api/users' }]);
});

test('unmatched and ambiguous calls give no edge', () => {
  const files = [
    pf('b/r.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x/{a}', 'r'), route('GET', '/x/{b}', 'r')] }),
    pf('f.ts', { httpCalls: [call('GET', '/nothing/here'), call('ANY', '/x/:param')] })];
  expect(matchCalls(files, NONE)).toEqual([]);
});

test('/api prefix fallback', () => {
  const files = [pf('b/r.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/ping', 'r')] }),
    pf('f.ts', { httpCalls: [call('GET', '/api/ping')] })];
  expect(matchCalls(files, NONE)).toEqual([{ from: 'f.ts', to: 'b/r.py', kind: 'call', exact: true, detail: 'GET /ping' }]);
});

test('bare imported router (aliased) binds via imported name', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['router:rr'], line: 1 }], includes: [{ owner: 'app', target: 'rr', prefix: '/v1', line: 2 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '/a' }, { varName: 'other', prefix: '/o' }], routes: [route('GET', '/z', 'router'), route('GET', '/z', 'other')] })];
  const res = mapResolver({ 'b/main.py|r1|router:rr': 'b/r1.py' });
  expect(routeTable(files, res).map((r) => r.path).sort()).toEqual(['/o/z', '/v1/a/z']);
});

test('bare imported name that is not a RouterDecl in the resolved file is dropped', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['thing'], line: 1 }], includes: [{ owner: 'app', target: 'thing', prefix: '/v1', line: 2 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '/a' }], routes: [route('GET', '/z', 'router')] })];
  const res = mapResolver({ 'b/main.py|r1|thing': 'b/r1.py' });
  // the include could not bind, so the untargeted router may be mounted by it: dropped, never /a/z or /v1/a/z
  expect(routeTable(files, res).map((r) => r.path)).toEqual([]);
});

test('dotted import binding and nested chain', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'pkg.mid', names: ['*'], line: 1 }], includes: [{ owner: 'app', target: 'pkg.mid.router', prefix: '/api', line: 3 }] }),
    pf('b/pkg/mid.py', { imports: [{ specifier: 'sub', names: ['sub'], line: 1 }], routers: [{ varName: 'router', prefix: '/mid' }],
      includes: [{ owner: 'router', target: 'sub.router', prefix: '/s', line: 3 }] }),
    pf('b/pkg/sub.py', { routers: [{ varName: 'router', prefix: '/m' }], routes: [route('GET', '/q', 'router')] })];
  const res: Resolver = (from, imp) => imp.specifier === 'pkg.mid' ? [{ localName: 'pkg.mid', path: 'b/pkg/mid.py' }]
    : imp.specifier === 'sub' ? [{ localName: 'sub', path: 'b/pkg/sub.py' }] : [];
  expect(routeTable(files, res).map((r) => r.path)).toEqual(['/api/mid/s/m/q']);
});

test('unresolved prefix anywhere in the chain yields no route', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['router'], line: 1 }], includes: [{ owner: 'app', target: 'router', prefix: '', prefixUnresolved: true, line: 2 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '/a' }], routes: [route('GET', '/z', 'router')] }),
    pf('b/r2.py', { routers: [{ varName: 'router', prefix: '', prefixUnresolved: true }], routes: [route('GET', '/y', 'router')] })];
  expect(routeTable(files, mapResolver({ 'b/main.py|r1|router': 'b/r1.py' }))).toEqual([]);
});

test('multiple includes give one path each; cycles are cut; never throws', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['router'], line: 1 }],
      includes: [{ owner: 'app', target: 'router', prefix: '/a', line: 2 }, { owner: 'app', target: 'router', prefix: '/b', line: 3 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '' }], routes: [route('GET', '/z', 'router')],
      imports: [{ specifier: 'r2', names: ['router:rb'], line: 1 }], includes: [{ owner: 'router', target: 'rb', prefix: '/x', line: 2 }] }),
    pf('b/r2.py', { routers: [{ varName: 'router', prefix: '' }],
      imports: [{ specifier: 'r1', names: ['router:ra'], line: 1 }], includes: [{ owner: 'router', target: 'ra', prefix: '/y', line: 2 }] })];
  const t = routeTable(files, mapResolver({ 'b/main.py|r1|router': 'b/r1.py', 'b/r1.py|r2|router:rb': 'b/r2.py', 'b/r2.py|r1|router:ra': 'b/r1.py' }));
  expect(t.map((r) => r.path).sort()).toEqual(['/a/z', '/b/z']);
});

test('matches across files are ambiguous; ANY gives an edge per method on one path', () => {
  const two = [
    pf('b/a.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x', 'r')] }),
    pf('b/b.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x', 'r')] }),
    pf('f.ts', { httpCalls: [call('GET', '/x')] })];
  expect(matchCalls(two, NONE)).toEqual([]);
  const one = [
    pf('b/a.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x', 'r'), route('POST', '/x', 'r')] }),
    pf('f.ts', { httpCalls: [call('ANY', '/x')] })];
  expect(matchCalls(one, NONE).map((e) => e.detail)).toEqual(['GET /x', 'POST /x']);
});

test('aggregator: router including router nests by owner', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'api', names: ['api_router'], line: 1 }], includes: [{ owner: 'app', target: 'api_router', prefix: '/api', line: 2 }] }),
    pf('b/api.py', { imports: [{ specifier: 'items', names: ['items'], line: 1 }], routers: [{ varName: 'api_router', prefix: '/v1' }],
      includes: [{ owner: 'api_router', target: 'items.router', prefix: '/x', line: 3 }] }),
    pf('b/items.py', { routers: [{ varName: 'router', prefix: '/items' }], routes: [route('GET', '/{id}', 'router')] })];
  const res = mapResolver({ 'b/main.py|api|api_router': 'b/api.py', 'b/api.py|items|items': 'b/items.py' });
  expect(routeTable(files, res).map((r) => r.path)).toEqual(['/api/v1/x/items/{id}']);
});

test('mixed file: app root and an included APIRouter in the same file', () => {
  const files = [pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }, { varName: 'r', prefix: '/r' }],
    routes: [route('GET', '/a', 'r'), route('GET', '/b', 'app')],
    includes: [{ owner: 'app', target: 'r', prefix: '', line: 5 }] })];
  expect(routeTable(files, NONE).map((r) => r.path).sort()).toEqual(['/b', '/r/a']);
});

test('include without owner is dropped (no route rather than a guessed one)', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['router'], line: 1 }], includes: [{ target: 'router', prefix: '/a', line: 2 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '/p' }], routes: [route('GET', '/z', 'router')] })];
  expect(routeTable(files, mapResolver({ 'b/main.py|r1|router': 'b/r1.py' }))).toEqual([]);
});

test('I1: route on an imported router uses that router chain; unbound import is dropped', () => {
  const files = [
    pf('b/base.py', { routers: [{ varName: 'router', prefix: '/items' }] }),
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'base', names: ['router'], line: 1 }], includes: [{ owner: 'app', target: 'router', prefix: '/api', line: 2 }] }),
    pf('b/ep.py', { imports: [{ specifier: 'base', names: ['router'], line: 1 }], routes: [route('GET', '/{id}', 'router', 'get')] }),
    pf('b/lost.py', { imports: [{ specifier: 'nowhere', names: ['router'], line: 1 }], routes: [route('GET', '/lost', 'router')] }),
    pf('f.ts', { httpCalls: [call('GET', '/api/health'), call('GET', '/api/items/:param')] })];
  const res = mapResolver({ 'b/main.py|base|router': 'b/base.py', 'b/ep.py|base|router': 'b/base.py' });
  expect(routeTable(files, res).map((r) => r.path)).toEqual(['/api/items/{id}']);
  expect(matchCalls(files, res).map((e) => e.detail)).toEqual(['GET /api/items/{id}']);
});

test('I2: cycle cutting is independent of file order', () => {
  const main = pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], imports: [{ specifier: 'r1', names: ['router'], line: 1 }], includes: [{ owner: 'app', target: 'router', prefix: '/a', line: 2 }] });
  const r1 = pf('b/r1.py', { routers: [{ varName: 'router', prefix: '' }], routes: [route('GET', '/z', 'router')],
    imports: [{ specifier: 'r2', names: ['router:rb'], line: 1 }], includes: [{ owner: 'router', target: 'rb', prefix: '/x', line: 2 }] });
  const r2 = pf('b/r2.py', { routers: [{ varName: 'router', prefix: '' }], routes: [route('GET', '/w', 'router')],
    imports: [{ specifier: 'r1', names: ['router:ra'], line: 1 }], includes: [{ owner: 'router', target: 'ra', prefix: '/y', line: 2 }] });
  const res = mapResolver({ 'b/main.py|r1|router': 'b/r1.py', 'b/r1.py|r2|router:rb': 'b/r2.py', 'b/r2.py|r1|router:ra': 'b/r1.py' });
  const a = routeTable([main, r1, r2], res).map((r) => r.path).sort();
  const b = routeTable([main, r2, r1], res).map((r) => r.path).sort();
  expect(b).toEqual(a);
  expect(a).toEqual(['/a/x/w', '/a/z']);
});

test('I3: ANY across different route paths gives no edge', () => {
  const files = [
    pf('b/a.py', { routers: [{ varName: 'r', prefix: '/items' }], routes: [route('GET', '/{id}', 'r'), route('POST', '/search', 'r')] }),
    pf('f.ts', { httpCalls: [call('ANY', '/items/:param')] })];
  expect(matchCalls(files, NONE)).toEqual([]);
});

test('I5: test files contribute no routes and no calls', () => {
  const real = pf('b/r.py', { routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x', 'r')] });
  const dup = pf('b/tests/t.py', { isTest: true, routers: [{ varName: 'r', prefix: '' }], routes: [route('GET', '/x', 'r')] });
  const files = [real, dup, pf('f.ts', { httpCalls: [call('GET', '/x')] }), pf('f.test.ts', { isTest: true, httpCalls: [call('GET', '/x')] })];
  expect(matchCalls(files, NONE)).toEqual([{ from: 'f.ts', to: 'b/r.py', kind: 'call', exact: true, detail: 'GET /x' }]);
});

test('C2a: route on a router that is neither declared nor imported is dropped', () => {
  const files = [pf('b/x.py', { routes: [route('GET', '/ghost', 'mystery')] })];
  expect(routeTable(files, NONE)).toEqual([]);
});

test('C2b: loop-included routers (include cannot bind) get no guessed root prefix; real app stays root', async () => {
  const { extractPy } = await import('../src/parse/python.js');
  const main = await extractPy('app = FastAPI()\nfor r in [items.router, users.router]:\n    app.include_router(r, prefix="/api/v1")\n@app.get("/health")\ndef health(): ...\n');
  expect(main.routers).toEqual([{ varName: 'app', prefix: '', app: true }]);
  const files = [
    pf('b/main.py', { routers: main.routers, includes: main.includes, routes: main.routes }),
    pf('b/items.py', { routers: [{ varName: 'router', prefix: '/items' }], routes: [route('GET', '/{id}', 'router')] }),
    pf('b/users.py', { routers: [{ varName: 'router', prefix: '/users' }], routes: [route('GET', '/', 'router')] })];
  expect(routeTable(files, NONE).map((r) => r.path)).toEqual(['/health']);
});

test('C2b: an unmounted router is at the root only when every include in the repo bound', () => {
  const files = [
    pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }], includes: [{ owner: 'app', target: 'a', prefix: '/p', line: 1 }] }),
    pf('b/lonely.py', { routers: [{ varName: 'router', prefix: '/l' }], routes: [route('GET', '/z', 'router')] })];
  // include target 'a' is not bound anywhere -> lonely router may be what it mounts
  expect(routeTable(files, NONE)).toEqual([]);
  const ok = [pf('b/main.py', { routers: [{ varName: 'app', prefix: '', app: true }] }), files[1]];
  expect(routeTable(ok, NONE).map((r) => r.path)).toEqual(['/l/z']);
});

test('C2c: include owner that is not a known router or FastAPI app is dropped', () => {
  const files = [
    pf('b/main.py', { imports: [{ specifier: 'r1', names: ['router'], line: 1 }], includes: [{ owner: 'imported_app', target: 'router', prefix: '/a', line: 2 }] }),
    pf('b/r1.py', { routers: [{ varName: 'router', prefix: '/p' }], routes: [route('GET', '/z', 'router')] })];
  expect(routeTable(files, mapResolver({ 'b/main.py|r1|router': 'b/r1.py' }))).toEqual([]);
});
