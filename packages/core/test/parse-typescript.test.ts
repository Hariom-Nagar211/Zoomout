import { expect, test } from 'vitest';
import { extractTs, normalizeCallPath } from '../src/parse/typescript.js';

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
test('normalizeCallPath', () => {
  expect(normalizeCallPath('${BASE}/a/${id}/?q=1#h')).toBe('/a/:param');
  expect(normalizeCallPath('/')).toBe('/');
  expect(normalizeCallPath('http://x/y')).toBeNull();
});
test('nasty half-written inputs never throw and report parseError', async () => {
  for (const src of [`import * as from './x'`, `const a = '/x' + ;`, `fetch('/a', { method: })`, `export * from`, `require(`]) {
    const r = await extractTs(src, 'ts');
    expect(r.parseError, src).toBe(true);
  }
});

test('I2: top-level const = call / tagged template is a function symbol; require is not', async () => {
  const r = await extractTs("const A = React.forwardRef(() => null);\nexport const B = memo(() => null);\nconst C = styled.div`color: red;`;\nconst D = require('./d');\nconst E = 5;\n", 'ts');
  expect(r.symbols.map(s => [s.name, s.kind])).toEqual([['A','function'],['B','function'],['C','function']]);
});

test('M1: http call detection needs a real client, not a substring', async () => {
  const none = await extractTs("capitalize('/items');\nmap.get('/users');\ncache.delete('/x');\ngetApiThing('/y');\nobj.fetch('/z');\nthis.store.post('/w');\n", 'ts');
  expect(none.httpCalls).toEqual([]);
  const yes = await extractTs("fetch('/api/x');\naxios.get('/x');\napiClient.post('/x');\naxios.create({}).put('/p');\ngetClient().patch('/q');\nthis.http.delete('/d');\n", 'ts');
  expect(yes.httpCalls.map(c => [c.method, c.path])).toEqual([['ANY','/api/x'],['GET','/x'],['POST','/x'],['PUT','/p'],['PATCH','/q'],['DELETE','/d']]);
});

test('awaited calls with type arguments are detected', async () => {
  // The grammar parses `await api.get<T>(...)` as a call whose function is `await api.get`.
  const src = [
    "const a = await api.get<Product[]>('/api/products');",
    "const b = await axios.post<Order>('/api/orders', body);",
    "const c = await fetchJson<User>('/api/me');",
    "const d = await cache.get<Item>('/not-http');",
  ].join('\n');
  const r = await extractTs(src, 'ts');
  expect(r.httpCalls.map(c => `${c.method} ${c.path}`)).toEqual(['GET /api/products', 'POST /api/orders', 'ANY /api/me']);
});

test('I2b: const = import(...) is not a function symbol', async () => {
  const r = await extractTs("const m = import('./m');\nconst n = memo(() => null);\n", 'ts');
  expect(r.symbols.map(s => s.name)).toEqual(['n']);
});

test('M1b: wrapper functions and receivers by camelCase segment', async () => {
  const src = [
    "apiCall('/items/' + id);", "request(`${BASE}/users`);", "apiCall('/p', { method: 'POST' });",
    "apiFetch('/a');", "fetchJson('/b');", "httpGet('/c');", "callApi('/d');", "useFetch('/e');", "$fetch('/f');",
    "capitalize('/items');", "prefetchData('/g');", "refresh('/h');",
    "map.get('/users');", "client.cache.get('/k');", "redisClient.get('/r');", "sessionStore.get('/s');",
    "instance.get('/i1');", "API.get('/i2');", "window.fetch('/w');", "myApi.delete('/m');"].join('\n');
  const r = await extractTs(src, 'ts');
  expect(r.httpCalls.map(c => `${c.method} ${c.path}`)).toEqual([
    'ANY /items/:param', 'ANY /users', 'POST /p', 'ANY /a', 'ANY /b', 'ANY /c', 'ANY /d', 'ANY /e', 'ANY /f',
    'GET /i1', 'GET /i2', 'ANY /w', 'DELETE /m']);
});
