import type { Box, CodeMap } from '../types.js';

export const isUserSet = (b: Box): boolean =>
  b.name?.setBy === 'user' || b.description?.setBy === 'user' || (b.files ?? []).some(f => f.setBy === 'user') ||
  (b.inferredEdges ?? []).some(e => e.setBy === 'user');

function chain(boxes: Record<string, Box>, id: string, fallback: Record<string, Box>): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  let cur: string | null = id;
  while (cur !== null && !seen.has(cur)) {
    seen.add(cur);
    parts.unshift(cur);
    const b: Box | undefined = boxes[cur] ?? fallback[cur];
    cur = b ? b.parent : null;
  }
  return parts.join('/');
}

export interface GuardOptions {
  /**
   * The change was asked for by the person (apply --by-user). A user-set name, description,
   * edge or file assignment may then change, but only to a value that is itself setBy "user";
   * anything else is restored. Boxes may be moved, and boxes without user-set values may be deleted.
   */
  allowUserChanges?: boolean;
  /**
   * Boxes and user-set edges ([from, to]) the person explicitly asked to remove. A dropped box or
   * edge named here is not restored, even though it holds user-set values.
   */
  remove?: { boxes?: string[]; edges?: Array<[string, string]> };
}

/**
 * Re-applies the person's edits after an AI refresh. Never throws, never mutates
 * its inputs; returns a new map plus one message per restored item.
 */
export function guardUserFields(before: CodeMap, after: CodeMap, options: GuardOptions = {}): { map: CodeMap; restored: string[] } {
  const byUser = options?.allowUserChanges === true;
  try {
    const out: CodeMap = structuredClone(after);
    const prev: Record<string, Box> = before.boxes;
    const boxes = out.boxes;
    const restored: string[] = [];
    const ids = Object.keys(prev);
    const removeBoxes = new Set(options?.remove?.boxes ?? []);
    const removeEdges = new Set((options?.remove?.edges ?? []).map(([from, to]) => `${from}->${to}`));
    const edgeRemoved = (from: string, to: string): boolean => removeEdges.has(`${from}->${to}`);
    const keepsUserBox = (id: string): boolean => isUserSet(prev[id]) && !removeBoxes.has(id);

    // 1. Restore deleted user-set boxes (unless the person removed them), plus any deleted ancestors.
    const restoredIds: string[] = [];
    const restoreBox = (id: string, seen: Set<string>, child?: string): void => {
      if (boxes[id] || !prev[id] || seen.has(id)) return;
      seen.add(id);
      const parent = prev[id].parent;
      if (parent !== null) restoreBox(parent, seen, id);
      boxes[id] = structuredClone(prev[id]);
      boxes[id].inferredEdges = boxes[id].inferredEdges.filter(e => !edgeRemoved(id, e.to));
      restoredIds.push(id);
      if (!byUser) restored.push(`${chain(boxes, id, prev)}: box restored`);
      else if (child === undefined || keepsUserBox(id)) restored.push(`box ${id} (it holds your edits; to delete it, pass --remove ${id})`);
      else restored.push(`box ${id} (it holds restored box ${child})`);
    };
    for (const id of ids) if (!boxes[id] && keepsUserBox(id)) restoreBox(id, new Set());
    // With byUser, an edge of a restored box whose target the person deleted goes with that target.
    if (byUser) for (const id of restoredIds) boxes[id].inferredEdges = boxes[id].inferredEdges.filter(e => boxes[e.to]);

    // 2. Restore fields and file assignments on every surviving box.
    for (const id of ids) {
      const was = prev[id];
      const now = boxes[id];
      if (!now) continue;
      const label = chain(boxes, id, prev);
      // A user-set field survives as is; with byUser it may change to another user-set value.
      const kept = (w: { value: string }, n: { value: string; setBy: string }): boolean =>
        n.setBy === 'user' && (byUser || n.value === w.value);
      if (was.name.setBy === 'user' && !kept(was.name, now.name)) {
        now.name = { ...was.name };
        restored.push(`${label}: name restored`);
      }
      if (was.description.setBy === 'user' && !kept(was.description, now.description)) {
        now.description = { ...was.description };
        restored.push(`${label}: description restored`);
      }
      if (!byUser && isUserSet(was) && now.parent !== was.parent) {
        if (was.parent !== null) restoreBox(was.parent, new Set());
        now.parent = was.parent;
        restored.push(`${chain(boxes, id, prev)}: parent restored`);
      }
      for (const e of was.inferredEdges) {
        if (e.setBy !== 'user' || edgeRemoved(id, e.to)) continue;
        // With byUser, an edge whose target box the person deleted goes with that box.
        if (byUser && !boxes[e.to]) continue;
        if (!now.inferredEdges.some(x => x.to === e.to && x.setBy === 'user' && (byUser || x.label === e.label))) {
          now.inferredEdges = now.inferredEdges.filter(x => x.to !== e.to);
          now.inferredEdges.push({ ...e });
          restored.push(`${label}: edge to ${e.to} restored`);
        }
      }
      for (const f of was.files) {
        if (f.setBy !== 'user') continue;
        // With byUser, the assignment may move to any box as long as it stays user-set.
        if (byUser && Object.values(boxes).some(b => b.files.some(x => x.pattern === f.pattern && x.setBy === 'user'))) continue;
        let changed = false;
        if (!now.files.some(x => x.pattern === f.pattern && x.setBy === 'user')) {
          now.files = now.files.filter(x => x.pattern !== f.pattern);
          now.files.push({ ...f });
          changed = true;
        }
        for (const other of Object.values(boxes)) {
          if (other.id !== id && other.files.some(x => x.pattern === f.pattern)) {
            other.files = other.files.filter(x => x.pattern !== f.pattern);
            changed = true;
          }
        }
        if (changed) restored.push(`${label}: file ${f.pattern} restored`);
      }
    }

    // 3. Break any parent cycle: prefer the before-parent, else hang the box off the root.
    for (let guardN = 0; guardN <= Object.keys(boxes).length + 1; guardN++) {
      const cyc = findCycle(boxes);
      if (!cyc) break;
      const id = cyc.find(c => prev[c] && prev[c].parent !== boxes[c].parent && prev[c].parent !== null && boxes[prev[c].parent!])
        ?? cyc[0];
      const target = prev[id] && prev[id].parent !== boxes[id].parent && prev[id].parent !== null && boxes[prev[id].parent!]
        ? prev[id].parent! : 'app';
      boxes[id].parent = target === id ? 'app' : target;
      restored.push(`${chain(boxes, id, prev)}: parent restored`);
    }
    return { map: out, restored };
  } catch {
    // Fail closed: if the refreshed map cannot be reconciled, keep the previous map (which holds every user edit).
    let map: CodeMap = before;
    try { map = structuredClone(before); } catch { /* hand back the original object */ }
    return { map, restored: ['guard failed: user edits restored from previous map'] };
  }
}

function findCycle(boxes: Record<string, Box>): string[] | null {
  for (const start of Object.keys(boxes)) {
    const seen: string[] = [];
    let cur: string | null = start;
    while (cur !== null && boxes[cur] && !seen.includes(cur)) { seen.push(cur); cur = boxes[cur].parent; }
    if (cur !== null && boxes[cur]) return seen.slice(seen.indexOf(cur));
  }
  return null;
}
