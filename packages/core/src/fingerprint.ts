import { ancestorsOf } from './map/assign.js';
import type { CodeMap, FileAssignment, StructureIndex } from './types.js';

/** boxId -> repo path -> contentHash, over the box's whole subtree (unsorted files of an area count for it and its ancestors). */
export type Fingerprints = Record<string, Record<string, string>>;

/** A box is outdated when this share of its earlier files was added, removed or changed. */
const OUTDATED_RATIO = 0.3;

export function boxFingerprints(map: CodeMap, index: StructureIndex, assignment: FileAssignment): Fingerprints {
  const out: Fingerprints = {};
  for (const id of Object.keys(map.boxes).sort()) out[id] = {};
  const add = (path: string, owner: string): void => {
    const hash = index.files[path]?.contentHash;
    if (hash === undefined) return;
    for (const id of ancestorsOf(map, owner)) if (out[id]) out[id][path] = hash;
  };
  for (const [path, owner] of Object.entries(assignment.byFile)) add(path, owner);
  for (const [owner, paths] of Object.entries(assignment.unsorted)) for (const p of paths) add(p, owner);
  for (const id of Object.keys(out)) {
    out[id] = Object.fromEntries(Object.entries(out[id]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  }
  return out;
}

export function outdatedBoxes(before: Fingerprints, now: Fingerprints): string[] {
  const ids: string[] = [];
  for (const id of Object.keys(before)) {
    const was = before[id];
    const is = now[id];
    if (!is) continue;
    const wasPaths = Object.keys(was);
    const nowPaths = Object.keys(is);
    if (wasPaths.length === 0) {
      if (nowPaths.length >= 1) ids.push(id);
      continue;
    }
    let delta = 0;
    for (const p of wasPaths) if (!(p in is) || is[p] !== was[p]) delta++;
    for (const p of nowPaths) if (!(p in was)) delta++;
    if (delta / Math.max(1, wasPaths.length) >= OUTDATED_RATIO) ids.push(id);
  }
  return ids.sort();
}

/**
 * Fingerprints to store after an apply. A box keeps its previous entry, so it stays outdated until
 * its description is rewritten; a new box, a box without a previous entry, or a box whose
 * description.value changed gets the fresh entry. Boxes that no longer exist are dropped.
 */
export function mergeFingerprints(previous: Fingerprints, fresh: Fingerprints, before: CodeMap, after: CodeMap): Fingerprints {
  const out: Fingerprints = {};
  for (const id of Object.keys(after.boxes).sort()) {
    const was = before.boxes[id];
    const kept = Object.prototype.hasOwnProperty.call(previous, id) ? previous[id] : undefined;
    const recompute = !was || !kept || was.description.value !== after.boxes[id].description.value;
    out[id] = recompute ? (fresh[id] ?? {}) : kept;
  }
  return out;
}
