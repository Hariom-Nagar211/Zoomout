import { MAX_CHILD_BOXES } from '../limits.js';
import type { Box, CodeMap, FileAssignment, StructureIndex } from '../types.js';

interface Folder { path: string; name: string; files: string[]; folders: Map<string, Folder>; count: number; }

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const newFolder = (path: string, name: string): Folder => ({ path, name, files: [], folders: new Map(), count: 0 });

function tree(files: string[]): Folder {
  const root = newFolder('', '');
  for (const f of files) {
    let at = root;
    at.count++;
    for (const part of f.split('/').slice(0, -1)) {
      let next = at.folders.get(part);
      if (!next) { next = newFolder(at.path === '' ? part : `${at.path}/${part}`, part); at.folders.set(part, next); }
      at = next;
      at.count++;
    }
    at.files.push(f);
  }
  return root;
}

/** Hands out box ids: lowercase-kebab, never twice, and never the root's `app`. */
function idMaker(): (from: string) => string {
  const used = new Set(['app']);
  return (from) => {
    const base = from.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'folder';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };
}

/**
 * A basic map drawn from the folders that hold code, for a project without a saved map. Files are
 * assigned directly instead of through patterns, because folder names such as `[id]` and `(group)`
 * mean something else in a pattern.
 */
export function folderMap(index: StructureIndex, name: string): { map: CodeMap; assignment: FileAssignment } {
  const root = tree(Object.keys(index.files).filter((p) => !index.files[p].isTest).sort(cmp));

  // Ids follow the paths, not the ranking, so a box keeps its id while files come and go.
  const makeId = idMaker();
  const ids = new Map<string, string>();
  const all: Folder[] = [];
  const collect = (f: Folder): void => { for (const d of f.folders.values()) { all.push(d); collect(d); } };
  collect(root);
  for (const d of all.sort((a, b) => cmp(a.path, b.path))) ids.set(d.path, makeId(d.path));

  const boxes: Record<string, Box> = {};
  const byFile: Record<string, string> = {};
  const add = (id: string, parent: string | null, label: string, description: string): void => {
    boxes[id] = {
      id, parent, kind: parent === null ? 'app' : parent === 'app' ? 'area' : 'module',
      name: { value: label, setBy: 'ai' }, description: { value: description, setBy: 'ai' }, files: [], inferredEdges: [],
    };
  };
  const place = (parent: string, folders: Folder[]): void => {
    const ranked = [...folders].sort((a, b) => b.count - a.count || cmp(a.path, b.path));
    const shown = ranked.length > MAX_CHILD_BOXES ? ranked.slice(0, MAX_CHILD_BOXES - 1) : ranked;
    for (const f of shown) {
      const id = ids.get(f.path)!;
      add(id, parent, f.name, f.path);
      fill(id, f);
    }
    const rest = ranked.slice(shown.length);
    if (rest.length === 0) return;
    const id = makeId(parent === 'app' ? 'other-folders' : `${parent}-other-folders`);
    add(id, parent, 'Other folders', `${rest.length} smaller folders`);
    place(id, rest);
  };
  const fill = (id: string, folder: Folder): void => {
    // A folder holding nothing but one folder takes on that folder's contents, so nobody clicks through empty levels.
    let at = folder;
    while (at.files.length === 0 && at.folders.size === 1) [at] = at.folders.values();
    for (const f of at.files) byFile[f] = id;
    place(id, [...at.folders.values()]);
  };
  add('app', null, name, 'Basic map drawn from your folders');
  fill('app', root);
  return { map: { boxes }, assignment: { byFile, unsorted: {} } };
}
