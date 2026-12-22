import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import {
  MAX_FILE_BYTES, assignFiles, buildIndex, detectLang, diffIndex, listOtherFiles, loadMap, toPosix, updateIndex,
} from '@zoomout/core';
import type { CodeMap, FileAssignment, FileChange, MapProblem, StructureIndex } from '@zoomout/core';
import { readOthers } from './others.js';
import type { OtherFile } from './others.js';

export interface Snapshot {
  index: StructureIndex; map: CodeMap; assignment: FileAssignment; contents: ReadonlyMap<string, string>; problems: MapProblem[];
  /** Files git does not ignore that the index does not hold: other languages, config, and code files over the size limit. */
  others: ReadonlyMap<string, OtherFile>;
}

/** Every file that differs between two snapshots, sorted by path. Files outside the index carry no symbols. */
export function diffSnapshots(before: Snapshot, after: Snapshot): FileChange[] {
  const out = new Map(diffIndex(before.index, after.index).map((c) => [c.path, c]));
  const other = (path: string, status: FileChange['status']): void => {
    // A code file crossing the size limit leaves one record and enters the other: that is one change.
    out.set(path, { path, status: out.has(path) ? 'changed' : status, symbolsAdded: [], symbolsRemoved: [], symbolsChanged: [] });
  };
  if (before.others !== after.others) {
    for (const [p, f] of before.others) {
      const now = after.others.get(p);
      if (!now) other(p, 'removed'); else if (now.hash !== f.hash) other(p, 'changed');
    }
    for (const p of after.others.keys()) if (!before.others.has(p)) other(p, 'added');
  }
  return [...out.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

async function kindOnDisk(file: string): Promise<{ kind: 'file' | 'dir' | 'gone'; size: number }> {
  try {
    const st = await stat(file);
    return { kind: st.isFile() ? 'file' : st.isDirectory() ? 'dir' : 'gone', size: st.size };
  } catch { return { kind: 'gone', size: 0 }; }
}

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
  /** Paths git was found to ignore, so build output is not looked up again; forgotten when a .gitignore changes. */
  private readonly ignored = new Set<string>();
  private constructor(private readonly root: string, snap: Snapshot) { this.snap = snap; }

  static async load(root: string): Promise<MapModel> {
    return new MapModel(root, await MapModel.fresh(root));
  }

  private static async fresh(root: string): Promise<Snapshot> {
    const index = await buildIndex(root);
    const contents = await readAll(root, index);
    const others = await readOthers(root, (await listOtherFiles(root)).filter((p) => !index.files[p]), new Map());
    const { map, problems } = await loadMap(root);
    return { index, map, assignment: assignFiles(map, index), contents, problems, others };
  }

  get snapshot(): Snapshot { return this.snap; }

  async applyFileChanges(paths: string[]): Promise<{ before: Snapshot; after: Snapshot; changes: FileChange[] }> {
    const before = this.snap;
    const rel = [...new Set(paths.map((p) => (isAbsolute(p) ? toPosix(relative(this.root, p)) : toPosix(p))))];
    if (rel.some((p) => p === '.gitignore' || p.endsWith('/.gitignore'))) this.ignored.clear();

    // Only paths that can touch code reach the index, so editing a stylesheet never re-parses anything.
    const onDisk = new Map(await Promise.all(rel.map(async (p) => [p, await kindOnDisk(join(this.root, p))] as const)));
    const indexed = Object.keys(before.index.files);
    const code = rel.filter((p) => detectLang(p) !== null || before.index.files[p] !== undefined
      || onDisk.get(p)!.kind === 'dir' || indexed.some((f) => f.startsWith(`${p}/`)));
    const index = code.length > 0 ? await updateIndex(before.index, code) : before.index;
    const others = await this.updateOthers(before, index, rel, onDisk);

    const contents = new Map(before.contents);
    for (const c of diffIndex(before.index, index)) {
      if (c.status === 'removed') { contents.delete(c.path); continue; }
      const t = await readText(this.root, c.path);
      if (t === null) contents.delete(c.path); else contents.set(c.path, t);
    }
    const assignment = index === before.index ? before.assignment : assignFiles(before.map, index);
    const after: Snapshot = { index, map: before.map, assignment, contents, problems: before.problems, others };
    this.snap = after;
    return { before, after, changes: diffSnapshots(before, after) };
  }

  private async updateOthers(
    before: Snapshot, index: StructureIndex, rel: string[], onDisk: ReadonlyMap<string, { kind: string; size: number }>,
  ): Promise<ReadonlyMap<string, OtherFile>> {
    const read = new Set<string>();
    const unknown: string[] = [];
    for (const p of rel) {
      const known = [...before.others.keys()].filter((f) => f === p || f.startsWith(`${p}/`));
      for (const f of known) read.add(f);
      const { kind, size } = onDisk.get(p)!;
      // A code file belongs here only when it is too big for the index.
      const candidate = kind === 'dir' || (kind === 'file' && (detectLang(p) === null || size > MAX_FILE_BYTES));
      if (candidate && !before.others.has(p) && !this.ignored.has(p)) unknown.push(p);
    }
    if (unknown.length > 0) {
      const listed = await listOtherFiles(this.root);
      for (const p of unknown) {
        const found = listed.filter((f) => p === '' || f === p || f.startsWith(`${p}/`));
        for (const f of found) read.add(f);
        if (found.length === 0 && onDisk.get(p)!.kind === 'file') this.ignored.add(p);
      }
    }
    for (const f of Object.keys(index.files)) read.delete(f);
    const moved = [...before.others.keys()].filter((f) => index.files[f] !== undefined);
    if (read.size === 0 && moved.length === 0) return before.others;
    const others = await readOthers(this.root, [...read].sort(), before.others);
    for (const f of moved) others.delete(f);
    return others;
  }

  async reloadMap(): Promise<void> {
    const { map, problems } = await loadMap(this.root);
    this.snap = { ...this.snap, map, problems, assignment: assignFiles(map, this.snap.index) };
  }

  async rebuild(): Promise<void> {
    this.snap = await MapModel.fresh(this.root);
  }
}
