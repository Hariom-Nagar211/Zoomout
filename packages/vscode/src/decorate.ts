import { ancestorsOf, noteParts } from '@zoomout/core';
import type { CodeMap, CodeSymbol, View, ViewEdge, ViewNode } from '@zoomout/core';
import { edgeKey, projectId } from './protocol.js';
import type { Badge, FileDeco, NodeDeco, ViewDecorations } from './protocol.js';
import type { Highlights, Owner, TurnEdge, TurnFileChange, TurnRecord } from './turns.js';

const baseName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);
const cmpNum = (a: number, b: number): number => a - b;

/** The node of `view` that contains the file, or null when the file is outside the view or has no owner. */
export function nodeFor(view: { boxId: string }, map: CodeMap, owner: Owner | null, path: string): string | null {
  if (!owner || owner.chain.length === 0) return null;
  if (owner.chain[0] === view.boxId) {
    if (!owner.loose) return path;
    return owner.project ? projectId(view.boxId) : `unsorted:${view.boxId}`;
  }
  const live = owner.chain.find((id) => map.boxes[id] !== undefined);
  if (live === undefined) return null;
  const chain = ancestorsOf(map, live);
  const i = chain.indexOf(view.boxId);
  if (i === 0 && live !== owner.chain[0]) return path; // the file's own box is gone; it now sits directly in the view box
  return i > 0 ? chain[i - 1] : null;
}

function select(h: Highlights, turn: number | null): TurnRecord[] {
  return h.turns.filter((t) => turn === null || t.turn === turn).sort((a, b) => a.turn - b.turn);
}

const MAX_NOTE_PARTS = 3;

/** What changed in a box, on one line. Tests come last and are never cut, so a weakened test is always named or counted. */
function changeNote(changes: TurnFileChange[], newImports: string[]): string {
  const of = (kind: TurnFileChange['kind']): TurnFileChange[] =>
    changes.filter((c) => c.kind === kind).sort((a, b) => (a.path < b.path ? -1 : 1));
  const code = of('code'), other = of('other'), tests = of('test');

  const parts = noteParts(code, newImports);
  if (parts.length === 0 && code.length > 0) {
    // Edited, but no function changed: imports, constants or comments.
    if (code.length === changes.length) parts.push(code.length === 1 ? 'edited' : `edited ${code.length} files`);
    else parts.push(code.length === 1 ? `edited \`${baseName(code[0].path)}\`` : `edited ${code.length} code files`);
  }
  // noteParts names added files first and deleted ones last; "edited" goes between.
  parts.push(...noteParts(other.filter((c) => c.status === 'added'), []));
  for (const c of other) if (c.status === 'changed') parts.push(`edited \`${baseName(c.path)}\``);
  parts.push(...noteParts(other.filter((c) => c.status === 'removed'), []));

  const cut = parts.length > MAX_NOTE_PARTS ? [...parts.slice(0, MAX_NOTE_PARTS), `+${parts.length - MAX_NOTE_PARTS} more`] : parts;
  const verb = { added: 'new test', changed: 'test changed', removed: 'deleted test' };
  const testPart = tests.length === 0 ? ''
    : tests.length === 1 ? `${verb[tests[0].status]}: \`${baseName(tests[0].path)}\`` : `${tests.length} tests changed`;
  return [cut.join(', '), testPart].filter((p) => p !== '').join('; ');
}

interface Mapped { turn: number; change: TurnFileChange; }

export function decorateView(
  view: View, map: CodeMap, h: Highlights,
  /**
   * `isExtra`: whether a path exists now but is never one of the view's own nodes (a test, or a file outside the index).
   * `isGone`: whether a highlighted file no longer exists, whoever deleted it.
   */
  opts: { turn: number | null; outdated: string[]; isExtra: (path: string) => boolean; isGone: (path: string) => boolean },
): ViewDecorations {
  const records = select(h, opts.turn);
  const byId = new Map<string, ViewNode>(view.nodes.map((n) => [n.id, n]));
  const labelOf = (id: string): string | undefined => byId.get(id)?.label;

  // file changes per node
  const perNode = new Map<string, Mapped[]>();
  for (const t of records) {
    for (const f of t.files) {
      const id = nodeFor(view, map, f.owner, f.path);
      if (id === null) continue;
      let l = perNode.get(id);
      if (!l) { l = []; perNode.set(id, l); }
      l.push({ turn: t.turn, change: f });
    }
  }

  // edges: distinct file edges mapped onto view node pairs
  const pairOf = (e: TurnEdge): { from: string; to: string } | null => {
    const from = nodeFor(view, map, e.fromOwner, e.from);
    const to = nodeFor(view, map, e.toOwner, e.to);
    return from === null || to === null || from === to ? null : { from, to };
  };
  const added = new Map<string, TurnEdge>();
  const removed = new Map<string, TurnEdge>();
  for (const t of records) {
    for (const e of t.edgesAdded) added.set(`${e.from}|${e.to}|${e.kind}|${e.detail ?? ''}`, e);
    for (const e of t.edgesRemoved) removed.set(`${e.from}|${e.to}|${e.kind}|${e.detail ?? ''}`, e);
  }
  const addedCount = new Map<string, number>();
  const newImportTargets = new Map<string, string[]>(); // node -> labels of nodes it newly imports from
  for (const e of added.values()) {
    const p = pairOf(e);
    if (!p) continue;
    const k = edgeKey({ ...p, kind: e.kind });
    addedCount.set(k, (addedCount.get(k) ?? 0) + 1);
    const label = labelOf(p.to);
    if (e.kind === 'import' && label !== undefined) {
      const l = newImportTargets.get(p.from) ?? [];
      if (!l.includes(label)) l.push(label);
      newImportTargets.set(p.from, l);
    }
  }
  const addedEdges = view.edges.filter((e) => e.weight > 0 && addedCount.get(edgeKey(e)) === e.weight).map(edgeKey);
  const present = new Set(view.edges.map(edgeKey));
  const removedEdges: ViewEdge[] = [];
  const seenRemoved = new Set<string>();
  for (const e of removed.values()) {
    const p = pairOf(e);
    if (!p) continue;
    const k = edgeKey({ ...p, kind: e.kind });
    if (present.has(k) || seenRemoved.has(k)) continue;
    seenRemoved.add(k);
    removedEdges.push({ ...p, kind: e.kind, exact: true, weight: 1 });
  }

  // outside dots
  const outsideNodes = new Set<string>();
  const projectNode = projectId(view.boxId);
  const projectFiles = new Set((perNode.get(projectNode) ?? []).map((m) => m.change.path));
  for (const [path, owner] of Object.entries(h.outside)) {
    const id = nodeFor(view, map, owner, path);
    if (id !== null) outsideNodes.add(id);
    if (id === projectNode) projectFiles.add(path);
  }

  // nodes shown only while highlighted
  const extraFiles = [...new Set([...perNode.keys(), ...outsideNodes])].filter((id) => !byId.has(id) && opts.isExtra(id)).sort();
  const extras: ViewNode[] = extraFiles.map((id) => (
    { id, kind: 'file', label: baseName(id), description: '', fileCount: 1, testCount: 0, flags: [] }));
  if (projectFiles.size > 0) {
    extras.push({ id: projectNode, kind: 'project', label: 'Project files', description: 'Files outside the mapped code',
      fileCount: projectFiles.size, testCount: 0, flags: [] });
  }
  for (const n of extras) byId.set(n.id, n);

  const nodes: Record<string, NodeDeco> = {};
  const ghosts: ViewNode[] = [];
  const blank = (): NodeDeco => ({ badge: null, turns: [], note: '', changesInside: 0, outside: false, outdated: false });
  const get = (id: string): NodeDeco => (nodes[id] ??= blank());
  const addGhost = (path: string): void => {
    ghosts.push({ id: path, kind: 'file', label: baseName(path), description: '', fileCount: 1, testCount: 0, flags: [] });
  };

  for (const [id, list] of perNode) {
    const node = byId.get(id);
    const latest = new Map<string, TurnFileChange>();
    for (const m of list) latest.set(m.change.path, m.change);
    const paths = [...latest.keys()];
    const isFile = node ? node.kind === 'file' : paths.length === 1 && paths[0] === id;
    if (!node && isFile && (latest.get(id)?.status === 'removed' || opts.isGone(id))) {
      addGhost(id);
    } else if (!node) {
      continue; // not a node of this view
    }
    const changes = [...latest.values()];
    const d = get(id);
    d.turns = [...new Set(list.map((m) => m.turn))].sort(cmpNum);
    const fileCount = node?.fileCount ?? 1;
    let badge: Badge;
    if (isFile) {
      const last = list[list.length - 1].change;
      badge = last.status === 'removed' ? '-' : list.some((m) => m.change.status === 'added') && node !== undefined ? '+' : '~';
    } else {
      d.changesInside = paths.length;
      // A box is new or gone when all its code is; "Project files" holds no code, so only its changes count.
      const code = changes.filter((c) => c.kind === 'code').length;
      const project = id === projectNode;
      const all = (status: TurnFileChange['status']): boolean => changes.every((c) => c.status === status);
      if (all('added') && (project || (code > 0 && code === fileCount))) badge = '+';
      else if (all('removed') && (project || (code > 0 && fileCount === 0))) badge = '-';
      else badge = '~';
    }
    d.badge = badge;
    let note = changeNote(changes, newImportTargets.get(id) ?? []);
    if (changes.some((c) => c.parseError)) note += ' (syntax error)';
    d.note = note;
  }

  for (const id of outsideNodes) {
    if (!byId.has(id) && !nodes[id]) {
      if (h.outside[id] === undefined || !opts.isGone(id)) continue; // not a node of this view
      addGhost(id);
    }
    get(id).outside = true;
  }
  for (const n of view.nodes) if (opts.outdated.includes(n.id)) get(n.id).outdated = true;

  return { nodes, ghosts, extras, addedEdges, removedEdges };
}

const render = (s: CodeSymbol): string => (s.kind === 'class' ? s.name : `${s.name}()`);

export function decorateFile(path: string, h: Highlights, turn: number | null): FileDeco {
  const out: FileDeco = { added: [], changed: [], removed: [] };
  const push = (list: string[], syms: CodeSymbol[]): void => {
    for (const s of syms) { const n = render(s); if (!list.includes(n)) list.push(n); }
  };
  for (const t of select(h, turn)) {
    for (const f of t.files) {
      if (f.path !== path) continue;
      push(out.added, f.symbolsAdded); push(out.changed, f.symbolsChanged); push(out.removed, f.symbolsRemoved);
    }
  }
  return out;
}
