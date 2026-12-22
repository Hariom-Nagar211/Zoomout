import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildView } from '../src/map/view.js';
import { folderMap } from '../src/map/folders.js';
import { MAX_CHILD_BOXES } from '../src/limits.js';
import { isTestFile, probeSize } from '../src/scan.js';
import type { CodeMap, ParsedFile, StructureIndex } from '../src/types.js';

const pf = (path: string): ParsedFile => ({ path, lang: 'ts', isTest: isTestFile(path), parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h' });
const idx = (paths: string[]): StructureIndex => ({ root: '/x', files: Object.fromEntries(paths.map((p) => [p, pf(p)])), edges: [] });
const kids = (map: CodeMap, id: string): string[] => Object.values(map.boxes).filter((b) => b.parent === id).map((b) => b.name.value).sort();
const byName = (map: CodeMap, name: string) => Object.values(map.boxes).filter((b) => b.name.value === name);
/** `n` folders, where folder i holds i + 1 files. */
const folders = (n: number): string[] => Array.from({ length: n }, (_, i) => Array.from({ length: i + 1 }, (_, k) => `d${i}/f${k}.ts`)).flat();

describe('folderMap', () => {
  it('skips folders that hold only one folder', () => {
    const files = ['core', 'plugin', 'vscode'].map((p) => `packages/${p}/src/main.ts`);
    const { map, assignment } = folderMap(idx(files), 'shop');
    expect(map.boxes.app).toMatchObject({ parent: null, kind: 'app', name: { value: 'shop' } });
    expect(kids(map, 'app')).toEqual(['core', 'plugin', 'vscode']);
    const [core] = byName(map, 'core');
    expect(core).toMatchObject({ kind: 'area', description: { value: 'packages/core' } });
    expect(kids(map, core.id)).toEqual([]);
    expect(buildView(map, idx(files), assignment, core.id).nodes.map((n) => n.id)).toEqual(['packages/core/src/main.ts']);
  });

  it('keeps the 6 fullest folders and groups the rest', () => {
    const { map } = folderMap(idx(folders(9)), 'x');
    expect(kids(map, 'app')).toEqual(['Other folders', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']);
    const [other] = byName(map, 'Other folders');
    expect(kids(map, other.id)).toEqual(['d0', 'd1', 'd2']);
    expect(other.description.value).toBe('3 smaller folders');
    expect(kids(folderMap(idx(folders(7)), 'x').map, 'app')).toHaveLength(7);
  });

  it('never puts more than 7 boxes in a view', () => {
    const { map } = folderMap(idx(folders(30)), 'x');
    for (const id of Object.keys(map.boxes)) expect(kids(map, id).length, id).toBeLessThanOrEqual(MAX_CHILD_BOXES);
    expect(Object.values(map.boxes).filter((b) => /^d\d+$/.test(b.name.value))).toHaveLength(30);
  });

  it('a folder named app gets its own id', () => {
    const { map, assignment } = folderMap(idx(['app/page.ts', 'lib/x.ts']), 'x');
    const [app] = byName(map, 'app');
    expect(app.id).not.toBe('app');
    expect(app.parent).toBe('app');
    expect(assignment.byFile['app/page.ts']).toBe(app.id);
  });

  it('gives folders with alike names different, valid ids', () => {
    const { map, assignment } = folderMap(idx(['a/b/1.ts', 'a/c/1.ts', 'a-b/2.ts', 'A.B/3.ts', '(x)/4.ts', '日本/5.ts']), 'x');
    const owners = ['a/b/1.ts', 'a-b/2.ts', 'A.B/3.ts', '(x)/4.ts', '日本/5.ts'].map((p) => assignment.byFile[p]);
    expect(new Set(owners).size).toBe(5);
    for (const id of Object.keys(map.boxes)) expect(id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
  });

  it('puts every code file in exactly one box, whatever its folder is called', () => {
    const files = ['index.ts', 'app/[id]/page.ts', 'app/(group)/page.ts', 'app/layout.ts', 'lib/a.ts', 'lib/a.test.ts', 'tests/only.ts'];
    const { map, assignment } = folderMap(idx(files), 'x');
    expect(Object.keys(assignment.byFile).sort()).toEqual(files.filter((f) => !isTestFile(f)).sort());
    expect(assignment.unsorted).toEqual({});
    expect(assignment.byFile['index.ts']).toBe('app');
    expect(map.boxes[assignment.byFile['app/[id]/page.ts']].name.value).toBe('[id]');
    expect(map.boxes[assignment.byFile['app/(group)/page.ts']].name.value).toBe('(group)');
    expect(byName(map, 'tests')).toEqual([]);
  });

  it('gives the same map for the same files in any order', () => {
    const files = [...folders(12), 'a/b/1.ts', 'a-b/2.ts'];
    expect(folderMap(idx([...files].reverse()), 'x')).toEqual(folderMap(idx(files), 'x'));
  });

  it('keeps folder ids when a file count changes the ranking', () => {
    const ids = (files: string[]) => folderMap(idx(files), 'x').assignment.byFile;
    const files = ['a/b/1.ts', 'a/c/1.ts', 'a-b/2.ts'];
    const more = ids([...files, 'a-b/3.ts', 'a-b/4.ts']);
    for (const [f, id] of Object.entries(ids(files))) expect(more[f]).toBe(id);
  });
});

describe('probeSize', () => {
  const probe = async (files: string[], limit?: number, maxEntries?: number): Promise<string> => {
    const dir = mkdtempSync(join(tmpdir(), 'zo-probe-'));
    try {
      for (const f of files) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), 'x'); }
      return await probeSize(dir, limit, maxEntries);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  it('tells whether there is code to map', async () => {
    expect(await probe(['a.ts'])).toBe('ok');
    expect(await probe(['a.css'])).toBe('none');
    expect(await probe(['a.test.ts'])).toBe('none');
    expect(await probe([])).toBe('none');
  });
  it('fails when the folder cannot be read', async () => {
    await expect(probeSize(join(tmpdir(), 'zo-probe-not-there'))).rejects.toThrow();
  });
  it('tells when there is too much', async () => {
    expect(await probe(['a.ts', 'b.ts', 'c.ts'], 2)).toBe('too-large');
    expect(await probe(['a.ts', 'b.ts'], 2)).toBe('ok');
    expect(await probe(['a.css', 'b.css', 'c.css', 'd.ts'], 2, 3)).toBe('too-large');
  });
});
