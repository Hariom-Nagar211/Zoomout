import { beforeAll, expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../src/indexer.js';
import { assignFiles } from '../src/map/assign.js';
import { buildView, buildFileView } from '../src/map/view.js';
import type { Box, CodeMap, CodeSymbol, ParsedFile, SetBy, StructureIndex } from '../src/types.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));

function box(id: string, parent: string | null, kind: Box['kind'], name: string, patterns: string[] = [], setBy: SetBy = 'ai', nameBy: SetBy = 'ai'): Box {
  return {
    id, parent, kind,
    name: { value: name, setBy: nameBy },
    description: { value: `${name} desc`, setBy: 'ai' },
    files: patterns.map((pattern) => ({ pattern, setBy })),
    inferredEdges: [],
  };
}
function mapOf(...boxes: Box[]): CodeMap {
  return { boxes: Object.fromEntries(boxes.map((b) => [b.id, b])) };
}
function fixtureMap(): CodeMap {
  const data = box('data', 'backend', 'module', 'Data', ['backend/services/items.py', 'backend/core/db.py']);
  data.inferredEdges = [{ to: 'api', label: 'serves', setBy: 'ai' }];
  return mapOf(
    box('app', null, 'app', 'App'),
    box('frontend', 'app', 'area', 'Frontend', ['frontend/**']),
    box('backend', 'app', 'area', 'Backend', ['backend/**']),
    box('api', 'backend', 'module', 'API', ['backend/routers/**']),
    data,
  );
}
function pf(path: string, over: Partial<ParsedFile> = {}): ParsedFile {
  return { path, lang: 'py', isTest: false, parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h', ...over };
}
function synthIndex(paths: string[], edges: StructureIndex['edges'] = [], tests: string[] = []): StructureIndex {
  return { root: '/x', files: Object.fromEntries(paths.map((p) => [p, pf(p, { isTest: tests.includes(p) })])), edges };
}

let IDX: StructureIndex;
beforeAll(async () => { IDX = await buildIndex(FIXTURE); });

test('app view: two areas, call edge frontend->backend, exact', () => {
  const v = buildView(fixtureMap(), IDX, assignFiles(fixtureMap(), IDX), 'app');
  expect(v.nodes.map((n) => n.id)).toEqual(['backend', 'frontend']);
  expect(v.edges).toContainEqual({ from: 'frontend', to: 'backend', kind: 'call', exact: true, weight: 2 });
});

test('backend view: modules, loose files, inferred edge marked as guess', () => {
  const m = fixtureMap();
  const v = buildView(m, IDX, assignFiles(m, IDX), 'backend');
  expect(v.nodes.map((n) => [n.id, n.kind])).toEqual([
    ['api', 'box'], ['data', 'box'],
    ['backend/core/__init__.py', 'file'], ['backend/main.py', 'file'], ['backend/services/__init__.py', 'file'],
  ]);
  expect(v.edges).toContainEqual({ from: 'data', to: 'api', kind: 'inferred', exact: false, weight: 1 });
  expect(v.edges).toContainEqual({ from: 'api', to: 'data', kind: 'import', exact: true, weight: 1 });
});

test('test counts and test files never become nodes', () => {
  const m = fixtureMap();
  const a = assignFiles(m, IDX);
  const v = buildView(m, IDX, a, 'app');
  expect(v.nodes.find((n) => n.id === 'frontend')!.testCount).toBe(1);
  expect(v.nodes.find((n) => n.id === 'backend')!.testCount).toBe(1);
  expect(Object.keys(a.byFile).some((p) => /test/.test(p))).toBe(false);
  const bv = buildView(m, IDX, a, 'backend');
  expect(bv.nodes.some((n) => n.id.includes('tests/'))).toBe(false);
});

test('overlapping assignments: exact path beats glob, deeper beats shallower', () => {
  const m = fixtureMap();
  const a = assignFiles(m, IDX);
  expect(a.byFile['backend/services/items.py']).toBe('data');
  expect(a.byFile['backend/routers/items.py']).toBe('api');
  expect(a.byFile['backend/main.py']).toBe('backend');
});

test('deeper box beats shallower box when both use globs', () => {
  const m = mapOf(
    box('app', null, 'app', 'App'),
    box('backend', 'app', 'area', 'Backend', ['backend/**']),
    box('api', 'backend', 'module', 'API', ['backend/**']),
  );
  expect(assignFiles(m, IDX).byFile['backend/main.py']).toBe('api');
});

test('exact path beats deeper glob', () => {
  const m = mapOf(
    box('app', null, 'app', 'App'),
    box('backend', 'app', 'area', 'Backend', ['backend/main.py']),
    box('api', 'backend', 'module', 'API', ['backend/**']),
  );
  expect(assignFiles(m, IDX).byFile['backend/main.py']).toBe('backend');
});

test('user beats ai at equal depth; lexical tiebreak otherwise', () => {
  const idx = synthIndex(['a/x.py']);
  const m1 = mapOf(
    box('app', null, 'app', 'App'),
    box('a1', 'app', 'area', 'A1', ['a/**'], 'ai'),
    box('a2', 'app', 'area', 'A2', ['a/**'], 'user'),
  );
  expect(assignFiles(m1, idx).byFile['a/x.py']).toBe('a2');
  const m2 = mapOf(
    box('app', null, 'app', 'App'),
    box('zeta', 'app', 'area', 'Z', ['a/**'], 'ai'),
    box('beta', 'app', 'area', 'B', ['a/**'], 'ai'),
  );
  expect(assignFiles(m2, idx).byFile['a/x.py']).toBe('beta');
});

test('dotfiles match globs', () => {
  const idx = synthIndex(['a/.hidden/x.py']);
  const m = mapOf(box('app', null, 'app', 'App'), box('a', 'app', 'area', 'A', ['a/**']));
  expect(assignFiles(m, idx).byFile['a/.hidden/x.py']).toBe('a');
});

test('unassigned file goes to unsorted of nearest area, counted in the area', () => {
  const m = mapOf(
    box('app', null, 'app', 'App'),
    box('frontend', 'app', 'area', 'Frontend', ['frontend/**']),
    box('backend', 'app', 'area', 'Backend', ['backend/routers/items.py']),
  );
  const a = assignFiles(m, IDX);
  expect(a.byFile['backend/main.py']).toBeUndefined();
  expect(a.unsorted['backend']).toContain('backend/main.py');
  expect(a.unsorted['backend']).toEqual([...a.unsorted['backend']].sort());
  const appView = buildView(m, IDX, a, 'app');
  const be = appView.nodes.find((n) => n.id === 'backend')!;
  // 1 assigned + unsorted: main, users, services/items, services/__init__, core/db, core/__init__, routers/__init__
  expect(be.fileCount).toBe(1 + a.unsorted['backend'].length);
  expect(be.fileCount).toBe(8);
  const bv = buildView(m, IDX, a, 'backend');
  const un = bv.nodes.find((n) => n.id === 'unsorted:backend')!;
  expect(un.kind).toBe('unsorted');
  expect(un.fileCount).toBe(7);
  expect(bv.nodes.map((n) => n.kind)).toEqual(['unsorted', 'file']);
  // unsorted files lift into the area for edges
  expect(buildView(m, IDX, a, 'app').edges).toContainEqual({ from: 'frontend', to: 'backend', kind: 'call', exact: true, weight: 2 });
});

test('no areas: unassigned files fall back to unsorted[app]', () => {
  const idx = synthIndex(['a.py', 'b.py']);
  const m = mapOf(box('app', null, 'app', 'App'));
  const a = assignFiles(m, idx);
  expect(a.unsorted).toEqual({ app: ['a.py', 'b.py'] });
  const v = buildView(m, idx, a, 'app');
  expect(v.nodes.map((n) => n.id)).toEqual(['unsorted:app']);
});

test('unknown boxId returns an empty view', () => {
  const m = fixtureMap();
  const v = buildView(m, IDX, assignFiles(m, IDX), 'nope');
  expect(v).toEqual({ boxId: 'nope', title: '', nodes: [], edges: [] });
});

test('needs-regrouping when a leaf holds more than 25 files; empty-user-box when user box has no files', () => {
  const paths = Array.from({ length: 26 }, (_, i) => `big/f${String(i).padStart(2, '0')}.py`);
  const idx = synthIndex(paths);
  const m = mapOf(
    box('app', null, 'app', 'App'),
    box('big', 'app', 'area', 'Big', ['big/**']),
    box('empty', 'app', 'area', 'Empty', [], 'ai', 'user'),
  );
  const v = buildView(m, idx, assignFiles(m, idx), 'app');
  expect(v.nodes.find((n) => n.id === 'big')!.flags).toEqual(['needs-regrouping']);
  expect(v.nodes.find((n) => n.id === 'empty')!.flags).toEqual(['empty-user-box']);
  const exactly25 = synthIndex(paths.slice(0, 25));
  expect(buildView(m, exactly25, assignFiles(m, exactly25), 'app').nodes.find((n) => n.id === 'big')!.flags).toEqual([]);
});

test('needs-regrouping when a box has more than 7 child boxes', () => {
  const kids = Array.from({ length: 8 }, (_, i) => box(`m${i}`, 'a', 'module', `M${i}`, [`a/m${i}/**`]));
  const m = mapOf(box('app', null, 'app', 'App'), box('a', 'app', 'area', 'A', ['a/**']), ...kids);
  const idx = synthIndex(['a/m0/x.py']);
  const v = buildView(m, idx, assignFiles(m, idx), 'app');
  expect(v.nodes.find((n) => n.id === 'a')!.flags).toEqual(['needs-regrouping']);
});

test('edges ignore unknown endpoints and test endpoints; inputs are not mutated', () => {
  const idx = synthIndex(['a/x.py', 'b/y.py'], [
    { from: 'a/x.py', to: 'b/y.py', kind: 'import', exact: true },
    { from: 'a/x.py', to: 'ghost.py', kind: 'import', exact: true },
  ]);
  const m = mapOf(
    box('app', null, 'app', 'App'),
    box('a', 'app', 'area', 'A', ['a/**']),
    box('b', 'app', 'area', 'B', ['b/**']),
  );
  const snapM = JSON.stringify(m), snapI = JSON.stringify(idx);
  const a = assignFiles(m, idx);
  const snapA = JSON.stringify(a);
  const v = buildView(m, idx, a, 'app');
  expect(v.edges).toEqual([{ from: 'a', to: 'b', kind: 'import', exact: true, weight: 1 }]);
  expect(JSON.stringify(m)).toBe(snapM);
  expect(JSON.stringify(idx)).toBe(snapI);
  expect(JSON.stringify(a)).toBe(snapA);
});

test('buildFileView caps at 15 symbols', () => {
  const symbols: CodeSymbol[] = Array.from({ length: 20 }, (_, i) => ({ name: `f${i}`, kind: 'function', startLine: 20 - i, endLine: 21 - i, hash: String(i) }));
  const idx: StructureIndex = { root: '/x', files: { 'a.py': pf('a.py', { symbols }) }, edges: [] };
  const fv = buildFileView(idx, 'a.py');
  expect(fv.symbols).toHaveLength(15);
  expect(fv.more).toBe(5);
  expect(fv.symbols[0].startLine).toBe(1);
  expect(buildFileView(idx, 'missing.py')).toEqual({ path: 'missing.py', symbols: [], more: 0 });
});

test('M2: empty-user-box flag uses full user-set detection (description, file, edge)', () => {
  const m = fixtureMap();
  const byDesc = box('d1', 'backend', 'module', 'D1', ['nothing/here/**']); byDesc.description = { value: 'mine', setBy: 'user' };
  const byFile = box('d2', 'backend', 'module', 'D2', ['nowhere/**'], 'user');
  const byEdge = box('d3', 'backend', 'module', 'D3', ['void/**']); byEdge.inferredEdges = [{ to: 'api', label: 'x', setBy: 'user' }];
  const plain = box('d4', 'backend', 'module', 'D4', ['empty/**']);
  for (const b of [byDesc, byFile, byEdge, plain]) m.boxes[b.id] = b;
  const v = buildView(m, IDX, assignFiles(m, IDX), 'backend');
  const flags = (id: string) => v.nodes.find((n) => n.id === id)!.flags;
  expect(flags('d1')).toContain('empty-user-box');
  expect(flags('d2')).toContain('empty-user-box');
  expect(flags('d3')).toContain('empty-user-box');
  expect(flags('d4')).not.toContain('empty-user-box');
});
