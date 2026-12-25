import { expect, test } from 'vitest';
import { boxNote, diffEdges, diffIndex, noteParts } from '../src/diff.js';
import type { CodeSymbol, Edge, ParsedFile, StructureIndex } from '../src/types.js';

function sym(name: string, kind: CodeSymbol['kind'], hash = 'h', startLine = 1): CodeSymbol {
  return { name, kind, startLine, endLine: startLine + 1, hash };
}
function pf(path: string, symbols: CodeSymbol[], isTest = false): ParsedFile {
  return { path, lang: 'ts', isTest, parseError: false, symbols, imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h' };
}
function idx(files: ParsedFile[], edges: Edge[] = []): StructureIndex {
  return { root: '/r', files: Object.fromEntries(files.map((f) => [f.path, f])), edges };
}
const edge = (from: string, to: string, detail?: string): Edge => ({ from, to, kind: 'import', exact: true, ...(detail === undefined ? {} : { detail }) });

test('diffIndex: added, removed, changed files and symbols', () => {
  const before = idx([
    pf('b.ts', [sym('keep', 'function', 'k'), sym('mod', 'function', 'old', 3), sym('gone', 'function', 'g', 6)]),
    pf('old.ts', [sym('x', 'function')]),
    pf('same.ts', [sym('s', 'function')]),
  ]);
  const after = idx([
    pf('b.ts', [sym('keep', 'function', 'k'), sym('mod', 'function', 'new', 3), sym('fresh', 'class', 'f', 9)]),
    pf('a_new.ts', [sym('n', 'function')]),
    pf('same.ts', [sym('s', 'function')]),
  ]);
  const out = diffIndex(before, after);
  expect(out.map((c) => [c.path, c.status])).toEqual([['a_new.ts', 'added'], ['b.ts', 'changed'], ['old.ts', 'removed']]);
  const b = out[1];
  expect(b.symbolsAdded.map((s) => s.name)).toEqual(['fresh']);
  expect(b.symbolsChanged.map((s) => s.name)).toEqual(['mod']);
  expect(b.symbolsRemoved.map((s) => s.name)).toEqual(['gone']);
  expect(out[0].symbolsAdded.map((s) => s.name)).toEqual(['n']);
  expect(out[2].symbolsRemoved.map((s) => s.name)).toEqual(['x']);
});

test('reformatting only (CRLF) is not a change', () => {
  const a = idx([pf('a.ts', [sym('f', 'function', 'same', 1)])]);
  const b = idx([pf('a.ts', [sym('f', 'function', 'same', 10)])]);
  expect(diffIndex(a, b)).toEqual([]);
});

test('duplicate keys are matched as a multiset (only second C.x changes)', () => {
  const before = idx([pf('a.ts', [sym('C.x', 'method', 'g', 1), sym('C.x', 'method', 's1', 5)])]);
  const after = idx([pf('a.ts', [sym('C.x', 'method', 'g', 1), sym('C.x', 'method', 's2', 5)])]);
  const out = diffIndex(before, after);
  expect(out).toHaveLength(1);
  expect(out[0].symbolsChanged.map((s) => s.startLine)).toEqual([5]);
  expect(out[0].symbolsAdded).toEqual([]);
  expect(out[0].symbolsRemoved).toEqual([]);
});

test('diffIndex does not mutate inputs and diffs test files', () => {
  const before = idx([pf('t.test.ts', [sym('a', 'function', '1')], true)]);
  const after = idx([pf('t.test.ts', [sym('a', 'function', '2')], true)]);
  const snap = JSON.stringify([before, after]);
  expect(diffIndex(before, after)[0].symbolsChanged).toHaveLength(1);
  expect(JSON.stringify([before, after])).toBe(snap);
});

test('diffEdges: added and removed, missing detail equals empty', () => {
  const before = [edge('a', 'b'), edge('a', 'c'), edge('r', 's', 'GET /x')];
  const after = [{ ...edge('a', 'b'), detail: '' }, edge('a', 'd'), edge('r', 's', 'GET /x')];
  const d = diffEdges(before, after);
  expect(d.added).toEqual([edge('a', 'd')]);
  expect(d.removed).toEqual([edge('a', 'c')]);
  expect(diffEdges(before, before)).toEqual({ added: [], removed: [] });
});

test('boxNote matches the spec example', () => {
  expect(boxNote([{ path: 'backend/routers/items.py', status: 'changed', symbolsAdded: [sym('rateLimit', 'function')], symbolsChanged: [sym('handler', 'function')], symbolsRemoved: [] }], ['Auth']))
    .toBe('added `rateLimit()`, changed `handler()`, new import from Auth');
});

test('boxNote caps at 3 parts', () => {
  expect(boxNote([{ path: 'a.ts', status: 'changed', symbolsAdded: [sym('a', 'function'), sym('b', 'function'), sym('C', 'class'), sym('C.d', 'method')], symbolsChanged: [], symbolsRemoved: [] }], []))
    .toBe('added `a()`, added `b()`, added `C`, +1 more');
});

test('new and deleted files', () => {
  expect(boxNote([{ path: 'x/new.ts', status: 'added', symbolsAdded: [sym('f', 'function')], symbolsChanged: [], symbolsRemoved: [] }, { path: 'x/old.py', status: 'removed', symbolsAdded: [], symbolsChanged: [], symbolsRemoved: [] }], []))
    .toBe('new file `new.ts`, deleted `old.py`');
});

test('boxNote with only new imports, removed symbol, method rendering, and empty', () => {
  expect(boxNote([], ['Auth', 'Db'])).toBe('new import from Auth, new import from Db');
  expect(boxNote([{ path: 'a.ts', status: 'changed', symbolsAdded: [], symbolsChanged: [], symbolsRemoved: [sym('C.m', 'method')] }], []))
    .toBe('removed `C.m()`');
  expect(boxNote([], [])).toBe('');
});

test('I2: an import-only change (no symbol change) is one changed entry with empty lists', () => {
  const a = idx([{ ...pf('a.ts', [sym('f', 'function', 'same')]), contentHash: 'v1' }]);
  const b = idx([{ ...pf('a.ts', [sym('f', 'function', 'same')]), contentHash: 'v2' }]);
  expect(diffIndex(a, b)).toEqual([{ path: 'a.ts', status: 'changed', symbolsAdded: [], symbolsChanged: [], symbolsRemoved: [] }]);
});

test('I2: editing a forwardRef component shows up as a changed function', async () => {
  const { parseFile } = await import('../src/parse/index.js');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'zo-diff-'));
  try {
    const parse = async (body: string) => {
      writeFileSync(join(dir, 'Button.tsx'), `import React from 'react';\nexport const Button = React.forwardRef((props, ref) => {\n  return <button ref={ref}>${body}</button>;\n});\n`);
      return (await parseFile(dir, 'Button.tsx'))!;
    };
    const before = idx([await parse('one')]);
    const after = idx([await parse('two')]);
    const out = diffIndex(before, after);
    expect(out).toHaveLength(1);
    expect(boxNote(out, [])).toContain('changed `Button()`');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('I2: contentHash is computed after CRLF normalisation', async () => {
  const { parseFile } = await import('../src/parse/index.js');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'zo-crlf-'));
  try {
    writeFileSync(join(dir, 'a.ts'), 'export function f(){}\n');
    const lf = (await parseFile(dir, 'a.ts'))!.contentHash;
    writeFileSync(join(dir, 'a.ts'), 'export function f(){}\r\n');
    expect((await parseFile(dir, 'a.ts'))!.contentHash).toBe(lf);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('noteParts gives every part, uncut', () => {
  const c = { path: 'a.ts', status: 'changed' as const, symbolsAdded: ['a', 'b', 'c', 'd'].map((n) => sym(n, 'function')), symbolsRemoved: [], symbolsChanged: [] };
  expect(noteParts([c], ['Billing'])).toEqual(['added `a()`', 'added `b()`', 'added `c()`', 'added `d()`', 'new import from Billing']);
  expect(boxNote([c], ['Billing'])).toBe('added `a()`, added `b()`, added `c()`, +2 more');
});
