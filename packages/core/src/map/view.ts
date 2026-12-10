import { isUserSet } from './guard.js';
import { MAX_CHILD_BOXES, MAX_LEAF_FILES, MAX_LISTED_SYMBOLS } from '../limits.js';
import type {
  CodeMap, FileAssignment, FileView, StructureIndex, View, ViewEdge, ViewFlag, ViewNode,
} from '../types.js';
import { ancestorsOf } from './assign.js';

function basename(p: string): string {
  return p.slice(p.lastIndexOf('/') + 1);
}
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function buildView(map: CodeMap, index: StructureIndex, assignment: FileAssignment, boxId: string): View {
  const self = map.boxes[boxId];
  if (!self) return { boxId, title: '', nodes: [], edges: [] };

  // owner box of each non-test file; `loose` marks files in unsorted[owner]
  const owner = new Map<string, { box: string; loose: boolean }>();
  for (const [f, b] of Object.entries(assignment.byFile)) {
    if (index.files[f] && !index.files[f].isTest && map.boxes[b]) owner.set(f, { box: b, loose: false });
  }
  for (const [a, files] of Object.entries(assignment.unsorted)) {
    if (!map.boxes[a]) continue;
    for (const f of files) if (index.files[f] && !index.files[f].isTest) owner.set(f, { box: a, loose: true });
  }

  const childIds = Object.keys(map.boxes).filter((id) => map.boxes[id].parent === boxId);
  const chain = new Map<string, string[]>(); // owner box -> ancestors incl. self
  const chainOf = (id: string): string[] => {
    let c = chain.get(id);
    if (!c) { c = ancestorsOf(map, id); chain.set(id, c); }
    return c;
  };
  const inSubtree = (id: string): boolean => chainOf(id).includes(boxId);

  /** Node id (in this view) that contains `box`, or null when outside / the view box itself. */
  const nodeOfBox = (id: string): string | null => {
    const c = chainOf(id);
    const i = c.indexOf(boxId);
    return i > 0 ? c[i - 1] : null;
  };
  const nodeOfFile = (f: string): string | null => {
    const o = owner.get(f);
    if (!o || !inSubtree(o.box)) return null;
    if (o.box === boxId) return o.loose ? `unsorted:${boxId}` : f;
    return nodeOfBox(o.box);
  };

  // tests that import each non-test file
  const testsInto = new Map<string, Set<string>>();
  for (const e of index.edges) {
    const from = index.files[e.from], to = index.files[e.to];
    if (e.kind !== 'import' || !from || !to || !from.isTest || to.isTest) continue;
    let s = testsInto.get(e.to);
    if (!s) { s = new Set(); testsInto.set(e.to, s); }
    s.add(e.from);
  }

  // group files by view node
  const filesOfNode = new Map<string, string[]>();
  for (const f of owner.keys()) {
    const n = nodeOfFile(f);
    if (n === null) continue;
    let l = filesOfNode.get(n);
    if (!l) { l = []; filesOfNode.set(n, l); }
    l.push(f);
  }
  const countsFor = (files: string[]): { fileCount: number; testCount: number } => {
    const tests = new Set<string>();
    for (const f of files) for (const t of testsInto.get(f) ?? []) tests.add(t);
    return { fileCount: files.length, testCount: tests.size };
  };

  const boxNodes: ViewNode[] = childIds
    .map((id) => {
      const b = map.boxes[id];
      const { fileCount, testCount } = countsFor(filesOfNode.get(id) ?? []);
      const grandKids = Object.keys(map.boxes).filter((k) => map.boxes[k].parent === id).length;
      const flags: ViewFlag[] = [];
      if (grandKids > MAX_CHILD_BOXES || (grandKids === 0 && fileCount > MAX_LEAF_FILES)) flags.push('needs-regrouping');
      if (isUserSet(b) && fileCount === 0) flags.push('empty-user-box');
      return { id, kind: 'box' as const, label: b.name.value, description: b.description.value, fileCount, testCount, flags };
    })
    .sort((a, b) => cmp(a.label, b.label) || cmp(a.id, b.id));

  const nodes: ViewNode[] = [...boxNodes];
  const unsortedId = `unsorted:${boxId}`;
  const unsortedFiles = filesOfNode.get(unsortedId);
  if (unsortedFiles && unsortedFiles.length) {
    nodes.push({
      id: unsortedId, kind: 'unsorted', label: 'Unsorted', description: 'Files not yet assigned to a module',
      ...countsFor(unsortedFiles), flags: [],
    });
  }
  const direct = Object.entries(assignment.byFile)
    .filter(([f, b]) => b === boxId && owner.has(f))
    .map(([f]) => f)
    .sort(cmp);
  for (const f of direct) {
    nodes.push({ id: f, kind: 'file', label: basename(f), description: '', ...countsFor([f]), flags: [] });
  }

  // edges
  const agg = new Map<string, ViewEdge>();
  for (const e of index.edges) {
    const a = nodeOfFile(e.from), b = nodeOfFile(e.to);
    if (a === null || b === null || a === b) continue;
    const key = `${a}\u0000${b}\u0000${e.kind}`;
    const cur = agg.get(key);
    if (cur) cur.weight++;
    else agg.set(key, { from: a, to: b, kind: e.kind, exact: true, weight: 1 });
  }
  for (const id of Object.keys(map.boxes)) {
    if (!inSubtree(id)) continue;
    for (const ie of map.boxes[id].inferredEdges) {
      if (!map.boxes[ie.to]) continue;
      const a = nodeOfBox(id), b = nodeOfBox(ie.to);
      if (a === null || b === null || a === b) continue;
      const key = `${a}\u0000${b}\u0000inferred`;
      if (!agg.has(key)) agg.set(key, { from: a, to: b, kind: 'inferred', exact: false, weight: 1 });
    }
  }
  const edges = [...agg.values()].sort((x, y) => cmp(x.from, y.from) || cmp(x.to, y.to) || cmp(x.kind, y.kind));

  return { boxId, title: self.name.value, nodes, edges };
}

export function buildFileView(index: StructureIndex, path: string): FileView {
  const f = index.files[path];
  if (!f) return { path, symbols: [], more: 0 };
  const sorted = [...f.symbols].sort((a, b) => a.startLine - b.startLine);
  return { path, symbols: sorted.slice(0, MAX_LISTED_SYMBOLS), more: Math.max(0, sorted.length - MAX_LISTED_SYMBOLS) };
}
