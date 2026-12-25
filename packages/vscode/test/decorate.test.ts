import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildView } from '@zoomout/core';
import type { CodeSymbol, View } from '@zoomout/core';
import { MapModel } from '../src/model.js';
import type { Snapshot } from '../src/model.js';
import { decorateFile, decorateView, nodeFor } from '../src/decorate.js';
import type { Highlights, Owner, TurnEdge, TurnFileChange, TurnRecord } from '../src/turns.js';
import { edgeKey } from '../src/protocol.js';
import { cleanDirs, makeMiniApp } from './helpers.js';

const dirs: string[] = [];
let snap: Snapshot;
beforeAll(async () => { snap = (await MapModel.load(await makeMiniApp("zoomout-deco-", dirs))).snapshot; });
afterAll(() => cleanDirs(dirs));

const view = (id: string): View => buildView(snap.map, snap.index, snap.assignment, id);
const sym = (name: string, kind: CodeSymbol['kind'] = 'function'): CodeSymbol => ({ name, kind, startLine: 1, endLine: 2, hash: name });
const API: Owner = { chain: ['api', 'backend', 'app'], loose: false };
const DATA: Owner = { chain: ['data', 'backend', 'app'], loose: false };
const BACKEND_LOOSE: Owner = { chain: ['backend', 'app'], loose: true };
const BACKEND: Owner = { chain: ['backend', 'app'], loose: false };
const ITEMS = 'backend/routers/items.py';
const USERS = 'backend/routers/users.py';
const SVC = 'backend/services/items.py';

const changed = (path: string, owner: Owner | null, added: CodeSymbol[] = [], extra: Partial<TurnFileChange> = {}): TurnFileChange =>
  ({ path, status: 'changed', symbolsAdded: added, symbolsRemoved: [], symbolsChanged: [], owner, baseline: 'b', parseError: false, kind: 'code', ...extra });
const turn = (n: number, files: TurnFileChange[], edgesAdded: TurnEdge[] = [], edgesRemoved: TurnEdge[] = []): TurnRecord =>
  ({ turn: n, session: 's', prompt: 'p', message: 'm', startedAt: 'a', endedAt: 'b', files, edgesAdded, edgesRemoved });
const hl = (turns: TurnRecord[], outside: Highlights['outside'] = {}): Highlights => ({ v: 1, turns, outside });
const edge = (from: string, fo: Owner, to: string, tOwner: Owner, kind: 'import' | 'call' = 'import'): TurnEdge =>
  ({ from, to, kind, exact: true, fromOwner: fo, toOwner: tOwner });
/** The tests and other files that exist in these tests. */
const EXTRA = new Set(['backend/tests/test_items.py', 'backend/routers/page.css', 'package.json', 'new.yml', 'backend/pyproject.toml']);
const isExtra = (p: string): boolean => EXTRA.has(p);
const NONE = { turn: null, outdated: [] as string[], isExtra, isGone: () => false };

describe('decorateView', () => {
  it('module change shows on the area and the module', () => {
    const h = hl([turn(3, [changed(ITEMS, API, [sym('ping')])])]);
    const app = decorateView(view('app'), snap.map, h, NONE);
    expect(app.nodes.backend).toMatchObject({ badge: '~', changesInside: 1, turns: [3] });
    expect(app.nodes.backend.note).toContain('added `ping()`');
    const backend = decorateView(view('backend'), snap.map, h, NONE);
    expect(backend.nodes.api).toMatchObject({ badge: '~', changesInside: 1 });
    expect(backend.nodes.data).toBeUndefined();
  });

  it('added file in the open box gets plus', () => {
    const add: TurnFileChange = { ...changed(USERS, API, [sym('a')]), status: 'added', baseline: null };
    const d = decorateView(view('api'), snap.map, hl([turn(1, [add])]), NONE);
    expect(d.nodes[USERS]).toMatchObject({ badge: '+', changesInside: 0, turns: [1] });
    expect(d.nodes[USERS].note).toBe('new file `users.py`');
  });

  it('box of only new files that is all of its files gets plus', () => {
    const files = ['backend/routers/__init__.py', ITEMS, USERS].map((p) => ({ ...changed(p, API), status: 'added' as const, baseline: null }));
    const d = decorateView(view('backend'), snap.map, hl([turn(1, files)]), NONE);
    expect(d.nodes.api.badge).toBe('+');
  });

  it('removed file becomes a ghost', () => {
    const gone: TurnFileChange = { ...changed('backend/routers/old.py', API), status: 'removed', symbolsRemoved: [sym('x')] };
    const d = decorateView(view('api'), snap.map, hl([turn(2, [gone])]), NONE);
    expect(d.ghosts).toHaveLength(1);
    expect(d.ghosts[0]).toMatchObject({ id: 'backend/routers/old.py', kind: 'file', label: 'old.py' });
    expect(d.nodes['backend/routers/old.py'].badge).toBe('-');
    const up = decorateView(view('backend'), snap.map, hl([turn(2, [gone])]), NONE);
    expect(up.ghosts).toEqual([]);
    expect(up.nodes.api.badge).toBe('~');
  });

  it('edited file with no symbol change still badges', () => {
    const d = decorateView(view('api'), snap.map, hl([turn(1, [changed(ITEMS, API)])]), NONE);
    expect(d.nodes[ITEMS]).toMatchObject({ badge: '~', note: 'edited' });
    const two = decorateView(view('backend'), snap.map, hl([turn(1, [changed(ITEMS, API), changed(USERS, API)])]), NONE);
    expect(two.nodes.api.note).toBe('edited 2 files');
    const bad = decorateView(view('api'), snap.map, hl([turn(1, [changed(ITEMS, API, [], { parseError: true })])]), NONE);
    expect(bad.nodes[ITEMS].note).toBe('edited (syntax error)');
  });

  it('owner box deleted: falls back to a surviving ancestor', () => {
    const gone: TurnFileChange = { ...changed('backend/old.py', { chain: ['gone', 'backend', 'app'], loose: false }), status: 'removed' };
    const d = decorateView(view('app'), snap.map, hl([turn(1, [gone])]), NONE);
    expect(d.nodes.backend).toMatchObject({ badge: '~', changesInside: 1, note: 'deleted `old.py`' });
    const own = decorateView(view('backend'), snap.map, hl([turn(1, [gone])]), NONE);
    expect(own.ghosts.map((g) => g.id)).toEqual(['backend/old.py']);
    expect(own.nodes['backend/old.py'].badge).toBe('-');
  });

  it('turn filter', () => {
    const h = hl([turn(1, [changed(ITEMS, API)]), turn(2, [changed(SVC, DATA)])]);
    const t2 = decorateView(view('backend'), snap.map, h, { ...NONE, turn: 2 });
    expect(t2.nodes.data.turns).toEqual([2]);
    expect(t2.nodes.api).toBeUndefined();
    const all = decorateView(view('backend'), snap.map, h, NONE);
    expect(Object.keys(all.nodes).sort()).toEqual(['api', 'data']);
  });

  it('new arrow is marked only when all its file edges are new', () => {
    const m = edge('backend/main.py', BACKEND, ITEMS, API);
    const u = edge('backend/main.py', BACKEND, USERS, API);
    const one = decorateView(view('backend'), snap.map, hl([turn(1, [], [m])]), NONE);
    expect(one.addedEdges).toEqual([]);
    const both = decorateView(view('backend'), snap.map, hl([turn(1, [], [m]), turn(2, [], [u])]), NONE);
    expect(both.addedEdges).toEqual([edgeKey({ from: 'backend/main.py', to: 'api', kind: 'import' })]);
    const sole = decorateView(view('backend'), snap.map, hl([turn(1, [], [edge(ITEMS, API, SVC, DATA)])]), NONE);
    expect(sole.addedEdges).toEqual(['api|data|import']);
  });

  it('new import is named in the note of the importing node', () => {
    const d = decorateView(view('backend'), snap.map, hl([turn(1, [changed(ITEMS, API)], [edge(ITEMS, API, SVC, DATA)])]), NONE);
    expect(d.nodes.api.note).toBe(`new import from ${view('backend').nodes.find((n) => n.id === 'data')!.label}`);
  });

  it('removed arrow is listed', () => {
    const r = edge(SVC, DATA, USERS, API);
    const d = decorateView(view('backend'), snap.map, hl([turn(1, [], [], [r, r])]), NONE);
    expect(d.removedEdges).toEqual([{ from: 'data', to: 'api', kind: 'import', exact: true, weight: 1 }]);
    const still = decorateView(view('backend'), snap.map, hl([turn(1, [], [], [edge(ITEMS, API, SVC, DATA)])]), NONE);
    expect(still.removedEdges).toEqual([]);
  });

  it('outside dot', () => {
    const d = decorateView(view('app'), snap.map, hl([], { [ITEMS]: API, 'nowhere.py': null }), NONE);
    expect(d.nodes.backend).toMatchObject({ outside: true, badge: null });
    expect(Object.keys(d.nodes)).toEqual(['backend']);
  });

  it('outdated flag', () => {
    const d = decorateView(view('app'), snap.map, hl([]), { ...NONE, outdated: ['frontend'] });
    expect(d.nodes.frontend.outdated).toBe(true);
    expect(d.nodes.frontend.badge).toBeNull();
  });
});

describe('decorateView with tests and other files', () => {
  const PROJECT: Owner = { chain: ['app'], loose: true, project: true };
  const BACKEND_PROJECT: Owner = { chain: ['backend', 'app'], loose: true, project: true };
  type Status = TurnFileChange['status'];
  const other = (path: string, status: Status = 'changed', owner: Owner = API): TurnFileChange => changed(path, owner, [], { kind: 'other', status });
  const test = (path: string, status: Status = 'changed', owner: Owner = API): TurnFileChange => changed(path, owner, [], { kind: 'test', status });
  const code = (path: string, status: Status = 'changed', added: CodeSymbol[] = []): TurnFileChange => changed(path, API, added, { status });
  const api = (...files: TurnFileChange[]) => decorateView(view('backend'), snap.map, hl([turn(1, files)]), NONE).nodes.api;

  it('names other files in the note', () => {
    expect(api(other('a/styles.css')).note).toBe('edited `styles.css`');
    expect(api(other('a/schema.sql', 'added')).note).toBe('new file `schema.sql`');
    expect(api(other('a/old.css', 'removed')).note).toBe('deleted `old.css`');
  });

  it('names one test, and counts several', () => {
    expect(api(test('a/refund.test.ts')).note).toBe('test changed: `refund.test.ts`');
    expect(api(test('a/a.test.ts', 'added')).note).toBe('new test: `a.test.ts`');
    expect(api(test('a/a.test.ts', 'removed')).note).toBe('deleted test: `a.test.ts`');
    expect(api(test('a.test.ts', 'added'), test('b.test.ts'), test('c.test.ts', 'removed')).note).toBe('3 tests changed');
  });

  it('never cuts the test part off', () => {
    const five = code(ITEMS, 'changed', ['a', 'b', 'c', 'd', 'e'].map((n) => sym(n)));
    expect(api(five, test('refund.test.ts')).note).toBe('added `a()`, added `b()`, added `c()`, +2 more; test changed: `refund.test.ts`');
  });

  it('names a code file edited outside its functions when something else changed too', () => {
    expect(api(code(ITEMS), other('styles.css')).note).toBe('edited `items.py`, edited `styles.css`');
    expect(api(code(ITEMS), code(USERS), test('a.test.ts')).note).toBe('edited 2 code files; test changed: `a.test.ts`');
    expect(api(code(ITEMS)).note).toBe('edited');
  });

  it('badges a box by its code', () => {
    const all = ['backend/routers/__init__.py', ITEMS, USERS].map((p) => code(p, 'added'));
    expect(api(test('a.test.ts')).badge).toBe('~');
    expect(api(test('a.test.ts', 'added')).badge).toBe('~');
    expect(api(other('a.css', 'added')).badge).toBe('~');
    expect(api(...all, test('a.test.ts', 'added')).badge).toBe('+');
    expect(api(...all, test('a.test.ts')).badge).toBe('~');
  });

  it('shows files no box claims in a Project files box', () => {
    const h = hl([turn(1, [other('package.json', 'changed', PROJECT), other('new.yml', 'added', PROJECT)])]);
    const d = decorateView(view('app'), snap.map, h, NONE);
    expect(d.extras).toEqual([{ id: 'project:app', kind: 'project', label: 'Project files', description: 'Files outside the mapped code', fileCount: 2, testCount: 0, flags: [] }]);
    expect(d.nodes['project:app']).toMatchObject({ badge: '~', changesInside: 2, note: 'new file `new.yml`, edited `package.json`' });
    const added = decorateView(view('app'), snap.map, hl([turn(1, [other('new.yml', 'added', PROJECT)])]), NONE);
    expect(added.nodes['project:app'].badge).toBe('+');
    const gone = decorateView(view('app'), snap.map, hl([turn(1, [other('old.yml', 'removed', PROJECT)])]), NONE);
    expect(gone.nodes['project:app'].badge).toBe('-');
    expect(gone.ghosts).toEqual([]);
  });

  it('puts an area\'s own project files on the area from above, and in the box inside it', () => {
    const h = hl([turn(1, [other('backend/pyproject.toml', 'changed', BACKEND_PROJECT)])]);
    const above = decorateView(view('app'), snap.map, h, NONE);
    expect(above.nodes.backend.badge).toBe('~');
    expect(above.extras).toEqual([]);
    expect(decorateView(view('backend'), snap.map, h, NONE).extras.map((n) => n.id)).toEqual(['project:backend']);
  });

  it('lists changed tests and other files in the open box', () => {
    const h = hl([turn(1, [test('backend/tests/test_items.py'), other('backend/routers/page.css'), other('backend/routers/old.css', 'removed')])]);
    const d = decorateView(view('api'), snap.map, h, NONE);
    expect(d.extras.map((n) => [n.id, n.kind, n.label])).toEqual([
      ['backend/routers/page.css', 'file', 'page.css'], ['backend/tests/test_items.py', 'file', 'test_items.py'],
    ]);
    expect(d.ghosts.map((n) => n.id)).toEqual(['backend/routers/old.css']);
    expect(d.nodes['backend/tests/test_items.py'].badge).toBe('~');
  });

  it('leaves out a listed file that has since gone', () => {
    const h = hl([turn(1, [other('backend/routers/page.css')])]);
    expect(decorateView(view('api'), snap.map, h, { ...NONE, isExtra: () => false }).extras).toEqual([]);
  });

  it('dots hand edits, with no badge', () => {
    const h = hl([], { 'package.json': PROJECT, 'backend/routers/page.css': API });
    const app = decorateView(view('app'), snap.map, h, NONE);
    expect(app.nodes['project:app']).toMatchObject({ outside: true, badge: null });
    expect(app.nodes.backend.outside).toBe(true);
    expect(app.extras.map((n) => [n.id, n.fileCount])).toEqual([['project:app', 1]]);
    const inside = decorateView(view('api'), snap.map, h, NONE);
    expect(inside.extras.map((n) => n.id)).toEqual(['backend/routers/page.css']);
    expect(inside.nodes['backend/routers/page.css'].outside).toBe(true);
  });

  it('a hand-edited code file that moved to another box adds no row', () => {
    const d = decorateView(view('backend'), snap.map, hl([], { [ITEMS]: BACKEND }), NONE);
    expect(d.extras).toEqual([]);
  });

  it('adds nothing when nothing changed', () => {
    expect(decorateView(view('app'), snap.map, hl([]), NONE)).toEqual({ nodes: {}, ghosts: [], extras: [], addedEdges: [], removedEdges: [] });
  });
});

describe('nodeFor', () => {
  it('maps owners to nodes of the view', () => {
    const v = view('backend');
    expect(nodeFor(v, snap.map, API, ITEMS)).toBe('api');
    expect(nodeFor(v, snap.map, BACKEND_LOOSE, 'x.py')).toBe('unsorted:backend');
    expect(nodeFor(v, snap.map, { chain: ['backend', 'app'], loose: false }, 'backend/main.py')).toBe('backend/main.py');
    expect(nodeFor(view('frontend'), snap.map, API, ITEMS)).toBeNull();
    expect(nodeFor(v, snap.map, null, ITEMS)).toBeNull();
    expect(nodeFor(v, snap.map, { chain: ['gone', 'backend', 'app'], loose: false }, 'backend/old.py')).toBe('backend/old.py');
  });
});

describe('decorateFile', () => {
  it('lists symbol names', () => {
    const c = changed(ITEMS, API, [sym('ping'), sym('Thing', 'class')], { symbolsChanged: [sym('m', 'method')], symbolsRemoved: [sym('old')] });
    const h = hl([turn(1, [c]), turn(2, [changed(USERS, API, [sym('other')])])]);
    expect(decorateFile(ITEMS, h, null)).toEqual({ added: ['ping()', 'Thing'], changed: ['m()'], removed: ['old()'] });
    expect(decorateFile(ITEMS, h, 2)).toEqual({ added: [], changed: [], removed: [] });
  });
});
