import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapModel } from '../src/model.js';
import { appendFileSync, cpSync, rmSync, writeFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
    expect(c.state.outsideCount).toBe(1);
    // the checkout: files change quietly and a box file changes on disk
    appendFileSync(join(dir, 'frontend/lib/api.ts'), '\nexport const z = 1;\n');
    await c.onFiles(['frontend/lib/api.ts'], true);
    expect(c.state.outsideCount).toBe(1);
    const boxFile = join(dir, '.codemap/boxes/backend.json');
    const box = JSON.parse(readFileSync(boxFile, 'utf8'));
    box.name.value = 'Server side';
    writeFileSync(boxFile, JSON.stringify(box));
    await c.onBranchSwitch();
    expect(c.state.turns).toEqual([]);
    expect(c.state.outsideCount).toBe(0);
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
    expect(c.state.outsideCount).toBe(1);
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
