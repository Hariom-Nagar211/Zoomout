import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import {
  MAX_FILE_BYTES, assignFiles, buildIndex, detectLang, diffIndex, listOtherFiles, listSourceFiles, loadMap, pickOtherFiles,
  toPosix, updateIndex,
} from '@zoomout/core';
import type { CodeMap, FileAssignment, FileChange, MapProblem, StructureIndex } from '@zoomout/core';
import { readOthers } from './others.js';
import type { OtherFile } from './others.js';

export interface Snapshot {
  index: StructureIndex; map: CodeMap; assignment: FileAssignment; contents: ReadonlyMap<string, string>; problems: MapProblem[];
  /** Files git does not ignore that the index does not hold: other languages, config, and code files over the size limit. */
  others: ReadonlyMap<string, OtherFile>;
  /** Files still on disk that a .gitignore change took off the map: not deletions. */
  hidden: ReadonlySet<string>;
  /** Files a .gitignore change brought onto the map, with their content hash at that moment: not additions. */
  revealed: ReadonlyMap<string, string>;
}

const hashOf = (index: StructureIndex, others: ReadonlyMap<string, OtherFile>, path: string): string | undefined =>
  index.files[path]?.contentHash ?? others.get(path)?.hash;
/** Stands for a file's content; undefined when the snapshot does not hold the file. */
export const contentOf = (snap: Snapshot, path: string): string | undefined => hashOf(snap.index, snap.others, path);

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
  for (const [path, c] of out) {
    if (c.status === 'removed' && after.hidden.has(path)) out.delete(path);
    const revealed = c.status === 'added' ? after.revealed.get(path) : undefined;
    if (revealed === undefined) continue;
    if (revealed === hashOf(after.index, after.others, path)) out.delete(path);
    else out.set(path, { path, status: 'changed', symbolsAdded: [], symbolsRemoved: [], symbolsChanged: [] });
  }
  return [...out.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** `snap` with `paths` as they are in `from`: their content, imports and calls, and box; or gone, when `from` lacks them. */
export function withFilesFrom(snap: Snapshot, from: Snapshot, paths: ReadonlySet<string>): Snapshot {
  const files = { ...snap.index.files };
  const contents = new Map(snap.contents);
  const others = new Map(snap.others);
  for (const p of paths) {
    const file = from.index.files[p], text = from.contents.get(p), other = from.others.get(p);
    if (file) files[p] = file; else delete files[p];
    if (text !== undefined) contents.set(p, text); else contents.delete(p);
    if (other) others.set(p, other); else others.delete(p);
  }
  const edges = [...snap.index.edges.filter((e) => !paths.has(e.from)), ...from.index.edges.filter((e) => paths.has(e.from))];
  const index = { ...snap.index, files, edges };
  return { ...snap, index, contents, others, assignment: assignFiles(snap.map, index) };
}

export const isGitignore = (p: string): boolean => p === '.gitignore' || p.endsWith('/.gitignore');
/** Every folder holding one of the files. */
export function foldersOf(files: Iterable<string>): Set<string> {
  const out = new Set<string>(['']);
  for (const f of files) {
    for (let i = f.lastIndexOf('/'); i > 0; i = f.lastIndexOf('/', i - 1)) {
      const d = f.slice(0, i);
      if (out.has(d)) break; // its parents are in already
      out.add(d);
    }
  }
  return out;
}

export async function kindOnDisk(file: string): Promise<{ kind: 'file' | 'dir' | 'gone'; size: number }> {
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
  /** Files and folders git was found to ignore, so build output is not looked up again; forgotten when a .gitignore changes. */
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
    return { index, map, assignment: assignFiles(map, index), contents, problems, others, hidden: new Set(), revealed: new Map() };
  }

  get snapshot(): Snapshot { return this.snap; }

  async applyFileChanges(paths: string[]): Promise<{ before: Snapshot; after: Snapshot; changes: FileChange[] }> {
    const before = this.snap;
    const rel = [...new Set(paths.map((p) => (isAbsolute(p) ? toPosix(relative(this.root, p)) : toPosix(p))))];

    // Only paths that can touch code reach the index, so editing a stylesheet never re-parses anything.
    const onDisk = new Map(await Promise.all(rel.map(async (p) => [p, await kindOnDisk(join(this.root, p))] as const)));
    const codeFolders = foldersOf(Object.keys(before.index.files));
    const code = rel.filter((p) => detectLang(p) !== null || before.index.files[p] !== undefined
      || onDisk.get(p)!.kind === 'dir' || codeFolders.has(p));
    let index = code.length > 0 ? await updateIndex(before.index, code) : before.index;
    let others: ReadonlyMap<string, OtherFile>;
    let hidden = before.hidden;
    const revealed = new Map(before.revealed);
    if (rel.some(isGitignore)) ({ index, others, hidden } = await this.relist(before, index, rel, revealed));
    else others = await this.updateOthers(before, index, rel, onDisk);
    // An event for a file that still has its first content means it was just written: it is new after all.
    if (!rel.some(isGitignore)) for (const p of rel) if (revealed.get(p) === hashOf(index, others, p)) revealed.delete(p);
    for (const p of revealed.keys()) if (hashOf(index, others, p) === undefined) revealed.delete(p);

    const contents = new Map(before.contents);
    for (const c of diffIndex(before.index, index)) {
      if (c.status === 'removed') { contents.delete(c.path); continue; }
      const t = await readText(this.root, c.path);
      if (t === null) contents.delete(c.path); else contents.set(c.path, t);
    }
    const assignment = index === before.index ? before.assignment : assignFiles(before.map, index);
    const after: Snapshot = { index, map: before.map, assignment, contents, problems: before.problems, others, hidden, revealed };
    this.snap = after;
    return { before, after, changes: diffSnapshots(before, after) };
  }

  /**
   * After a .gitignore change: takes newly ignored files off the map and newly listed ones onto it,
   * noting both, so neither is reported as deleted or added. Files the same batch names are left to it.
   */
  private async relist(before: Snapshot, updated: StructureIndex, rel: string[], revealed: Map<string, string>): Promise<{
    index: StructureIndex; others: ReadonlyMap<string, OtherFile>; hidden: ReadonlySet<string>;
  }> {
    this.ignored.clear();
    const [code, other] = await Promise.all([listSourceFiles(this.root), listOtherFiles(this.root)]);
    const held = Object.keys(updated.files);
    const same = held.length === code.length && code.every((p) => updated.files[p] !== undefined);
    const index = same ? updated : await buildIndex(this.root);

    const named = new Set(rel);
    const listed = new Set(other.filter((p) => index.files[p] === undefined));
    const read = [...listed].filter((p) => named.has(p) || !before.others.has(p));
    const others = await readOthers(this.root, read, new Map([...before.others].filter(([p]) => listed.has(p))));

    const hidden = new Set(before.hidden);
    const now = (p: string): string | undefined => hashOf(index, others, p);
    const was = (p: string): string | undefined => hashOf(before.index, before.others, p);
    for (const p of [...held, ...Object.keys(before.index.files), ...before.others.keys()]) {
      if (now(p) === undefined && (await kindOnDisk(join(this.root, p))).kind === 'file') hidden.add(p);
    }
    const inBatch = (p: string): boolean => named.has(p) || rel.some((r) => p.startsWith(`${r}/`));
    for (const p of [...Object.keys(index.files), ...others.keys()]) {
      hidden.delete(p);
      if (was(p) === undefined && !inBatch(p)) revealed.set(p, now(p)!);
    }
    return { index, others, hidden };
  }

  private isIgnored(path: string): boolean {
    for (let p = path; ; p = p.slice(0, p.lastIndexOf('/'))) {
      if (this.ignored.has(p)) return true;
      if (!p.includes('/')) return false;
    }
  }

  private async updateOthers(
    before: Snapshot, index: StructureIndex, rel: string[], onDisk: ReadonlyMap<string, { kind: string; size: number }>,
  ): Promise<ReadonlyMap<string, OtherFile>> {
    const read = new Set<string>();
    const unknown: string[] = [];
    const folders = foldersOf(before.others.keys());
    for (const p of rel) {
      if (before.others.has(p)) read.add(p);
      else if (folders.has(p)) for (const f of before.others.keys()) if (p === '' || f.startsWith(`${p}/`)) read.add(f);
      const { kind, size } = onDisk.get(p)!;
      // A code file belongs here only when it is too big for the index.
      const candidate = kind === 'dir' || (kind === 'file' && (detectLang(p) === null || size > MAX_FILE_BYTES));
      if (candidate && !before.others.has(p) && !this.isIgnored(p)) unknown.push(p);
    }
    if (unknown.length > 0) {
      const found = unknown.includes('') ? { files: await listOtherFiles(this.root), ignoredFolders: [] } : await pickOtherFiles(this.root, unknown);
      const listed = new Set(found.files);
      for (const f of listed) read.add(f);
      for (const p of unknown) if (!listed.has(p) && onDisk.get(p)!.kind === 'file') this.ignored.add(p);
      // A tracked file can sit in an ignored folder; such a folder still has to be looked into.
      const code = foldersOf(Object.keys(index.files));
      for (const d of found.ignoredFolders) if (!folders.has(d) && !code.has(d)) this.ignored.add(d);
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
    this.adopt({ ...this.snap, map, problems, assignment: assignFiles(map, this.snap.index) });
  }

  async rebuild(): Promise<void> {
    this.adopt(await MapModel.fresh(this.root));
  }

  /** Without an app box there is nothing to show, so the map from before stays until the box can be read again. */
  private adopt(next: Snapshot): void {
    const { map } = next.map.boxes.app ? next : this.snap;
    this.snap = map === next.map ? next : { ...next, map, assignment: assignFiles(map, next.index) };
  }
}
