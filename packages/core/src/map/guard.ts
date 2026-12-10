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

/**
 * Re-applies the person's edits after an AI refresh. Never throws, never mutates
 * its inputs; returns a new map plus one message per restored item.
 */
export function guardUserFields(before: CodeMap, after: CodeMap): { map: CodeMap; restored: string[] } {
  try {
    const out: CodeMap = structuredClone(after);
    const prev: Record<string, Box> = before.boxes;
    const boxes = out.boxes;
    const restored: string[] = [];
    const ids = Object.keys(prev);

    // 1. Restore deleted user-set boxes, plus any deleted ancestors.
    const restoreBox = (id: string, seen: Set<string>): void => {
      if (boxes[id] || !prev[id] || seen.has(id)) return;
      seen.add(id);
      const parent = prev[id].parent;
      if (parent !== null) restoreBox(parent, seen);
      boxes[id] = structuredClone(prev[id]);
      restored.push(`${chain(boxes, id, prev)}: box restored`);
    };
    for (const id of ids) if (!boxes[id] && isUserSet(prev[id])) restoreBox(id, new Set());

    // 2. Restore fields and file assignments on every surviving box.
    for (const id of ids) {
      const was = prev[id];
      const now = boxes[id];
      if (!now) continue;
      const label = chain(boxes, id, prev);
      if (was.name.setBy === 'user' && (now.name.value !== was.name.value || now.name.setBy !== 'user')) {
        now.name = { ...was.name };
        restored.push(`${label}: name restored`);
      }
      if (was.description.setBy === 'user' && (now.description.value !== was.description.value || now.description.setBy !== 'user')) {
        now.description = { ...was.description };
        restored.push(`${label}: description restored`);
      }
      if (isUserSet(was) && now.parent !== was.parent) {
        if (was.parent !== null) restoreBox(was.parent, new Set());
        now.parent = was.parent;
        restored.push(`${chain(boxes, id, prev)}: parent restored`);
      }
      for (const e of was.inferredEdges) {
        if (e.setBy !== 'user') continue;
        if (!now.inferredEdges.some(x => x.to === e.to && x.setBy === 'user' && x.label === e.label)) {
          now.inferredEdges = now.inferredEdges.filter(x => x.to !== e.to);
          now.inferredEdges.push({ ...e });
          restored.push(`${label}: edge to ${e.to} restored`);
        }
      }
      for (const f of was.files) {
        if (f.setBy !== 'user') continue;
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
