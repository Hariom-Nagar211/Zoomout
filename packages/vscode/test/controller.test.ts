import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderModel } from '../src/folders.js';
import { MapModel } from '../src/model.js';
import { appendFileSync, cpSync, chmodSync, mkdirSync, rmSync, writeFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import type { ZoomoutEvent } from '@zoomout/core';
import { Controller } from '../src/controller.js';
import { BaselineStore } from '../src/store.js';
import type { Host } from '../src/controller.js';
import type { PanelState } from '../src/protocol.js';
import { cleanDirs, makeMiniApp } from './helpers.js';

class FakeHost implements Host {
  posts: PanelState[] = [];
  opened: Array<{ path: string; line?: number }> = [];
  changes: Array<{ title: string; items: Array<{ path: string; baseline: string | null; exists: boolean }> }> = [];
  copied: string[] = [];
  picks: Array<{ title: string; paths: string[] }> = [];
  confirms: string[] = [];
  errors: string[] = [];
  infos: string[] = [];
  answer = true;
  post(s: PanelState): void { this.posts.push(s); }
  async openFile(path: string, line?: number): Promise<void> { this.opened.push({ path, line }); }
  async showChanges(title: string, items: Array<{ path: string; baseline: string | null; exists: boolean }>): Promise<void> { this.changes.push({ title, items }); }
  async copyAndFocusAi(text: string): Promise<void> { this.copied.push(text); }
  async pickFile(title: string, paths: string[]): Promise<void> { this.picks.push({ title, paths }); }
  async confirm(message: string): Promise<boolean> { this.confirms.push(message); return this.answer; }
  showError(message: string): void { this.errors.push(message); }
  showInfo(message: string): void { this.infos.push(message); }
  setups = 0;
  commands = 0;
  openSetup(): void { this.setups++; }
  async copyMapCommand(): Promise<void> { this.commands++; }
}

const ITEMS = 'backend/routers/items.py';
const dirs: string[] = [];
let dir: string;
let host: FakeHost;
let c: Controller;
beforeEach(async () => {
  dir = await makeMiniApp('zoomout-ctl-', dirs);
  host = new FakeHost();
  c = new Controller(dir, host);
});
afterEach(() => cleanDirs(dirs));

const base = { v: 1 as const, session: 's1' };
const ev = {
  start: (turn: number): ZoomoutEvent => ({ ...base, type: 'turn-start', turn, at: 't0', prompt: `prompt ${turn}` }),
  edit: (turn: number, path: string): ZoomoutEvent => ({ ...base, type: 'edit', turn, at: 't1', tool: 'Edit', path }),
  end: (turn: number): ZoomoutEvent => ({ ...base, type: 'turn-end', turn, at: 't2', message: 'done' }),
};
async function aiTurn(path = ITEMS): Promise<void> {
  await c.onEvents([ev.start(1), ev.edit(1, path)]);
  appendFileSync(join(dir, path), '\n\ndef extra_fn():\n    return 1\n');
  await c.onFiles([path], false);
  await c.onEvents([ev.end(1)]);
}
function listing(root: string): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p); else out.push(`${p}:${readFileSync(p, 'utf8')}`);
    }
  };
  walk(root);
  return out;
}

describe('Controller', () => {
  it('writes nothing without .codemap', async () => {
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-bare-')));
    dirs.push(bare);
    cpSync(fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url)), bare, { recursive: true });
    const bc = new Controller(bare, host);
    const before = listing(bare);
    await bc.start();
    expect(bc.state.status).toBe('empty');
    await bc.onFiles([ITEMS], false);
    await bc.onEvents([ev.start(1), ev.end(1)]);
    await bc.handle({ type: 'keep' });
    expect(bc.state.status).toBe('empty');
    expect(listing(bare)).toEqual(before);
    expect(existsSync(join(bare, '.codemap'))).toBe(false);
  });

  it('opens the app view', async () => {
    await c.start();
    expect(host.posts[0].status).toBe('loading');
    expect(c.state.status).toBe('ready');
    expect(c.state.crumbs).toEqual([{ id: 'app', label: 'app' }]);
    expect(c.state.view?.boxId).toBe('app');
    expect(c.state.deco).not.toBeNull();
  });

  it('drills into a box and a file', async () => {
    await c.start();
    await c.handle({ type: 'open', id: 'backend' });
    await c.handle({ type: 'open', id: 'api' });
    expect(c.state.crumbs.map((x) => x.id)).toEqual(['app', 'backend', 'api']);
    await c.handle({ type: 'open', id: ITEMS });
    expect(c.state.view).toBeNull();
    expect(c.state.file?.path).toBe(ITEMS);
    expect(c.state.file?.symbols.length).toBeGreaterThan(0);
    expect(c.state.crumbs.at(-1)).toEqual({ id: ITEMS, label: 'items.py' });
    await c.handle({ type: 'open', id: 'unsorted:api' });
    await c.handle({ type: 'open', id: 'ghost/none.py' });
    expect(c.state.file?.path).toBe(ITEMS);
    await c.handle({ type: 'crumb', id: 'backend' });
    expect(c.state.view?.boxId).toBe('backend');
    expect(c.state.file).toBeNull();
  });

  it('turn flow', async () => {
    await c.start();
    await aiTurn();
    expect(c.state.turns).toHaveLength(1);
    expect(c.state.turns[0]).toMatchObject({ turn: 1, prompt: 'prompt 1', message: 'done', boxesChanged: 1, files: 1 });
    await c.handle({ type: 'open', id: 'backend' });
    expect(c.state.deco?.nodes.api.badge).toBe('~');
    await c.handle({ type: 'crumb', id: 'app' });
    expect(c.state.deco?.nodes.backend.badge).toBe('~');
    expect(existsSync(join(dir, '.codemap/.local/turns.json'))).toBe(true);
  });

  it('goes back to all turns when the selected turn disappears', async () => {
    await c.start();
    const oldText = readFileSync(join(dir, ITEMS), 'utf8');
    await aiTurn();
    await c.handle({ type: 'selectTurn', turn: 1 });
    expect(c.state.selectedTurn).toBe(1);
    writeFileSync(join(dir, ITEMS), oldText);
    await c.onFiles([ITEMS], false);
    await c.onEvents([ev.end(1)]);
    expect(c.state.turns).toEqual([]);
    expect(c.state.selectedTurn).toBeNull();
  });

  it('rename saves a user-set name', async () => {
    await c.start();
    await c.handle({ type: 'rename', id: 'backend', name: '  Server  ' });
    const saved = JSON.parse(readFileSync(join(dir, '.codemap/boxes/backend.json'), 'utf8'));
    expect(saved.name).toEqual({ value: 'Server', setBy: 'user' });
    expect(c.state.view?.nodes.find((n) => n.id === 'backend')?.label).toBe('Server');
  });

  it('rename rejects a 41-character name', async () => {
    await c.start();
    await c.handle({ type: 'rename', id: 'backend', name: 'x'.repeat(41) });
    await c.handle({ type: 'rename', id: 'backend', name: '   ' });
    await c.handle({ type: 'rename', id: 'backend', name: 'a\nb' });
    expect(host.errors).toHaveLength(3);
    expect(JSON.parse(readFileSync(join(dir, '.codemap/boxes/backend.json'), 'utf8')).name.setBy).toBe('ai');
  });

  it('keep clears highlights and baselines', async () => {
    await c.start();
    await aiTurn();
    expect(existsSync(join(dir, '.codemap/.local/baseline'))).toBe(true);
    await c.handle({ type: 'selectTurn', turn: 1 });
    await c.handle({ type: 'keep' });
    expect(c.state.turns).toEqual([]);
    expect(c.state.selectedTurn).toBeNull();
    expect(existsSync(join(dir, '.codemap/.local/baseline'))).toBe(false);
    expect(JSON.parse(readFileSync(join(dir, '.codemap/.local/turns.json'), 'utf8')).turns).toEqual([]);
  });

  it('branch switch clears highlights quietly', async () => {
    await c.start();
    await aiTurn();
    appendFileSync(join(dir, 'backend/routers/users.py'), '\n\ndef other():\n    return 2\n');
    await c.onFiles(['backend/routers/users.py'], false);
    expect(c.state.turns).toHaveLength(1);
    expect(c.state.filesLeft).toBe(2);
    // the checkout: files change quietly and a box file changes on disk
    appendFileSync(join(dir, 'frontend/lib/api.ts'), '\nexport const z = 1;\n');
    await c.onFiles(['frontend/lib/api.ts'], true);
    expect(c.state.filesLeft).toBe(2);
    const boxFile = join(dir, '.codemap/boxes/backend.json');
    const box = JSON.parse(readFileSync(boxFile, 'utf8'));
    box.name.value = 'Server side';
    writeFileSync(boxFile, JSON.stringify(box));
    await c.onBranchSwitch();
    expect(c.state.turns).toEqual([]);
    expect(c.state.filesLeft).toBe(0);
    expect(c.state.view?.nodes.find((n) => n.id === 'backend')?.label).toBe('Server side');
    const saved = JSON.parse(readFileSync(join(dir, '.codemap/.local/turns.json'), 'utf8'));
    expect(saved.turns).toEqual([]);
    expect(saved.outside).toEqual({});
  });

  it('a failed rebuild restores the ready state and reports', async () => {
    await c.start();
    const spy = vi.spyOn(MapModel.prototype, 'rebuild').mockRejectedValueOnce(new Error('boom'));
    await c.rebuild();
    spy.mockRestore();
    expect(c.state.status).toBe('ready');
    expect(host.errors).toEqual(['Zoomout could not rebuild the map: boom']);
    expect(host.posts.at(-1)?.status).toBe('ready');
  });

  it('outside edits are counted', async () => {
    await c.start();
    appendFileSync(join(dir, ITEMS), '\n\ndef other():\n    return 2\n');
    await c.onFiles([ITEMS], false);
    expect(c.state.filesLeft).toBe(1);
  });

  it('diff sends baselines', async () => {
    await c.start();
    const old = readFileSync(join(dir, ITEMS), 'utf8');
    await aiTurn();
    await c.handle({ type: 'open', id: 'backend' });
    await c.handle({ type: 'diff', id: 'api' });
    expect(host.changes).toHaveLength(1);
    expect(host.changes[0].title).toBe('Zoomout: api');
    const items = host.changes[0].items;
    expect(items).toHaveLength(1);
    expect(items[0].path).toBe(ITEMS);
    expect(items[0].exists).toBe(true);
    expect(items[0].baseline).toMatch(/^[0-9a-f]{40}$/);
    expect(new BaselineStore(dir).get(items[0].baseline!)).toBe(old);
  });

  describe('with files the index leaves out', () => {
    const PNG = Buffer.from([0, 1]);
    /** Writes the starting files, starts the panel, then runs one AI turn that writes (or deletes, for null) each file. */
    async function turnOver(from: Record<string, string | Buffer>, to: Record<string, string | Buffer | null>): Promise<void> {
      for (const [p, t] of Object.entries(from)) writeFileSync(join(dir, p), t);
      await c.start();
      const paths = Object.keys(to);
      await c.onEvents([ev.start(1), ...paths.map((p) => ev.edit(1, p))]);
      for (const [p, t] of Object.entries(to)) if (t === null) rmSync(join(dir, p)); else writeFileSync(join(dir, p), t);
      await c.onFiles(paths, false);
      await c.onEvents([ev.end(1)]);
    }

    it('lights up the app view and counts the turn', async () => {
      await turnOver({ 'package.json': '{}' }, { 'package.json': '{ "a": 1 }' });
      expect(c.state.turns).toHaveLength(1);
      expect(c.state.deco?.extras.map((n) => n.id)).toEqual(['project:app']);
      await c.handle({ type: 'keep' });
      expect(c.state.deco?.extras).toEqual([]);
    });

    it('does nothing when a batch changed nothing it tracks', async () => {
      writeFileSync(join(dir, '.gitignore'), '*.log\n');
      await c.start();
      const posts = host.posts.length;
      writeFileSync(join(dir, 'out.log'), 'x');
      await c.onFiles(['out.log'], false);
      expect(host.posts).toHaveLength(posts);
      expect(existsSync(join(dir, '.codemap/.local/turns.json'))).toBe(false);
    });

    it('opens an other file in the editor and stays where it is', async () => {
      await turnOver({ 'backend/routers/page.css': 'a' }, { 'backend/routers/page.css': 'b' });
      await c.handle({ type: 'open', id: 'api' });
      expect(c.state.deco?.extras.map((n) => n.id)).toEqual(['backend/routers/page.css']);
      await c.handle({ type: 'open', id: 'backend/routers/page.css' });
      expect(host.opened).toEqual([{ path: 'backend/routers/page.css', line: undefined }]);
      expect(c.state.view?.boxId).toBe('api');
    });

    it('opening Project files lists the highlighted files that still exist', async () => {
      await turnOver({ 'package.json': '{}', 'old.yml': 'x', 'calm.yml': 'x' }, { 'package.json': '{ "a": 1 }', 'old.yml': null });
      writeFileSync(join(dir, 'mine.yml'), 'x');
      await c.onFiles(['mine.yml'], false);
      await c.handle({ type: 'open', id: 'project:app' });
      expect(host.picks).toEqual([{ title: 'Project files', paths: ['mine.yml', 'package.json'] }]);
      expect(c.state.view?.boxId).toBe('app');
    });

    it('diffs Project files, leaving out files with no saved text', async () => {
      await turnOver({ 'package.json': '{}', 'logo.png': PNG }, { 'package.json': '{ "a": 1 }', 'logo.png': Buffer.from([0, 2]) });
      await c.handle({ type: 'diff', id: 'project:app' });
      expect(host.changes).toHaveLength(1);
      expect(host.changes[0].title).toBe('Zoomout: Project files');
      expect(host.changes[0].items).toEqual([{ path: 'package.json', baseline: expect.stringMatching(/^[0-9a-f]{40}$/), exists: true }]);
      expect(new BaselineStore(dir).get(host.changes[0].items[0].baseline!)).toBe('{}');
    });

    it('opens the file when there is no earlier copy to compare', async () => {
      await turnOver({ 'logo.png': PNG }, { 'logo.png': Buffer.from([0, 2]) });
      await c.handle({ type: 'diff', id: 'project:app' });
      expect(host.changes).toEqual([]);
      expect(host.infos).toEqual(['Zoomout has no earlier copy to compare.']);
      expect(host.opened).toEqual([{ path: 'logo.png', line: undefined }]);
    });

    it('only says so when that file is gone, or when there are several', async () => {
      await turnOver({ 'a.png': PNG, 'b.png': PNG }, { 'a.png': null, 'b.png': Buffer.from([0, 2]) });
      await c.handle({ type: 'diff', id: 'project:app' });
      expect(host.infos).toEqual(['Zoomout has no earlier copy to compare.']);
      expect(host.opened).toEqual([]);
    });

    it('a box diff includes its changed tests', async () => {
      const p = 'backend/tests/test_items.py';
      await turnOver({}, { [p]: 'def test_nothing():\n    assert True\n' });
      await c.handle({ type: 'open', id: 'backend' });
      await c.handle({ type: 'diff', id: 'data' });
      expect(host.changes[0].items.map((i) => [i.path, i.exists])).toEqual([[p, true]]);
    });
  });

  it('askAi copies the prompt', async () => {
    await c.start();
    await c.handle({ type: 'askAi', id: 'api' });
    expect(host.copied).toHaveLength(1);
    expect(host.copied[0].startsWith('Box "api": the api\nFiles:\n@backend/routers/')).toBe(true);
    expect(host.copied[0]).toContain(`@${ITEMS}`);
  });

  it('tests lists test files importing the node', async () => {
    await c.start();
    await c.handle({ type: 'tests', id: 'data' });
    expect(host.picks).toHaveLength(1);
    expect(host.picks[0].title).toBe('Tests for data');
    expect(host.picks[0].paths).toContain('backend/tests/test_items.py');
  });

  it('tests lists the same files the test count counts', async () => {
    writeFileSync(join(dir, 'backend/conftest.py'), 'from services.items import load\n');
    writeFileSync(join(dir, 'frontend/lib/format_test.ts'), "import { fmt } from './format';\n");
    await c.start();
    const nodes = c.state.view!.nodes;
    for (const id of ['backend', 'frontend']) {
      await c.handle({ type: 'tests', id });
      const paths = host.picks.at(-1)!.paths;
      expect.soft(paths, id).toHaveLength(nodes.find((n) => n.id === id)!.testCount);
    }
    expect.soft(host.picks[0].paths).toContain('backend/conftest.py');
    expect(host.picks[1].paths).not.toContain('frontend/lib/format_test.ts');
  });

  it('remove asks first', async () => {
    await c.start();
    await c.handle({ type: 'remove', id: 'api' });
    expect(host.confirms).toEqual([]);
    expect(existsSync(join(dir, '.codemap/boxes/api.json'))).toBe(true);
  });

  it('removes an empty user box after confirmation, moving navigation up', async () => {
    await c.start();
    const { saveBox } = await import('@zoomout/core');
    await saveBox(dir, {
      id: 'ghosty', parent: 'backend', kind: 'module', name: { value: 'Ghosty', setBy: 'user' },
      description: { value: 'nothing here', setBy: 'user' }, files: [{ pattern: 'nope/**', setBy: 'user' }], inferredEdges: [],
    });
    await c.onMapChanged();
    await c.handle({ type: 'open', id: 'backend' });
    await c.handle({ type: 'open', id: 'ghosty' });
    host.answer = false;
    await c.handle({ type: 'remove', id: 'ghosty' });
    expect(host.confirms).toEqual(['Remove the empty box "Ghosty"?']);
    expect(existsSync(join(dir, '.codemap/boxes/ghosty.json'))).toBe(true);
    host.answer = true;
    await c.handle({ type: 'remove', id: 'ghosty' });
    expect(existsSync(join(dir, '.codemap/boxes/ghosty.json'))).toBe(false);
    expect(c.state.view?.boxId).toBe('backend');
  });

  it('starts when boxes appear later', async () => {
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-late-')));
    dirs.push(bare);
    cpSync(fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url)), bare, { recursive: true });
    const lc = new Controller(bare, host);
    await lc.start();
    expect(lc.state.status).toBe('empty');
    cpSync(join(dir, '.codemap'), join(bare, '.codemap'), { recursive: true });
    await lc.onMapChanged();
    expect(lc.state.status).toBe('ready');
    expect(lc.state.view?.boxId).toBe('app');
  });
});

describe('keeping one box', () => {
  const USERS = 'backend/routers/users.py';
  const API = 'frontend/lib/api.ts';
  const SERVICE = 'backend/services/items.py';
  const baselines = (): string => join(dir, '.codemap/.local/baseline');
  /** One AI turn over several files; `change` edits them on disk. */
  async function turnOver(turn: number, paths: string[], change: (p: string) => void = (p) => appendFileSync(join(dir, p), '\n')): Promise<void> {
    await c.onEvents([ev.start(turn), ...paths.map((p) => ev.edit(turn, p))]);
    for (const p of paths) change(p);
    await c.onFiles(paths, false);
    await c.onEvents([ev.end(turn)]);
  }
  const keep = (id: string): Promise<void> => c.handle({ type: 'keep', id });
  const badge = (id: string): string | null | undefined => c.state.deco?.nodes[id]?.badge;

  it('clears the box and its dots, and its parent once nothing is left inside', async () => {
    await c.start();
    await turnOver(1, [ITEMS, SERVICE, API]);
    appendFileSync(join(dir, USERS), '\n');
    await c.onFiles([USERS], false);
    await c.handle({ type: 'open', id: 'backend' });
    expect(c.state.deco?.nodes.api).toMatchObject({ badge: '~', outside: true });
    await keep('api');
    expect(c.state.deco?.nodes.api).toBeUndefined();
    expect(badge('data')).toBe('~');
    await c.handle({ type: 'crumb', id: 'app' });
    expect([badge('backend'), badge('frontend')]).toEqual(['~', '~']);
    await c.handle({ type: 'open', id: 'backend' });
    await keep('data');
    await c.handle({ type: 'crumb', id: 'app' });
    expect([badge('backend'), badge('frontend')]).toEqual([undefined, '~']);
    expect(c.state.turns).toMatchObject([{ turn: 1, files: 1, boxesChanged: 1 }]);
    const saved = JSON.parse(readFileSync(join(dir, '.codemap/.local/turns.json'), 'utf8'));
    expect(saved.turns.map((t: { files: Array<{ path: string }> }) => t.files.map((f) => f.path))).toEqual([[API]]);
    expect(saved.outside).toEqual({});
  });

  it('keeps one file of the open box', async () => {
    await c.start();
    await turnOver(1, [ITEMS, USERS]);
    await c.handle({ type: 'open', id: 'backend' });
    await c.handle({ type: 'open', id: 'api' });
    await keep(ITEMS);
    expect([badge(ITEMS), badge(USERS)]).toEqual([undefined, '~']);
  });

  it('counts each file once', async () => {
    await c.start();
    expect(c.state.filesLeft).toBe(0);
    await turnOver(1, [ITEMS]);
    await turnOver(2, [ITEMS]);
    appendFileSync(join(dir, ITEMS), '\n');
    appendFileSync(join(dir, USERS), '\n');
    await c.onFiles([ITEMS, USERS], false);
    expect(c.state.filesLeft).toBe(2);
    await c.handle({ type: 'selectTurn', turn: 1 });
    expect(c.state.filesLeft).toBe(2);
  });

  it('deletes the saved copies when the last file is kept', async () => {
    await c.start();
    await turnOver(1, [ITEMS, API]);
    await keep('backend');
    expect(existsSync(baselines())).toBe(true);
    await keep('frontend');
    expect(c.state.filesLeft).toBe(0);
    expect(c.state.turns).toEqual([]);
    expect(existsSync(baselines())).toBe(false);
  });

  it('does nothing while one turn is selected, or for a box that is not lit', async () => {
    await c.start();
    await turnOver(1, [ITEMS]);
    await keep('frontend');
    await keep('nowhere');
    expect(c.state.filesLeft).toBe(1);
    await c.handle({ type: 'selectTurn', turn: 1 });
    await keep('backend');
    expect(c.state.filesLeft).toBe(1);
    expect(existsSync(baselines())).toBe(true);
  });

  it('keeps a removed file', async () => {
    await c.start();
    await turnOver(1, [USERS], (p) => rmSync(join(dir, p)));
    await c.handle({ type: 'open', id: 'backend' });
    await c.handle({ type: 'open', id: 'api' });
    expect(c.state.deco?.ghosts.map((n) => n.id)).toEqual([USERS]);
    await keep(USERS);
    expect(c.state.deco?.ghosts).toEqual([]);
  });

  it('keeps Project files', async () => {
    await c.start();
    await turnOver(1, ['package.json', ITEMS], (p) => writeFileSync(join(dir, p), '# x\n'));
    await keep('project:app');
    expect(c.state.deco?.extras).toEqual([]);
    expect(badge('backend')).toBe('~');
  });

  it('diff and keep follow a regrouped file', async () => {
    await c.start();
    await turnOver(1, [ITEMS]);
    const file = join(dir, '.codemap/boxes/api.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), parent: 'frontend' }));
    await c.onMapChanged();
    expect([badge('backend'), badge('frontend')]).toEqual([undefined, '~']);
    await c.handle({ type: 'diff', id: 'frontend' });
    await c.handle({ type: 'diff', id: 'backend' });
    expect(host.changes.map((x) => x.items.map((i) => i.path))).toEqual([[ITEMS], []]);
    await keep('backend');
    expect(c.state.filesLeft).toBe(1);
    await keep('frontend');
    expect(c.state.filesLeft).toBe(0);
  });

  describe('when a file changes box', () => {
    const TOOL = 'tool.py'; // at the root, which no box claims
    const TEST = 'backend/tests/test_items.py';
    const write = (text: string) => (p: string): void => writeFileSync(join(dir, p), text);
    /** What a map refresh does when it sorts a file into a box. */
    async function sortInto(box: string, path: string): Promise<void> {
      const file = join(dir, `.codemap/boxes/${box}.json`);
      const b = JSON.parse(readFileSync(file, 'utf8'));
      writeFileSync(file, JSON.stringify({ ...b, files: [...b.files, { pattern: path, setBy: 'ai' }] }));
      await c.onMapChanged();
    }
    const lit = (): string[] => Object.entries(c.state.deco?.nodes ?? {}).filter(([, d]) => d.badge || d.outside).map(([id]) => id);

    it('the diff covers all that Keep accepts, for a file sorted between turns', async () => {
      await c.start();
      await turnOver(1, [TOOL], write('def tool():\n    return 1\n'));
      expect(lit()).toEqual(['unsorted:app']);
      await sortInto('data', TOOL);
      await turnOver(2, [TOOL]);
      expect(lit()).toEqual(['backend']);
      await c.handle({ type: 'open', id: 'backend' });
      await c.handle({ type: 'diff', id: 'data' });
      await c.handle({ type: 'open', id: 'data' });
      await c.handle({ type: 'diff', id: TOOL });
      const whole = [{ path: TOOL, baseline: null, exists: true }];
      expect(host.changes.map((x) => x.items)).toEqual([whole, whole]);
      await keep(TOOL);
      expect(c.state.filesLeft).toBe(0);
    });

    it('the diff covers all that Keep accepts, for a test that now tests another box', async () => {
      await c.start();
      const old = readFileSync(join(dir, TEST), 'utf8');
      await turnOver(1, [TEST], write('from routers.items import read_item\n'));
      await turnOver(2, [TEST]);
      await c.handle({ type: 'open', id: 'backend' });
      expect(lit()).toEqual(['api']);
      await c.handle({ type: 'diff', id: 'api' });
      expect(host.changes[0].items.map((i) => new BaselineStore(dir).get(i.baseline!))).toEqual([old]);
      await keep('api');
      expect(c.state.filesLeft).toBe(0);
    });

    it('a later hand edit does not split a file over two boxes', async () => {
      await c.start();
      await turnOver(1, [ITEMS]);
      await sortInto('data', ITEMS);
      appendFileSync(join(dir, ITEMS), '\n');
      await c.onFiles([ITEMS], false);
      await c.handle({ type: 'open', id: 'backend' });
      expect(lit()).toEqual(['data']);
      expect(c.state.deco?.nodes.data).toMatchObject({ badge: '~', outside: true });
    });

    it('an unsorted file that gets sorted stays lit', async () => {
      await c.start();
      await turnOver(1, [TOOL], write('x = 1\n'));
      await sortInto('data', TOOL);
      expect(lit()).toEqual(['backend']);
      expect(c.state.turns[0].boxesChanged).toBe(1);
      await keep('backend');
      expect(c.state.filesLeft).toBe(0);
    });

    it('the last unsorted file, deleted again, is a ghost that can be kept', async () => {
      await c.start();
      await turnOver(1, [TOOL], write('x = 1\n'));
      await turnOver(2, [TOOL], (p) => rmSync(join(dir, p)));
      expect(c.state.deco?.ghosts.map((n) => n.id)).toEqual([TOOL]);
      expect(badge(TOOL)).toBe('-');
      await keep(TOOL);
      expect([c.state.filesLeft, c.state.deco?.ghosts]).toEqual([0, []]);
    });

    it('a file added and deleted by hand is a ghost with a dot', async () => {
      await c.start();
      writeFileSync(join(dir, TOOL), 'x = 1\n');
      await c.onFiles([TOOL], false);
      rmSync(join(dir, TOOL));
      await c.onFiles([TOOL], false);
      expect(c.state.deco?.ghosts.map((n) => n.id)).toEqual([TOOL]);
      expect(c.state.deco?.nodes[TOOL]).toMatchObject({ badge: null, outside: true });
      await keep(TOOL);
      expect([c.state.filesLeft, c.state.deco?.ghosts]).toEqual([0, []]);
    });

    it('a mapped file deleted by hand shows as a ghost in its box', async () => {
      await c.start();
      rmSync(join(dir, USERS));
      await c.onFiles([USERS], false);
      await c.handle({ type: 'open', id: 'backend' });
      await c.handle({ type: 'open', id: 'api' });
      expect(c.state.deco?.ghosts.map((n) => n.id)).toEqual([USERS]);
    });
  });
});

describe('Controller without a saved map', () => {
  let bare: string;
  let bc: Controller;
  const setUp = (files?: Record<string, string>, limit?: number): void => {
    bare = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-folders-')));
    dirs.push(bare);
    if (!files) cpSync(fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url)), bare, { recursive: true });
    for (const [p, text] of Object.entries(files ?? {})) put(p, text);
    bc = new Controller(bare, host, limit);
  };
  const put = (p: string, text: string): void => { mkdirSync(join(bare, p, '..'), { recursive: true }); writeFileSync(join(bare, p), text); };
  const labels = (): string[] => bc.state.view?.nodes.map((n) => n.label) ?? [];
  const open = async (): Promise<void> => { await bc.start(); await bc.openPanel(); };
  const saveMap = (...names: string[]): void => {
    for (const n of names) cpSync(join(dir, '.codemap/boxes', `${n}.json`), join(bare, '.codemap/boxes', `${n}.json`));
  };

  it('reads nothing until the panel opens', async () => {
    setUp();
    const load = vi.spyOn(FolderModel, 'load');
    await bc.start();
    await bc.rebuild();
    expect(bc.state).toMatchObject({ status: 'empty', preview: false, view: null });
    expect(load).not.toHaveBeenCalled();
    load.mockRestore();
  });

  it('draws the folders and writes nothing', async () => {
    setUp();
    const before = listing(bare);
    await open();
    expect(bc.state).toMatchObject({ status: 'ready', preview: true, problems: [], turns: [], filesLeft: 0 });
    expect(bc.state.crumbs).toEqual([{ id: 'app', label: bare.split(/[\\/]/).pop() }]);
    expect(labels()).toEqual(expect.arrayContaining(['backend', 'frontend']));
    await bc.handle({ type: 'open', id: 'backend' });
    expect(bc.state.view?.boxId).toBe('backend');
    await bc.onEvents([ev.start(1), ev.edit(1, ITEMS)]);
    await bc.onFiles([ITEMS], false);
    await bc.onEvents([ev.end(1)]);
    for (const msg of [
      { type: 'keep' }, { type: 'rename', id: 'backend', name: 'Server' }, { type: 'remove', id: 'backend' },
      { type: 'diff', id: 'backend' }, { type: 'selectTurn', turn: 1 }, { type: 'tests', id: 'backend' }, { type: 'askAi', id: 'backend' },
    ] as const) await bc.handle(msg);
    await bc.onBranchSwitch();
    expect(bc.state).toMatchObject({ status: 'ready', preview: true, selectedTurn: null, turns: [] });
    expect(bc.state.crumbs.at(-1)?.label).toBe('backend');
    expect(host.picks).toHaveLength(1);
    expect(host.copied).toHaveLength(1);
    expect(host.changes).toEqual([]);
    expect(host.errors).toEqual([]);
    expect(listing(bare)).toEqual(before);
    expect(existsSync(join(bare, '.codemap'))).toBe(false);
  });

  it('follows edits', async () => {
    setUp();
    await open();
    put('worker/jobs/run.ts', 'export const run = 1;\n');
    await bc.onFiles(['worker'], false);
    expect(labels()).toContain('worker');
    await bc.handle({ type: 'open', id: 'worker' });
    rmSync(join(bare, 'worker'), { recursive: true });
    await bc.onFiles(['worker'], false);
    expect(labels()).not.toContain('worker');
    expect(bc.state.view?.boxId).toBe('app');
    put('.gitignore', 'frontend/\n');
    await bc.onFiles(['.gitignore'], false);
    expect(labels()).not.toContain('frontend');
  });

  it('does not ask to regroup boxes nobody grouped', async () => {
    setUp(Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`big/f${i}.ts`, 'export const a = 1;\n']).concat([['small/a.ts', 'export const a = 1;\n']])));
    await open();
    expect(labels()).toEqual(expect.arrayContaining(['big', 'small']));
    expect(bc.state.view?.nodes.flatMap((n) => n.flags)).toEqual([]);
  });

  it('keeps the folder map until the app box loads', async () => {
    setUp();
    await open();
    host.posts = [];
    saveMap('backend');
    await bc.onMapChanged();
    expect(bc.state).toMatchObject({ status: 'ready', preview: true, problems: [] });
    saveMap('app', 'frontend', 'api', 'data');
    await bc.onMapChanged();
    expect(bc.state).toMatchObject({ status: 'ready', preview: false });
    expect(host.posts.every((p) => p.status === 'ready' && p.view !== null)).toBe(true);
    await bc.onEvents([ev.start(1), ev.edit(1, ITEMS)]);
    appendFileSync(join(bare, ITEMS), '\n\ndef extra_fn():\n    return 1\n');
    await bc.onFiles([ITEMS], false);
    await bc.onEvents([ev.end(1)]);
    expect(bc.state.turns).toHaveLength(1);
    expect(bc.state.deco?.nodes.backend.badge).toBe('~');
  });

  it('draws the folders when the saved map has no app box yet, and says when the app box is broken', async () => {
    setUp();
    saveMap('backend');
    await open();
    expect(bc.state).toMatchObject({ status: 'ready', preview: true, problems: [] });
    writeFileSync(join(bare, '.codemap/boxes/app.json'), '{ nope');
    await bc.onMapChanged();
    expect(bc.state.preview).toBe(true);
    expect(bc.state.problems.map((p) => p.file)).toContain('app.json');
  });

  it('leaves a saved map alone', async () => {
    await c.start();
    await c.openPanel();
    expect(c.state).toMatchObject({ status: 'ready', preview: false });
    expect(c.state.crumbs[0].label).toBe('app');
  });

  it('says when there is no code, and draws the map once there is', async () => {
    setUp({ 'main.go': 'package main\n' });
    await open();
    expect(bc.state).toMatchObject({ status: 'unsupported', preview: false, view: null });
    put('web/a.ts', 'export const a = 1;\n');
    await bc.onFiles(['web/a.ts'], false);
    expect(bc.state).toMatchObject({ status: 'ready', preview: true });
    rmSync(join(bare, 'web'), { recursive: true });
    await bc.onFiles(['web'], false);
    expect(bc.state.status).toBe('unsupported');
  });

  it('says when the project is too large, and still takes a saved map', async () => {
    setUp(undefined, 2);
    await open();
    expect(bc.state).toMatchObject({ status: 'too-large', preview: false, view: null });
    saveMap('backend');
    await bc.onMapChanged();
    expect(bc.state.status).toBe('too-large');
    saveMap('app');
    await bc.onMapChanged();
    expect(bc.state).toMatchObject({ status: 'ready', preview: false });
  });

  it('says when reading failed, and rebuild tries again', async () => {
    setUp();
    const load = vi.spyOn(FolderModel, 'load').mockRejectedValueOnce(new Error('boom'));
    await open();
    load.mockRestore();
    expect(bc.state).toMatchObject({ status: 'failed', preview: false, view: null });
    await bc.rebuild();
    expect(bc.state).toMatchObject({ status: 'ready', preview: true });
    await bc.handle({ type: 'open', id: 'backend' });
    await bc.rebuild();
    expect(bc.state.view?.boxId).toBe('backend');
  });

  it('a saved map that could not be read is tried again too', async () => {
    const load = vi.spyOn(MapModel, 'load').mockRejectedValueOnce(new Error('boom'));
    await c.start();
    load.mockRestore();
    await c.openPanel();
    expect(c.state.status).toBe('failed');
    await c.rebuild();
    expect(c.state).toMatchObject({ status: 'ready', preview: false });
  });

  it('the setup buttons work in every state', async () => {
    for (const [files, limit] of [[undefined, undefined], [undefined, 2], [{ 'main.go': '' }, undefined]] as const) {
      setUp(files, limit);
      await open();
      await bc.handle({ type: 'setup' });
      await bc.handle({ type: 'copyMapCommand' });
    }
    await c.start();
    await c.handle({ type: 'setup' });
    await c.handle({ type: 'copyMapCommand' });
    expect([host.setups, host.commands]).toEqual([4, 4]);
  });
});

describe('Controller when the saved map goes away', () => {
  const map = (): string => join(dir, '.codemap');
  const save = (text: string): void => appendFileSync(join(dir, ITEMS), text);

  it('a branch without the map gets the folder map, and nothing is written', async () => {
    await c.start();
    await c.openPanel();
    await aiTurn();
    await c.handle({ type: 'selectTurn', turn: 1 });
    rmSync(map(), { recursive: true });
    await c.onBranchSwitch();
    expect(c.state).toMatchObject({ status: 'ready', preview: true, problems: [], turns: [], selectedTurn: null });
    expect(c.state.view?.nodes.length).toBeGreaterThan(0);
    await c.onEvents([ev.start(2), ev.edit(2, ITEMS)]);
    save('\nx = 1\n');
    await c.onFiles([ITEMS], false);
    await c.onEvents([ev.end(2)]);
    await c.handle({ type: 'keep' });
    expect(existsSync(map())).toBe(false);
  });

  it('a deleted map is noticed even when only a file save or a turn tells', async () => {
    const copy = join(dir, '..', `${dir.split(/[\\/]/).pop()}-map`);
    dirs.push(copy);
    cpSync(map(), copy, { recursive: true });
    await c.start();
    await c.openPanel();
    for (const tell of [
      async () => { save('\ny = 1\n'); await c.onFiles([ITEMS], false); },
      () => c.onEvents([ev.start(1), ev.edit(1, ITEMS), ev.end(1)]),
      () => c.onMapChanged(),
      () => c.rebuild(),
      () => c.openPanel(),
      () => c.handle({ type: 'keep' }),
    ]) {
      rmSync(map(), { recursive: true });
      await tell();
      expect(c.state).toMatchObject({ status: 'ready', preview: true, problems: [] });
      expect(existsSync(map())).toBe(false);
      cpSync(copy, map(), { recursive: true });
      await c.onMapChanged();
      expect(c.state).toMatchObject({ status: 'ready', preview: false });
    }
  });

  it('waits for the panel before drawing folders', async () => {
    await c.start();
    rmSync(map(), { recursive: true });
    await c.onMapChanged();
    expect(c.state).toMatchObject({ status: 'empty', view: null });
    await c.openPanel();
    expect(c.state).toMatchObject({ status: 'ready', preview: true });
  });

  it('keeps the map and the highlights while the app box is unreadable', async () => {
    await c.start();
    await aiTurn();
    const app = join(map(), 'boxes/app.json');
    const good = readFileSync(app, 'utf8');
    writeFileSync(app, good.slice(0, 20));
    for (const step of [() => c.onMapChanged(), () => c.rebuild()]) {
      await step();
      expect(c.state).toMatchObject({ status: 'ready', preview: false });
      expect(c.state.view?.nodes.map((n) => n.id)).toEqual(expect.arrayContaining(['backend', 'frontend']));
      expect(c.state.problems.map((p) => p.file)).toContain('app.json');
      expect(c.state.turns).toHaveLength(1);
    }
    writeFileSync(app, good);
    await c.onMapChanged();
    expect(c.state.problems).toEqual([]);
  });

  it('keeps the folder map when the app box breaks while the saved map loads', async () => {
    const boxes = join(map(), 'boxes');
    const app = readFileSync(join(boxes, 'app.json'), 'utf8');
    rmSync(join(boxes, 'app.json'));
    await c.start();
    await c.openPanel();
    expect(c.state.preview).toBe(true);
    writeFileSync(join(boxes, 'app.json'), app);
    const real = MapModel.load.bind(MapModel);
    const load = vi.spyOn(MapModel, 'load').mockImplementationOnce(async (r) => { writeFileSync(join(boxes, 'app.json'), '{'); return real(r); });
    await c.onMapChanged();
    load.mockRestore();
    expect(c.state).toMatchObject({ status: 'ready', preview: true });
    expect(c.state.view?.nodes.length).toBeGreaterThan(0);
    writeFileSync(join(boxes, 'app.json'), app);
    await c.onMapChanged();
    expect(c.state.preview).toBe(false);
  });

  it('says reading failed when the code is listed but cannot be opened, or the folder is gone', async () => {
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-noread-')));
    dirs.push(bare);
    const gone = new Controller(join(bare, 'gone'), host);
    await gone.start();
    await gone.openPanel();
    expect(gone.state.status).toBe('failed');
    const file = join(bare, 'a.ts');
    writeFileSync(file, 'export const a = 1;\n');
    if (process.platform === 'win32') execFileSync('icacls', [file, '/deny', '*S-1-1-0:(RD)']); else chmodSync(file, 0o200);
    const locked = new Controller(bare, host);
    await locked.start();
    await locked.openPanel();
    expect(locked.state).toMatchObject({ status: 'failed', view: null });
  });
});
