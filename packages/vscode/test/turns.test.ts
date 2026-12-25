import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { ZoomoutEvent } from '@zoomout/core';
import { MapModel } from '../src/model.js';
import type { Snapshot } from '../src/model.js';
import { TurnLog, ownerOf } from '../src/turns.js';
import type { Highlights } from '../src/turns.js';
import { cleanDirs, makeMiniApp } from './helpers.js';

const ITEMS = 'backend/routers/items.py';
const USERS = 'backend/routers/users.py';
const sha = (s: string): string => createHash('sha1').update(s).digest('hex');

let dir: string;
const dirs: string[] = [];
let model: MapModel;
let h: Highlights;
let log: TurnLog;
beforeEach(async () => {
  dir = await makeMiniApp('zoomout-turns-', dirs);
  model = await MapModel.load(dir);
  h = { v: 1, turns: [], outside: {} };
  log = new TurnLog(h, sha);
});
afterEach(() => cleanDirs(dirs));

const base = { v: 1 as const, session: 's1' };
const start = (turn: number, at = 't0'): ZoomoutEvent => ({ ...base, type: 'turn-start', turn, at, prompt: `prompt ${turn}` });
const edit = (turn: number, path: string): ZoomoutEvent => ({ ...base, type: 'edit', turn, at: 't1', tool: 'Edit', path });
const bash = (turn: number): ZoomoutEvent => ({ ...base, type: 'bash', turn, at: 't1' });
const end = (turn: number, message = 'done', at = 't2'): ZoomoutEvent => ({ ...base, type: 'turn-end', turn, at, message });
const touch = (p: string, extra = '\n\ndef extra_fn():\n    return 1\n'): void => appendFileSync(join(dir, p), extra);
async function change(...paths: string[]): Promise<{ before: Snapshot; after: Snapshot }> {
  const r = await model.applyFileChanges(paths);
  log.onFileBatch(r.changes, r.before, r.after, false);
  return r;
}

describe('ownerOf', () => {
  it('maps assigned files to their chain and unsorted files to the area', () => {
    const s = model.snapshot;
    expect(ownerOf(s, ITEMS)).toEqual({ chain: ['api', 'backend', 'app'], loose: false });
    expect(ownerOf(s, 'nowhere.py')).toBeNull();
    const [area, files] = Object.entries(s.assignment.unsorted)[0] ?? [];
    if (area) expect(ownerOf(s, files[0])?.loose).toBe(true);
  });
});

describe('TurnLog', () => {
  it('edit-claimed change is the AI\'s', async () => {
    const oldText = readFileSync(join(dir, ITEMS), 'utf8');
    log.onEvent(start(1), model.snapshot);
    expect(log.isTracking()).toBe(true);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    const { after } = await change(ITEMS);
    log.onEvent(end(1), after);
    expect(log.isTracking()).toBe(false);
    expect(h.turns).toHaveLength(1);
    const t = h.turns[0];
    expect(t).toMatchObject({ turn: 1, session: 's1', prompt: 'prompt 1', message: 'done', startedAt: 't0', endedAt: 't2' });
    expect(t.files).toHaveLength(1);
    expect(t.files[0]).toMatchObject({ path: ITEMS, status: 'changed', owner: { chain: ['api', 'backend', 'app'], loose: false }, baseline: sha(oldText), parseError: false });
    expect(h.outside).toEqual({});
  });

  it('batch before edit event', async () => {
    log.onEvent(start(1), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files.map((f) => f.path)).toEqual([ITEMS]);
    expect(h.outside).toEqual({});
  });

  it('batch after edit event', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files.map((f) => f.path)).toEqual([ITEMS]);
    expect(h.outside).toEqual({});
  });

  it('unclaimed change in a turn is outside', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    touch(USERS);
    await change(ITEMS, USERS);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files.map((f) => f.path)).toEqual([ITEMS]);
    expect(Object.keys(h.outside)).toEqual([USERS]);
    expect(h.outside[USERS]?.chain[0]).toBe('api');
  });

  it('bash makes every change the AI\'s', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    touch(ITEMS);
    touch(USERS);
    await change(ITEMS, USERS);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files.map((f) => f.path).sort()).toEqual([ITEMS, USERS]);
    expect(h.outside).toEqual({});
  });

  it('second turn-end replaces the record', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(end(1, 'first'), model.snapshot);
    expect(h.turns[0].files).toHaveLength(1);
    log.onEvent(bash(1), model.snapshot);
    touch(USERS);
    await change(USERS);
    expect(Object.keys(h.outside)).toEqual([USERS]);
    log.onEvent(end(1, 'second', 't3'), model.snapshot);
    expect(h.turns).toHaveLength(1);
    expect(h.turns[0].message).toBe('second');
    expect(h.turns[0].endedAt).toBe('t3');
    expect(h.turns[0].files.map((f) => f.path).sort()).toEqual([ITEMS, USERS]);
    expect(h.outside).toEqual({});
  });

  it('a turn that changed nothing is not recorded', () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns).toEqual([]);
    expect(log.isTracking()).toBe(false);
  });

  it('a second turn-end with no changes left removes the record', async () => {
    const oldText = readFileSync(join(dir, ITEMS), 'utf8');
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns).toHaveLength(1);
    writeFileSync(join(dir, ITEMS), oldText);
    await change(ITEMS);
    log.onEvent(end(1, 'undone', 't3'), model.snapshot);
    expect(h.turns).toEqual([]);
  });

  it('quiet batch is neither', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    touch(ITEMS);
    const r = await model.applyFileChanges([ITEMS]);
    log.onFileBatch(r.changes, r.before, r.after, true);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns).toEqual([]);
    expect(h.outside).toEqual({});
  });

  it('change with no open turn is outside', async () => {
    touch(ITEMS);
    await change(ITEMS);
    expect(Object.keys(h.outside)).toEqual([ITEMS]);
    expect(h.outside[ITEMS]?.chain).toEqual(['api', 'backend', 'app']);
    expect(h.turns).toEqual([]);
  });

  it('parse error hides removed symbols', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    writeFileSync(join(dir, ITEMS), 'def read_item(:\n  ((( broken\n');
    await change(ITEMS);
    log.onEvent(end(1), model.snapshot);
    const f = h.turns[0].files[0];
    expect(f.parseError).toBe(true);
    expect(f.symbolsRemoved).toEqual([]);
    expect(f.symbolsChanged).toEqual([]);
  });

  it('records removed files with the old owner and baseline, and added files without', async () => {
    const oldText = readFileSync(join(dir, USERS), 'utf8');
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    const { rmSync } = await import('node:fs');
    rmSync(join(dir, USERS));
    writeFileSync(join(dir, 'backend/routers/fresh.py'), 'def fresh():\n    return 1\n');
    await change(USERS, 'backend/routers/fresh.py');
    log.onEvent(end(1), model.snapshot);
    const byPath = Object.fromEntries(h.turns[0].files.map((f) => [f.path, f]));
    expect(byPath[USERS]).toMatchObject({ status: 'removed', baseline: sha(oldText), owner: { chain: ['api', 'backend', 'app'] } });
    expect(byPath['backend/routers/fresh.py']).toMatchObject({ status: 'added', baseline: null });
  });

  it('keep clears records and dots', async () => {
    touch(USERS);
    await change(USERS);
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(end(1), model.snapshot);
    log.onEvent(start(2), model.snapshot);
    expect(h.turns).toHaveLength(1);
    log.keep(model.snapshot);
    expect(log.highlights).toEqual({ v: 1, turns: [], outside: {} });
    expect(log.isTracking()).toBe(true);
  });

  it('new turn-start closes an unfinished turn', async () => {
    log.onEvent(start(1, 'a'), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    const { after } = await change(ITEMS);
    log.onEvent(start(2, 'b'), after);
    expect(h.turns).toHaveLength(1);
    expect(h.turns[0]).toMatchObject({ turn: 1, message: '', endedAt: 'b', startedAt: 'a' });
    expect(h.turns[0].files.map((f) => f.path)).toEqual([ITEMS]);
    expect(log.isTracking()).toBe(true);
    // turn 2's before-snapshot is the one at its start, so the earlier change is not its own
    log.onEvent(end(2), after);
    expect(h.turns.map((t) => t.turn)).toEqual([1]);
  });

  it('ignores edit events for a stale turn number', async () => {
    log.onEvent(start(2), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    await change(ITEMS);
    log.onEvent(end(2), model.snapshot);
    expect(h.turns).toEqual([]);
    expect(Object.keys(h.outside)).toEqual([ITEMS]);
  });

  it('user-added and user-deleted files during a turn are outside, not in the record', async () => {
    const { rmSync } = await import('node:fs');
    log.onEvent(start(1), model.snapshot);
    log.onEvent(edit(1, ITEMS), model.snapshot);
    touch(ITEMS);
    rmSync(join(dir, USERS));
    writeFileSync(join(dir, 'backend/routers/fresh.py'), 'def fresh():\n    return 1\n');
    await change(ITEMS, USERS, 'backend/routers/fresh.py');
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files.map((f) => f.path)).toEqual([ITEMS]);
    expect(Object.keys(h.outside).sort()).toEqual([USERS, 'backend/routers/fresh.py'].sort());
    expect(h.outside[USERS]?.chain[0]).toBe('api');
  });

  for (const order of ['B first', 'A first']) {
    it(`a file claimed by another session is never also outside (${order})`, async () => {
      const sB = { ...base, session: 's2' };
      log.onEvent({ ...base, type: 'turn-start', turn: 1, at: '2026-01-01T00:00:01Z', prompt: 'a' }, model.snapshot);
      log.onEvent({ ...sB, type: 'turn-start', turn: 2, at: '2026-01-01T00:00:02Z', prompt: 'b' }, model.snapshot);
      log.onEvent({ ...sB, type: 'edit', turn: 2, at: '2026-01-01T00:00:03Z', tool: 'Edit', path: ITEMS }, model.snapshot);
      touch(ITEMS);
      await change(ITEMS);
      const endA = (): void => log.onEvent({ ...base, type: 'turn-end', turn: 1, at: '2026-01-01T00:00:05Z', message: 'a' }, model.snapshot);
      const endB = (): void => log.onEvent({ ...sB, type: 'turn-end', turn: 2, at: '2026-01-01T00:00:04Z', message: 'b' }, model.snapshot);
      if (order === 'B first') { endB(); endA(); } else { endA(); endB(); }
      expect(h.turns.map((t) => t.files.map((f) => f.path))).toEqual([[ITEMS]]);
      expect(h.outside).toEqual({});
    });
  }
});

describe('TurnLog with tests and files the index leaves out', () => {
  const TEST = 'backend/tests/test_items.py';
  const put = (p: string, text: string | Buffer): void => { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), text); };
  const reload = async (): Promise<void> => { model = await MapModel.load(dir); };
  /** One AI turn that writes the files (null deletes) and names each in an edit event. */
  async function aiTurn(files: Record<string, string | Buffer | null>): Promise<void> {
    log.onEvent(start(1), model.snapshot);
    for (const [p, text] of Object.entries(files)) {
      log.onEvent(edit(1, p), model.snapshot);
      if (text === null) rmSync(join(dir, p)); else put(p, text);
    }
    await change(...Object.keys(files));
    log.onEvent(end(1), model.snapshot);
  }

  it('records a stylesheet with its box and its old text', async () => {
    put('backend/routers/page.css', 'a {}');
    await reload();
    await aiTurn({ 'backend/routers/page.css': 'b {}' });
    expect(h.turns[0].files).toEqual([{
      path: 'backend/routers/page.css', status: 'changed', kind: 'other', symbolsAdded: [], symbolsRemoved: [], symbolsChanged: [],
      owner: { chain: ['api', 'backend', 'app'], loose: false }, baseline: sha('a {}'), parseError: false,
    }]);
    expect(h.outside).toEqual({});
  });

  it('puts a file no pattern matches in Project files', async () => {
    put('package.json', '{}');
    await reload();
    await aiTurn({ 'package.json': '{ "a": 1 }' });
    expect(h.turns[0].files[0].owner).toEqual({ chain: ['app'], loose: true, project: true });
  });

  it('records an added and a deleted file', async () => {
    put('old.sql', 'x');
    await reload();
    await aiTurn({ 'new.sql': 'y', 'old.sql': null });
    expect(h.turns[0].files.map((f) => [f.path, f.status, f.baseline, f.noDiff])).toEqual([
      ['new.sql', 'added', null, undefined], ['old.sql', 'removed', sha('x'), undefined],
    ]);
  });

  it('marks images as having no diff, whether changed, added or removed', async () => {
    put('a.png', Buffer.from([0, 1]));
    put('b.png', Buffer.from([0, 1]));
    await reload();
    await aiTurn({ 'a.png': Buffer.from([0, 2]), 'b.png': null, 'c.png': Buffer.from([0, 3]) });
    expect(h.turns[0].files.map((f) => [f.path, f.baseline, f.noDiff])).toEqual([
      ['a.png', null, true], ['b.png', null, true], ['c.png', null, true],
    ]);
  });

  it('a hand edit to a stylesheet is outside, with an owner', async () => {
    put('frontend/style.css', 'a {}');
    await change('frontend/style.css');
    expect(h.outside).toEqual({ 'frontend/style.css': { chain: ['frontend', 'app'], loose: false } });
  });

  it('gives a test to the box it imports, not the folder it sits in', async () => {
    await aiTurn({ [TEST]: 'from services.items import load\n\ndef test_x():\n    pass\n' });
    expect(h.turns[0].files[0]).toMatchObject({ kind: 'test', owner: { chain: ['data', 'backend', 'app'], loose: false } });
  });

  it('gives a test to the box holding most of its imports', async () => {
    await aiTurn({ 'backend/tests/test_many.py': 'from services.items import load\nfrom routers import items\nfrom routers import users\n' });
    expect(h.turns[0].files[0].owner?.chain[0]).toBe('api');
  });

  it('breaks a tie by the closest folder, then by id', async () => {
    const both = 'from services.items import load\nfrom routers import items\n';
    await aiTurn({ 'backend/services/test_near.py': both, 'backend/tests/test_far.py': both });
    expect(h.turns[0].files.map((f) => [f.path, f.owner?.chain[0]])).toEqual([
      ['backend/services/test_near.py', 'data'], ['backend/tests/test_far.py', 'api'],
    ]);
  });

  it('a test that lost its imports keeps its old box', async () => {
    await aiTurn({ [TEST]: 'def test_nothing():\n    assert True\n' });
    expect(h.turns[0].files[0].owner?.chain[0]).toBe('data');
  });

  it('a test that lost one of several imports lights the box it used to test', async () => {
    put(TEST, 'from routers import items\nfrom routers import users\nfrom services.items import load\n');
    await reload();
    await aiTurn({ [TEST]: 'from services.items import load\n' });
    expect(h.turns[0].files[0].owner?.chain[0]).toBe('api');
  });

  it('a gutted test edited again stays with its box, by the AI or by hand', async () => {
    const gutted = 'def test_nothing():\n    assert True\n';
    await aiTurn({ [TEST]: gutted });
    log.onEvent(start(2), model.snapshot);
    log.onEvent(edit(2, TEST), model.snapshot);
    put(TEST, `${gutted}# more\n`);
    await change(TEST);
    log.onEvent(end(2), model.snapshot);
    expect(h.turns.map((t) => t.files[0].owner?.chain[0])).toEqual(['data', 'data']);
    put(TEST, `${gutted}# by hand\n`);
    await change(TEST);
    expect(h.outside[TEST]?.chain[0]).toBe('data');
    put(TEST, `${gutted}# by hand, again\n`);
    await change(TEST);
    expect(h.outside[TEST]?.chain[0]).toBe('data');
  });

  it('a test gutted by hand, then edited by the AI, stays with its box', async () => {
    put(TEST, 'def test_nothing():\n    assert True\n');
    await change(TEST);
    await aiTurn({ [TEST]: 'def test_nothing():\n    assert 1\n' });
    expect(h.turns[0].files[0].owner?.chain[0]).toBe('data');
    expect(h.outside).toEqual({});
  });

  it('a new test that gains its imports later moves to the box it tests', async () => {
    const p = 'spec/test_new.py';
    await aiTurn({ [p]: 'def test_a():\n    pass\n' });
    expect(h.turns[0].files[0].owner).toMatchObject({ chain: ['app'], project: true });
    log.onEvent(start(2), model.snapshot);
    log.onEvent(edit(2, p), model.snapshot);
    put(p, 'from backend.services.items import load\n');
    await change(p);
    log.onEvent(end(2), model.snapshot);
    expect(h.turns[1].files[0].owner?.chain[0]).toBe('data');
  });

  it('a deleted test keeps its old box', async () => {
    await aiTurn({ [TEST]: null });
    expect(h.turns[0].files[0]).toMatchObject({ status: 'removed', kind: 'test', owner: { chain: ['data', 'backend', 'app'] } });
  });

  it('a test that imports nothing on the map is placed by its folder', async () => {
    await aiTurn({ 'backend/routers/test_new.py': 'def test_a():\n    pass\n' });
    expect(h.turns[0].files[0].owner?.chain[0]).toBe('api');
  });

  it('new imports in a test draw no arrows', async () => {
    await aiTurn({ [TEST]: 'from services.items import load\nfrom routers import items\n' });
    expect(h.turns[0].edgesAdded.filter((e) => e.fromOwner !== null && e.toOwner !== null)).toEqual([]);
  });
});

describe('TurnLog.keep', () => {
  const API = 'frontend/lib/api.ts';
  const only = (path: string) => (p: string): boolean => p === path;
  const read = (p: string): string => readFileSync(join(dir, p), 'utf8');
  /** One AI turn that adds to each file. */
  async function aiTurn(turn: number, ...paths: string[]): Promise<void> {
    log.onEvent(start(turn), model.snapshot);
    for (const p of paths) { log.onEvent(edit(turn, p), model.snapshot); touch(p, `\n${p.endsWith('.ts') ? '//' : '#'} turn ${turn}\n`); }
    await change(...paths);
    log.onEvent(end(turn), model.snapshot);
  }

  it('keeps one file and leaves the rest', async () => {
    await aiTurn(1, ITEMS, API);
    touch(USERS);
    await change(USERS);
    log.keep(model.snapshot, only(ITEMS));
    expect(h.turns.map((t) => t.files.map((f) => f.path))).toEqual([[API]]);
    expect(Object.keys(h.outside)).toEqual([USERS]);
    log.keep(model.snapshot, only(API));
    expect(h.turns).toEqual([]);
    expect(Object.keys(h.outside)).toEqual([USERS]);
    log.keep(model.snapshot, only(USERS));
    expect(h.outside).toEqual({});
  });

  it('clears a file from every turn', async () => {
    await aiTurn(1, ITEMS);
    await aiTurn(2, ITEMS);
    expect(h.turns).toHaveLength(2);
    log.keep(model.snapshot, only(ITEMS));
    expect(h.turns).toEqual([]);
  });

  it('an arrow clears with the file that imports', async () => {
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    writeFileSync(join(dir, ITEMS), `from routers import users\n${read(ITEMS)}`);
    touch(USERS);
    await change(ITEMS, USERS);
    log.onEvent(end(1), model.snapshot);
    const arrows = (): string[] => h.turns.flatMap((t) => t.edgesAdded).map((e) => `${e.from}>${e.to}`);
    expect(arrows()).toEqual([`${ITEMS}>${USERS}`]);
    const saved = structuredClone(h.turns);
    log.keep(model.snapshot, only(USERS));
    expect(arrows()).toEqual([`${ITEMS}>${USERS}`]);
    h.turns = saved;
    log.keep(model.snapshot, only(ITEMS));
    expect(h.turns[0].files.map((f) => f.path)).toEqual([USERS]);
    expect(arrows()).toEqual([]);
  });

  it('a cut arrow to a deleted file clears with that file when the importer was left alone', async () => {
    const REQS = 'backend/requirements.txt';
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    rmSync(join(dir, USERS));
    touch(REQS, '\nhttpx\n');
    await change(USERS, REQS);
    log.onEvent(end(1), model.snapshot);
    expect(new Set(h.turns[0].edgesRemoved.map((e) => e.to))).toEqual(new Set([USERS]));
    log.keep(model.snapshot, only(USERS));
    expect(h.turns[0].files.map((f) => f.path)).toEqual([REQS]);
    expect(h.turns[0].edgesRemoved).toEqual([]);
  });

  for (const [name, picked] of [['one file', only(ITEMS)], ['everything', undefined]] as const) {
    it(`a second turn-end does not bring back a kept file (${name})`, async () => {
      await aiTurn(1, ITEMS);
      log.keep(model.snapshot, picked);
      log.onEvent(end(1, 'again', 't3'), model.snapshot);
      expect(h.turns).toEqual([]);
      expect(h.outside).toEqual({});
      const kept = read(ITEMS);
      touch(ITEMS);
      await change(ITEMS);
      log.onEvent(end(1, 'more', 't4'), model.snapshot);
      expect(h.turns.map((t) => t.files.map((f) => [f.path, f.status, f.baseline]))).toEqual([[[ITEMS, 'changed', sha(kept)]]]);
      expect(h.turns[0].files[0].symbolsAdded.map((s) => s.name)).toEqual(['extra_fn']);
    });
  }

  it('a second turn-end leaves out kept files that were added, deleted or not code', async () => {
    const FRESH = 'backend/routers/fresh.py';
    const CSS = 'frontend/app/page.css';
    log.onEvent(start(1), model.snapshot);
    log.onEvent(bash(1), model.snapshot);
    writeFileSync(join(dir, FRESH), 'def fresh():\n    return 1\n');
    writeFileSync(join(dir, CSS), 'a {}\n');
    rmSync(join(dir, USERS));
    await change(FRESH, CSS, USERS);
    log.onEvent(end(1), model.snapshot);
    expect(h.turns[0].files).toHaveLength(3);
    log.keep(model.snapshot);
    log.onEvent(end(1, 'again', 't3'), model.snapshot);
    expect(h.turns).toEqual([]);
    // the same turn goes on and deletes the file it added: a deletion, in the box it was in
    rmSync(join(dir, FRESH));
    await change(FRESH);
    log.onEvent(end(1, 'more', 't4'), model.snapshot);
    expect(h.turns[0].files.map((f) => [f.path, f.status, f.owner?.chain[0]])).toEqual([[FRESH, 'removed', 'api']]);
  });

  it('keeping during a turn does not hide what that turn changes', async () => {
    await aiTurn(1, ITEMS);
    const kept = read(ITEMS);
    log.onEvent(start(2), model.snapshot);
    touch(ITEMS);
    await change(ITEMS); // the edit event is read only after the person presses Keep
    log.keep(model.snapshot, only(ITEMS));
    expect(h.turns).toEqual([]);
    log.onEvent(edit(2, ITEMS), model.snapshot);
    log.onEvent(end(2), model.snapshot);
    expect(h.turns.map((t) => [t.turn, t.files.map((f) => [f.path, f.baseline])])).toEqual([[2, [[ITEMS, sha(kept)]]]]);
  });

  it('a kept file does not come back as an outside edit when another session ends', async () => {
    const s2 = { ...base, session: 's2' };
    log.onEvent({ ...s2, type: 'turn-start', turn: 9, at: 't0', prompt: 'other' }, model.snapshot);
    await aiTurn(1, ITEMS);
    log.keep(model.snapshot, only(ITEMS));
    log.onEvent({ ...s2, type: 'turn-end', turn: 9, at: 't3', message: '' }, model.snapshot);
    expect(h.turns).toEqual([]);
    expect(h.outside).toEqual({});
  });

  describe('while another session that ran a shell command is still going', () => {
    const s2 = { ...base, session: 's2' };
    const startOther = (): void => {
      log.onEvent({ ...s2, type: 'turn-start', turn: 9, at: 't0', prompt: 'other' }, model.snapshot);
      log.onEvent({ ...s2, type: 'bash', turn: 9, at: 't1' }, model.snapshot);
    };
    const endOther = (): void => log.onEvent({ ...s2, type: 'turn-end', turn: 9, at: 't3', message: '' }, model.snapshot);

    for (const [name, picked] of [['one file', only(ITEMS)], ['everything', undefined]] as const) {
      it(`a kept file does not come back (${name})`, async () => {
        startOther();
        await aiTurn(1, ITEMS);
        await aiTurn(2, ITEMS);
        log.keep(model.snapshot, picked);
        endOther();
        expect(h.turns).toEqual([]);
        expect(h.outside).toEqual({});
      });
    }

    it('a change made after the first session ended lights up', async () => {
      startOther();
      await aiTurn(1, ITEMS);
      touch(ITEMS);
      await change(ITEMS); // could be the other session's shell: nobody was told about it yet
      log.keep(model.snapshot, only(ITEMS));
      endOther();
      expect(h.turns.map((t) => [t.turn, t.files.map((f) => f.path)])).toEqual([[9, [ITEMS]]]);
    });

    it('a change made before the first session started lights up', async () => {
      startOther();
      touch(ITEMS);
      await change(ITEMS);
      await aiTurn(1, ITEMS);
      log.keep(model.snapshot, only(ITEMS));
      endOther();
      expect(h.turns.map((t) => [t.turn, t.files.map((f) => f.path)])).toEqual([[9, [ITEMS]]]);
    });

    it('a change made after Keep lights up', async () => {
      startOther();
      await aiTurn(1, ITEMS);
      log.keep(model.snapshot, only(ITEMS));
      touch(ITEMS);
      await change(ITEMS);
      endOther();
      expect(h.turns.map((t) => [t.turn, t.files.map((f) => f.path)])).toEqual([[9, [ITEMS]]]);
    });
  });
});
