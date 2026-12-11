import { expect, test } from 'vitest';
import { assignFiles } from '../src/map/assign.js';
import { boxFingerprints, mergeFingerprints, outdatedBoxes } from '../src/fingerprint.js';
import type { Box, CodeMap, ParsedFile, StructureIndex } from '../src/types.js';

function box(id: string, parent: string | null, kind: Box['kind'], patterns: string[] = []): Box {
  return {
    id, parent, kind,
    name: { value: id, setBy: 'ai' }, description: { value: '', setBy: 'ai' },
    files: patterns.map((pattern) => ({ pattern, setBy: 'ai' as const })), inferredEdges: [],
  };
}
const map: CodeMap = { boxes: Object.fromEntries([
  box('app', null, 'app'),
  box('frontend', 'app', 'area', ['frontend/**']),
  box('backend', 'app', 'area', ['backend/**']),
  box('api', 'backend', 'module', ['backend/routers/**']),
  box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
].map((b) => [b.id, b])) };

const pf = (path: string, hash: string, isTest = false): ParsedFile => ({
  path, lang: 'py', isTest, parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: hash,
});
function index(over: Record<string, string> = {}): StructureIndex {
  const paths = [
    'frontend/page.ts', 'backend/main.py', 'backend/core/db.py', 'backend/core/util.py',
    'backend/routers/a.py', 'backend/routers/b.py', 'backend/routers/c.py', 'backend/routers/d.py',
    'backend/services/s.py', 'middleware.ts',
  ];
  const files = Object.fromEntries(paths.map((p) => [p, pf(p, over[p] ?? `h-${p}`)]));
  files['backend/tests/test_a.py'] = pf('backend/tests/test_a.py', 'x', true);
  return { root: '/x', files, edges: [] };
}
const fp = (i: StructureIndex) => boxFingerprints(map, i, assignFiles(map, i));

test('subtree coverage, tests excluded, unsorted included', () => {
  const f = fp(index());
  expect(Object.keys(f.api)).toEqual(['backend/routers/a.py', 'backend/routers/b.py', 'backend/routers/c.py', 'backend/routers/d.py']);
  expect(Object.keys(f.backend)).toEqual([
    'backend/core/db.py', 'backend/core/util.py', 'backend/main.py', 'backend/routers/a.py', 'backend/routers/b.py',
    'backend/routers/c.py', 'backend/routers/d.py', 'backend/services/s.py',
  ]);
  expect(f.backend['backend/core/util.py']).toBe('h-backend/core/util.py');
  expect(f.backend['backend/tests/test_a.py']).toBeUndefined();
  expect(f.app['middleware.ts']).toBe('h-middleware.ts');
  expect(f.frontend['middleware.ts']).toBeUndefined();
  expect(f.api['backend/routers/a.py']).toBe('h-backend/routers/a.py');
});

test('1 of 4 changed is not outdated, 2 of 4 is', () => {
  const before = fp(index());
  expect(outdatedBoxes(before, fp(index({ 'backend/routers/a.py': 'new' })))).not.toContain('api');
  const two = outdatedBoxes(before, fp(index({ 'backend/routers/a.py': 'n', 'backend/routers/b.py': 'n' })));
  expect(two).toContain('api');
});

test('adding a file to an empty box is outdated', () => {
  const b: Record<string, Record<string, string>> = { x: {} };
  expect(outdatedBoxes(b, { x: { 'a.ts': 'h' } })).toEqual(['x']);
  expect(outdatedBoxes(b, { x: {} })).toEqual([]);
});

test('box absent from before is not listed; output sorted; removed files count', () => {
  const before = { z: { a: '1' }, b: { a: '1' }, c: { a: '1', b: '1' } };
  const now = { z: { }, b: { }, c: { a: '1', b: '1' }, fresh: { a: '1' } };
  expect(outdatedBoxes(before, now)).toEqual(['b', 'z']);
});

test('mergeFingerprints keeps old entries, recomputes new boxes and changed descriptions, drops removed boxes', () => {
  const withDesc = (m: CodeMap, id: string, value: string): CodeMap => {
    const out = structuredClone(m);
    out.boxes[id].description = { value, setBy: 'ai' };
    return out;
  };
  const before = withDesc(map, 'frontend', 'old');
  const after = structuredClone(withDesc(before, 'api', 'rewritten'));
  delete after.boxes.data;
  after.boxes.extra = box('extra', 'backend', 'module');
  const previous = { app: { a: '1' }, frontend: { f: '1' }, backend: { b: '1' }, api: { r: '1' }, data: { d: '1' } };
  const fresh = { app: { a: '2' }, frontend: { f: '2' }, backend: { b: '2' }, api: { r: '2' }, extra: { e: '2' } };
  expect(mergeFingerprints(previous, fresh, before, after)).toEqual({
    app: { a: '1' }, frontend: { f: '1' }, backend: { b: '1' }, api: { r: '2' }, extra: { e: '2' },
  });
  // a box with no previous entry is recomputed too
  expect(mergeFingerprints({}, fresh, before, after)).toEqual(fresh);
});
