import type { CodeSymbol, Edge, FileChange, StructureIndex } from './types.js';

const byLine = (a: CodeSymbol, b: CodeSymbol): number => a.startLine - b.startLine;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function groupByKey(symbols: CodeSymbol[]): Map<string, CodeSymbol[]> {
  const m = new Map<string, CodeSymbol[]>();
  for (const s of [...symbols].sort(byLine)) {
    const k = `${s.kind}\0${s.name}`;
    const list = m.get(k);
    if (list) list.push(s); else m.set(k, [s]);
  }
  return m;
}

function diffSymbols(before: CodeSymbol[], after: CodeSymbol[]) {
  const b = groupByKey(before);
  const a = groupByKey(after);
  const added: CodeSymbol[] = [];
  const removed: CodeSymbol[] = [];
  const changed: CodeSymbol[] = [];
  for (const k of new Set([...b.keys(), ...a.keys()])) {
    const bl = b.get(k) ?? [];
    const al = a.get(k) ?? [];
    const n = Math.min(bl.length, al.length);
    for (let i = 0; i < n; i++) if (bl[i].hash !== al[i].hash) changed.push(al[i]);
    added.push(...al.slice(n));
    removed.push(...bl.slice(n));
  }
  return { added: added.sort(byLine), removed: removed.sort(byLine), changed: changed.sort(byLine) };
}

export function diffIndex(before: StructureIndex, after: StructureIndex): FileChange[] {
  const out: FileChange[] = [];
  const paths = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].sort(cmp);
  for (const path of paths) {
    const b = before.files[path];
    const a = after.files[path];
    if (!b && a) {
      out.push({ path, status: 'added', symbolsAdded: [...a.symbols].sort(byLine), symbolsRemoved: [], symbolsChanged: [] });
    } else if (b && !a) {
      out.push({ path, status: 'removed', symbolsAdded: [], symbolsRemoved: [...b.symbols].sort(byLine), symbolsChanged: [] });
    } else if (b && a) {
      const d = diffSymbols(b.symbols, a.symbols);
      if (d.added.length || d.removed.length || d.changed.length) {
        out.push({ path, status: 'changed', symbolsAdded: d.added, symbolsRemoved: d.removed, symbolsChanged: d.changed });
      } else if (b.contentHash !== a.contentHash) {
        // edited, but no symbol moved (imports, constants, comments): still a change
        out.push({ path, status: 'changed', symbolsAdded: [], symbolsRemoved: [], symbolsChanged: [] });
      }
    }
  }
  return out;
}

const edgeKey = (e: Edge): string => `${e.from}|${e.to}|${e.kind}|${e.detail ?? ''}`;

export function diffEdges(before: Edge[], after: Edge[]): { added: Edge[]; removed: Edge[] } {
  const b = new Set(before.map(edgeKey));
  const a = new Set(after.map(edgeKey));
  const seen = new Set<string>();
  const pick = (list: Edge[], other: Set<string>): Edge[] =>
    list.filter((e) => {
      const k = edgeKey(e);
      if (other.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    }).sort((x, y) => cmp(edgeKey(x), edgeKey(y)));
  const added = pick(after, b);
  seen.clear();
  const removed = pick(before, a);
  return { added, removed };
}

const baseName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);
const render = (s: CodeSymbol): string => (s.kind === 'class' ? s.name : `${s.name}()`);

/** Every part of a box's change note, in order and uncut. */
export function noteParts(changes: FileChange[], newImportsFromBoxes: string[]): string[] {
  const parts: string[] = [];
  for (const c of changes) if (c.status === 'added') parts.push(`new file \`${baseName(c.path)}\``);
  const changedFiles = changes.filter((c) => c.status === 'changed');
  for (const c of changedFiles) for (const s of c.symbolsAdded) parts.push(`added \`${render(s)}\``);
  for (const c of changedFiles) for (const s of c.symbolsChanged) parts.push(`changed \`${render(s)}\``);
  for (const c of changedFiles) for (const s of c.symbolsRemoved) parts.push(`removed \`${render(s)}\``);
  for (const c of changes) if (c.status === 'removed') parts.push(`deleted \`${baseName(c.path)}\``);
  for (const n of newImportsFromBoxes) parts.push(`new import from ${n}`);
  return parts;
}

export function boxNote(changes: FileChange[], newImportsFromBoxes: string[]): string {
  const parts = noteParts(changes, newImportsFromBoxes);
  if (parts.length > 3) return `${parts.slice(0, 3).join(', ')}, +${parts.length - 3} more`;
  return parts.join(', ');
}
