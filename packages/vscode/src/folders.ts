import { basename, isAbsolute, join, relative } from 'node:path';
import { buildIndex, detectLang, diffIndex, folderMap, probeSize, toPosix, updateIndex } from '@zoomout/core';
import type { MapProblem, StructureIndex } from '@zoomout/core';
import { foldersOf, isGitignore, kindOnDisk } from './model.js';
import type { Snapshot } from './model.js';

/** The changed paths, repo-relative, that could hold code: code files, and folders that may contain some. */
async function codePaths(root: string, paths: string[], known: ReadonlySet<string>): Promise<string[]> {
  const rel = [...new Set(paths.map((p) => (isAbsolute(p) ? toPosix(relative(root, p)) : toPosix(p))))];
  const keep = await Promise.all(rel.map(async (p) => detectLang(p) !== null || known.has(p)
    || isGitignore(p) || (await kindOnDisk(join(root, p))).kind === 'dir'));
  return rel.filter((_, i) => keep[i]);
}

/** The map of a project without a saved one, drawn from its folders. It lives in memory only: nothing here writes. */
export class FolderModel {
  private snap: Snapshot;
  private constructor(private readonly root: string, index: StructureIndex) { this.snap = this.draw(index, []); }

  /** The drawn map, or why there is none. */
  static async load(root: string, limit?: number): Promise<FolderModel | 'none' | 'too-large'> {
    const size = await probeSize(root, limit);
    if (size !== 'ok') return size;
    const model = new FolderModel(root, await buildIndex(root));
    if (!model.hasCode) throw new Error('none of the code files could be opened.');
    return model;
  }

  static async mayHoldCode(root: string, paths: string[]): Promise<boolean> {
    return (await codePaths(root, paths, new Set())).length > 0;
  }

  private draw(index: StructureIndex, problems: MapProblem[]): Snapshot {
    return {
      index, problems, ...folderMap(index, basename(this.root)),
      contents: new Map(), others: new Map(), hidden: new Set(), revealed: new Map(),
    };
  }

  get snapshot(): Snapshot { return this.snap; }
  get hasCode(): boolean { return Object.values(this.snap.index.files).some((f) => !f.isTest); }

  /** Shows why the saved map is not used yet. */
  setProblems(problems: MapProblem[]): void { this.snap = { ...this.snap, problems }; }

  /** Returns whether the map changed. */
  async applyFileChanges(paths: string[]): Promise<boolean> {
    const before = this.snap.index;
    const code = await codePaths(this.root, paths, foldersOf(Object.keys(before.files)));
    if (code.length === 0) return false;
    const index = code.some(isGitignore) ? await buildIndex(this.root) : await updateIndex(before, code);
    if (diffIndex(before, index).length === 0) return false;
    this.snap = this.draw(index, this.snap.problems);
    return true;
  }
}
