import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appendFileSync, cpSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveBox } from '@zoomout/core';
import type { Box } from '@zoomout/core';
import { MapModel } from '../src/model.js';

const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url));
let dir: string;
const dirs: string[] = [];
beforeEach(async () => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-model-')));
  dirs.push(dir);
  cpSync(FIXTURE, dir, { recursive: true });
  const f = (v: string) => ({ value: v, setBy: 'ai' as const });
  const box = (id: string, parent: string | null, kind: Box['kind'], pats: string[]): Box => ({
    id, parent, kind, name: f(id), description: f(`the ${id}`),
    files: pats.map((p) => ({ pattern: p, setBy: 'ai' as const })), inferredEdges: [],
  });
  for (const b of [
    box('app', null, 'app', []), box('frontend', 'app', 'area', ['frontend/**']), box('backend', 'app', 'area', ['backend/**']),
    box('api', 'backend', 'module', ['backend/routers/**']), box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
  ]) await saveBox(dir, b);
});
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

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
