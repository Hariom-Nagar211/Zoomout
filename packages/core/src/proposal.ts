import type { Box, CodeMap, StructureIndex } from './types.js';
import { MAX_CHILD_BOXES, MAX_DESCRIPTION_CHARS, MAX_LABEL_CHARS, MAX_LEAF_FILES, MAX_NAME_CHARS } from './limits.js';
import { findTreeProblems, parseBox } from './map/store.js';
import { assignFiles, patternMatcher } from './map/assign.js';

export interface ProposalIssue { level: 'error' | 'warning'; boxId?: string; message: string; }
export interface Coverage { sourceFiles: number; assigned: number; unsorted: number; }

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const MAX_LISTED_DIRS = 10;

const err = (message: string, boxId?: string): ProposalIssue => ({ level: 'error', ...(boxId !== undefined ? { boxId } : {}), message });
const warn = (message: string, boxId?: string): ProposalIssue => ({ level: 'warning', ...(boxId !== undefined ? { boxId } : {}), message });

function sortIssues(issues: ProposalIssue[]): ProposalIssue[] {
  const rank = (i: ProposalIssue) => (i.level === 'error' ? 0 : 1);
  return issues.sort((a, b) =>
    rank(a) - rank(b) || (a.boxId ?? '').localeCompare(b.boxId ?? '') || a.message.localeCompare(b.message));
}

/** Parses `{ boxes: Box[] }`. Entries that fail are reported and left out of the map. */
export function parseProposal(raw: unknown): { map: CodeMap; issues: ProposalIssue[] } {
  const issues: ProposalIssue[] = [];
  const boxes: Record<string, Box> = {};
  const list = typeof raw === 'object' && raw !== null ? (raw as { boxes?: unknown }).boxes : undefined;
  if (!Array.isArray(list)) {
    issues.push(err('proposal must be a JSON object of the form { "boxes": [ ... ] }'));
    return { map: { boxes }, issues };
  }
  list.forEach((entry, i) => {
    const res = parseBox(entry);
    if ('error' in res) {
      const id = typeof entry === 'object' && entry !== null ? (entry as { id?: unknown }).id : undefined;
      const where = typeof id === 'string' ? `box "${id}"` : `boxes[${i}]`;
      issues.push(err(`${where} is invalid: ${res.error}`, typeof id === 'string' ? id : undefined));
      return;
    }
    const box = res.box;
    if (!ID_RE.test(box.id)) {
      issues.push(err(`box id "${box.id}" is invalid: use lowercase letters, digits and "-", starting with a letter or digit`, box.id));
      return;
    }
    if (boxes[box.id]) {
      issues.push(err(`duplicate box id "${box.id}": every box needs a unique id`, box.id));
      return;
    }
    boxes[box.id] = box;
  });
  return { map: { boxes }, issues: sortIssues(issues) };
}

export function validateProposal(map: CodeMap, index: StructureIndex): { issues: ProposalIssue[]; coverage: Coverage } {
  const issues: ProposalIssue[] = [];
  const boxes = Object.values(map.boxes);

  if (!map.boxes.app) issues.push(err('the root box "app" is missing: a proposal needs exactly one box with id "app"', 'app'));

  // Parent cycles and unknown parents (same check loadMap applies).
  for (const { id, message } of findTreeProblems(new Map(Object.entries(map.boxes)))) {
    issues.push(err(message === 'Parent cycle'
      ? `box "${id}" is part of a parent cycle: follow its "parent" links and break the loop`
      : `box "${id}" has ${message.charAt(0).toLowerCase()}${message.slice(1)}: it must be the id of a box in the proposal`, id));
  }

  // Kind / parent rules.
  for (const b of boxes) {
    const parent = b.parent === null ? undefined : map.boxes[b.parent];
    if (!parent) continue;
    if (b.kind === 'area' && parent.id !== 'app')
      issues.push(err(`area "${b.id}" has parent "${parent.id}": an area's parent must be "app"`, b.id));
    if (b.kind === 'module' && parent.kind !== 'area' && parent.kind !== 'module')
      issues.push(err(`module "${b.id}" has parent "${parent.id}" (kind ${parent.kind}): a module's parent must be an area or a module`, b.id));
  }

  // Child limits.
  const children = new Map<string, string[]>();
  for (const b of boxes) if (b.parent !== null) (children.get(b.parent) ?? children.set(b.parent, []).get(b.parent)!).push(b.id);
  for (const [id, kids] of children)
    if (map.boxes[id] && kids.length > MAX_CHILD_BOXES)
      issues.push(err(`box "${id}" has ${kids.length} child boxes (max ${MAX_CHILD_BOXES}): group some of them under a new module`, id));

  // Text limits and edges. A user-set value that breaks a text rule is only a warning, so it never blocks apply.
  const limit = (setBy: string, message: string, boxId: string): ProposalIssue =>
    (setBy === 'user' ? warn(message, boxId) : err(message, boxId));
  for (const b of boxes) {
    const name = b.name.value;
    if (name.trim().length === 0) issues.push(limit(b.name.setBy, `box "${b.id}" has an empty name`, b.id));
    else if (name.length > MAX_NAME_CHARS) issues.push(limit(b.name.setBy, `box "${b.id}" has a name of ${name.length} characters (max ${MAX_NAME_CHARS})`, b.id));
    const desc = b.description.value;
    if (desc.length > MAX_DESCRIPTION_CHARS) issues.push(limit(b.description.setBy, `box "${b.id}" has a description of ${desc.length} characters (max ${MAX_DESCRIPTION_CHARS})`, b.id));
    if (/[\r\n]/.test(desc)) issues.push(limit(b.description.setBy, `box "${b.id}" has a description with a line break: use a single line`, b.id));
    for (const e of b.inferredEdges) {
      if (e.to === b.id) issues.push(err(`box "${b.id}" has an edge to itself: "to" must be a different box`, b.id));
      else if (!map.boxes[e.to]) issues.push(err(`box "${b.id}" has an edge to unknown box "${e.to}": "to" must be a box id in the proposal`, b.id));
      if (e.label.length > MAX_LABEL_CHARS)
        issues.push(limit(e.setBy, `box "${b.id}" has an edge to "${e.to}" with a label of ${e.label.length} characters (max ${MAX_LABEL_CHARS})`, b.id));
    }
  }

  // Patterns that match nothing.
  const sourcePaths = Object.keys(index.files).filter(p => !index.files[p].isTest).sort();
  for (const b of boxes) {
    for (const f of b.files) {
      const m = patternMatcher(f.pattern);
      if (sourcePaths.some(p => p === f.pattern || m(p))) continue;
      const text = `box "${b.id}" has the file pattern "${f.pattern}" that matches no source file`;
      issues.push(f.setBy === 'user' ? warn(text, b.id) : err(`${text}: fix or remove it`, b.id));
    }
  }

  // Assignment-based checks.
  const assignment = assignFiles(map, index);
  const perBox = new Map<string, number>();
  for (const id of Object.values(assignment.byFile)) perBox.set(id, (perBox.get(id) ?? 0) + 1);
  for (const b of boxes) {
    const n = perBox.get(b.id) ?? 0;
    if (b.kind === 'module' && !children.has(b.id) && n > MAX_LEAF_FILES)
      issues.push(warn(`module "${b.id}" has ${n} files (max ${MAX_LEAF_FILES} for a leaf): needs regrouping into sub-modules`, b.id));
  }

  const assigned = Object.keys(assignment.byFile).length;
  const unsortedFiles = Object.values(assignment.unsorted).flat();
  const coverage: Coverage = { sourceFiles: sourcePaths.length, assigned, unsorted: sourcePaths.length - assigned };
  if (coverage.sourceFiles > 0 && assigned / coverage.sourceFiles < 0.9) {
    const dirs = new Map<string, number>();
    for (const p of unsortedFiles) {
      const i = p.lastIndexOf('/');
      const d = i < 0 ? '.' : p.slice(0, i);
      dirs.set(d, (dirs.get(d) ?? 0) + 1);
    }
    const top = [...dirs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_LISTED_DIRS);
    const pct = Math.round((assigned / coverage.sourceFiles) * 100);
    issues.push(warn(`only ${assigned} of ${coverage.sourceFiles} source files (${pct}%) are assigned to a box; unsorted directories: ${top.map(([d, n]) => `${d} (${n})`).join(', ')}`));
  }

  return { issues: sortIssues(issues), coverage };
}
