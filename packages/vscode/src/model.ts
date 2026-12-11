import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { assignFiles, buildIndex, diffIndex, loadMap, toPosix, updateIndex } from '@zoomout/core';
import type { CodeMap, FileAssignment, FileChange, MapProblem, StructureIndex } from '@zoomout/core';

export interface Snapshot { index: StructureIndex; map: CodeMap; assignment: FileAssignment; contents: ReadonlyMap<string, string>; problems: MapProblem[]; }

async function readText(root: string, path: string): Promise<string | null> {
  try { return await readFile(join(root, path), 'utf8'); } catch { return null; }
}

async function readAll(root: string, index: StructureIndex): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(Object.keys(index.files).map(async (p) => {
    const t = await readText(root, p);
    if (t !== null) out.set(p, t);
  }));
  return new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)));
}

export class MapModel {
  private snap: Snapshot;
  private constructor(private readonly root: string, snap: Snapshot) { this.snap = snap; }

  static async load(root: string): Promise<MapModel> {
    return new MapModel(root, await MapModel.fresh(root));
  }

  private static async fresh(root: string): Promise<Snapshot> {
    const index = await buildIndex(root);
    const contents = await readAll(root, index);
    const { map, problems } = await loadMap(root);
    return { index, map, assignment: assignFiles(map, index), contents, problems };
  }

  get snapshot(): Snapshot { return this.snap; }

  async applyFileChanges(paths: string[]): Promise<{ before: Snapshot; after: Snapshot; changes: FileChange[] }> {
    const before = this.snap;
    const rel = paths.map((p) => (isAbsolute(p) ? toPosix(relative(this.root, p)) : toPosix(p)));
    const index = await updateIndex(before.index, rel);
    const changes = diffIndex(before.index, index);
    const contents = new Map(before.contents);
    for (const c of changes) {
      if (c.status === 'removed') { contents.delete(c.path); continue; }
      const t = await readText(this.root, c.path);
      if (t === null) contents.delete(c.path); else contents.set(c.path, t);
    }
    const after: Snapshot = { index, map: before.map, assignment: assignFiles(before.map, index), contents, problems: before.problems };
    this.snap = after;
    return { before, after, changes };
  }

  async reloadMap(): Promise<void> {
    const { map, problems } = await loadMap(this.root);
    this.snap = { ...this.snap, map, problems, assignment: assignFiles(map, this.snap.index) };
  }

  async rebuild(): Promise<void> {
    this.snap = await MapModel.fresh(this.root);
  }
}
