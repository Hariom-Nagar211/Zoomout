import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { saveBox } from '@zoomout/core';
import * as core from '@zoomout/core';
import { MapModel, diffSnapshots } from '../src/model.js';
import { cleanDirs, makeMiniApp } from './helpers.js';

let dir: string;
const dirs: string[] = [];
vi.mock('@zoomout/core', async (original) => {
  const real = await original<typeof import('@zoomout/core')>();
  return { ...real, listOtherFiles: vi.fn(real.listOtherFiles), pickOtherFiles: vi.fn(real.pickOtherFiles) };
});
beforeEach(async () => { dir = await makeMiniApp('zoomout-model-', dirs); });
afterEach(() => cleanDirs(dirs));

describe('MapModel', () => {
  it('loads contents and assignment', async () => {
    const m = await MapModel.load(dir);
    const s = m.snapshot;
    expect(s.contents.get('backend/routers/items.py')).toBe(readFileSync(join(dir, 'backend/routers/items.py'), 'utf8'));
    expect(s.assignment.byFile['backend/routers/items.py']).toBe('api');
    expect(s.problems).toEqual([]);
  });

  it('applies a file edit and keeps the old snapshot untouched', async () => {
    const m = await MapModel.load(dir);
    const before0 = m.snapshot;
    const oldText = before0.contents.get('backend/routers/items.py');
    appendFileSync(join(dir, 'backend/routers/items.py'), '\n\ndef brand_new_fn():\n    return 1\n');
    const r = await m.applyFileChanges(['backend/routers/items.py']);
    expect(r.before).toBe(before0);
    expect(r.before.contents.get('backend/routers/items.py')).toBe(oldText);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].status).toBe('changed');
    expect(r.changes[0].symbolsAdded.map((s) => s.name)).toContain('brand_new_fn');
    expect(r.after.contents.get('backend/routers/items.py')).toContain('brand_new_fn');
    expect(m.snapshot).toBe(r.after);
  });

  it('handles a deleted folder given as an absolute path', async () => {
    const m = await MapModel.load(dir);
    const under = Object.keys(m.snapshot.index.files).filter((p) => p.startsWith('frontend/lib/'));
    expect(under.length).toBeGreaterThan(0);
    rmSync(join(dir, 'frontend', 'lib'), { recursive: true, force: true });
    const r = await m.applyFileChanges([join(dir, 'frontend', 'lib')]);
    expect(r.changes.filter((c) => c.status === 'removed').map((c) => c.path).sort()).toEqual(under.sort());
    for (const p of under) expect(r.after.contents.has(p)).toBe(false);
  });

  it('reloadMap picks up box edits and rebuild re-reads everything', async () => {
    const m = await MapModel.load(dir);
    const f = (v: string) => ({ value: v, setBy: 'ai' as const });
    await saveBox(dir, { id: 'frontend', parent: 'app', kind: 'area', name: f('frontend'), description: f('changed'), files: [{ pattern: 'frontend/**', setBy: 'ai' }], inferredEdges: [] });
    await m.reloadMap();
    expect(m.snapshot.map.boxes['frontend'].description.value).toBe('changed');
    await m.rebuild();
    expect(m.snapshot.contents.size).toBe(Object.keys(m.snapshot.index.files).length);
  });
});

describe('MapModel with files the index leaves out', () => {
  const put = (p: string, t: string): void => { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), t); };
  const seen = (r: { changes: Array<{ path: string; status: string }> }): string[] => r.changes.map((c) => `${c.status} ${c.path}`);

  it('reports adding, editing and deleting a stylesheet', async () => {
    const m = await MapModel.load(dir);
    put('frontend/style.css', 'a {}');
    expect(seen(await m.applyFileChanges(['frontend/style.css']))).toEqual(['added frontend/style.css']);
    put('frontend/style.css', 'b {}');
    const r = await m.applyFileChanges(['frontend/style.css']);
    expect(seen(r)).toEqual(['changed frontend/style.css']);
    expect(r.before.others.get('frontend/style.css')?.text).toBe('a {}');
    expect(r.after.others.get('frontend/style.css')?.text).toBe('b {}');
    rmSync(join(dir, 'frontend/style.css'));
    expect(seen(await m.applyFileChanges(['frontend/style.css']))).toEqual(['removed frontend/style.css']);
  });

  it('reports every file of a deleted folder', async () => {
    put('db/a.sql', 'x');
    put('db/sub/b.sql', 'y');
    const m = await MapModel.load(dir);
    rmSync(join(dir, 'db'), { recursive: true });
    expect(seen(await m.applyFileChanges(['db']))).toEqual(['removed db/a.sql', 'removed db/sub/b.sql']);
  });

  it('reports every file of a created folder, code and other alike', async () => {
    const m = await MapModel.load(dir);
    put('extra/a.sql', 'x');
    put('extra/b.py', 'x = 1\n');
    expect(seen(await m.applyFileChanges(['extra']))).toEqual(['added extra/a.sql', 'added extra/b.py']);
  });

  it('a file crossing the size limit is one change', async () => {
    const m = await MapModel.load(dir);
    const p = 'backend/routers/items.py';
    const old = readFileSync(join(dir, p), 'utf8');
    put(p, '#'.repeat(1_000_001));
    expect(seen(await m.applyFileChanges([p]))).toEqual([`changed ${p}`]);
    // Opened while too big, the file starts outside the index and moves into it.
    const big = await MapModel.load(dir);
    expect(big.snapshot.others.has(p)).toBe(true);
    put(p, old);
    expect(seen(await big.applyFileChanges([p]))).toEqual([`changed ${p}`]);
    expect(big.snapshot.others.has(p)).toBe(false);
    expect(big.snapshot.index.files[p]).toBeDefined();
  });

  it('leaves the code index alone when only other files change', async () => {
    const m = await MapModel.load(dir);
    put('frontend/style.css', 'a {}');
    const r = await m.applyFileChanges(['frontend/style.css']);
    expect(r.after.index).toBe(r.before.index);
    expect(r.after.assignment).toBe(r.before.assignment);
  });

  it('looks an ignored file up once, until .gitignore changes', async () => {
    put('.gitignore', '*.log\n');
    const m = await MapModel.load(dir);
    const list = vi.mocked(core.pickOtherFiles);
    put('out.log', '1');
    list.mockClear();
    expect(seen(await m.applyFileChanges(['out.log']))).toEqual([]);
    expect(list).toHaveBeenCalledTimes(1);
    put('out.log', '2');
    expect(seen(await m.applyFileChanges(['out.log']))).toEqual([]);
    expect(list).toHaveBeenCalledTimes(1);
    put('.gitignore', '');
    await m.applyFileChanges(['.gitignore']);
    put('out.log', '3');
    expect(seen(await m.applyFileChanges(['out.log']))).toEqual(['changed out.log']);
  });

  it('never looks inside an ignored folder twice, whatever the file names', async () => {
    put('.gitignore', 'dist/\n');
    const m = await MapModel.load(dir);
    const pick = vi.mocked(core.pickOtherFiles);
    const list = vi.mocked(core.listOtherFiles);
    for (let i = 0; i < 20; i++) put(`dist/a.${i}.css`, 'x');
    pick.mockClear();
    list.mockClear();
    await m.applyFileChanges(Array.from({ length: 20 }, (_, i) => `dist/a.${i}.css`));
    expect(pick).toHaveBeenCalledTimes(1);
    put('dist/deep/b.9.map', 'x');
    expect(seen(await m.applyFileChanges(['dist/deep', 'dist/deep/b.9.map']))).toEqual([]);
    expect(pick).toHaveBeenCalledTimes(1);
    expect(list).not.toHaveBeenCalled();
  });

  it('forgets files that become ignored, without calling them deleted', async () => {
    const m = await MapModel.load(dir);
    const start = m.snapshot;
    put('dist/site.css', 'x');
    put('dist/main.js', 'export const a = 1;\n');
    expect(seen(await m.applyFileChanges(['dist/site.css', 'dist/main.js']))).toEqual(['added dist/main.js', 'added dist/site.css']);
    const built = m.snapshot;
    put('.gitignore', '.next/\ndist/\n');
    const r = await m.applyFileChanges(['.gitignore']);
    expect(seen(r)).toEqual(['changed .gitignore']);
    expect(diffSnapshots(start, r.after).map((c) => c.path)).toEqual(['.gitignore']);
    expect(diffSnapshots(built, r.after).map((c) => c.path)).toEqual(['.gitignore']);
    put('dist/site.css', 'y');
    put('dist/main.js', 'export const a = 2;\n');
    expect(seen(await m.applyFileChanges(['dist/site.css', 'dist/main.js']))).toEqual([]);
  });

  it('takes in files that stop being ignored, without calling them new', async () => {
    put('.gitignore', '*.log\ngen/\n');
    put('out.log', '1');
    put('gen/a.py', 'x = 1\n');
    const m = await MapModel.load(dir);
    const start = m.snapshot;
    put('.gitignore', '');
    expect(seen(await m.applyFileChanges(['.gitignore']))).toEqual(['changed .gitignore']);
    expect(m.snapshot.index.files['gen/a.py']).toBeDefined();
    put('out.log', '2');
    expect(seen(await m.applyFileChanges(['out.log']))).toEqual(['changed out.log']);
    expect(diffSnapshots(start, m.snapshot).map((c) => `${c.status} ${c.path}`)).toEqual(['changed .gitignore', 'changed out.log']);
  });

  it('still reports a file created just as .gitignore changed', async () => {
    const m = await MapModel.load(dir);
    put('.gitignore', '.next/\n*.tmp\n');
    put('late.css', 'x');
    await m.applyFileChanges(['.gitignore']);
    const start = await MapModel.load(dir);
    expect(start.snapshot.others.has('late.css')).toBe(true);
    const before = m.snapshot;
    const r = await m.applyFileChanges(['late.css']);
    expect(r.after.revealed.has('late.css')).toBe(false);
    expect(before.revealed.has('late.css')).toBe(true);
  });
});
