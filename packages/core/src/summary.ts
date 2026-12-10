import { routeTable } from './calls.js';
import { createPyResolver } from './resolve/python.js';
import type { Resolver } from './resolve/typescript.js';
import type { ParsedFile, StructureIndex } from './types.js';

const MAX_DIR_DEPTH = 4;
const MAX_IMPORT_DEPTH = 3;
const MAX_IMPORT_PAIRS = 40;
const MAX_SYMBOLS_PER_DIR = 8;
const MAX_DIR_LINES = 150;
const MIN_DIR_FILES = 3;
export const ROUTES_BUDGET = 6000;
export const CALLS_BUDGET = 5000;
const MAX_ROUTES_PER_FILE = 3;

const size = (lines: string[]): number => lines.reduce((n, l) => n + l.length + 1, 0);

/** Fit lines into a budget: truncate whole lines, ending with `+<k> more files`. */
function truncate(lines: string[], budget: number): string[] {
  if (size(lines) <= budget) return lines;
  const out: string[] = [];
  let used = 0;
  const reserve = 30;
  for (const l of lines) {
    if (used + l.length + 1 + reserve > budget) break;
    out.push(l);
    used += l.length + 1;
  }
  out.push(`+${lines.length - out.length} more files`);
  return out;
}

const byCountThenName = (a: [string, unknown[] | number], b: [string, unknown[] | number]): number => {
  const x = typeof a[1] === 'number' ? a[1] : a[1].length, y = typeof b[1] === 'number' ? b[1] : b[1].length;
  return y - x || cmp(a[0], b[0]);
};

function routesSection(routes: Array<{ method: string; path: string; file: string }>): string[] {
  const full = [...new Set(routes.map((r) => `${r.method} ${r.path} -> ${r.file}`))].sort(cmp);
  if (size(full) <= ROUTES_BUDGET) return full;
  const byFile = new Map<string, string[]>();
  for (const r of routes) (byFile.get(r.file) ?? byFile.set(r.file, []).get(r.file)!).push(`${r.method} ${r.path}`);
  const lines = [...byFile.entries()].map(([f, l]): [string, string[]] => [f, [...new Set(l)].sort(cmp)]).sort(byCountThenName).map(([f, l]) => {
    const shown = l.slice(0, MAX_ROUTES_PER_FILE).join(', ');
    const more = l.length > MAX_ROUTES_PER_FILE ? `, +${l.length - MAX_ROUTES_PER_FILE} more` : '';
    return `${f} — ${l.length} routes: ${shown}${more}`;
  });
  return [`(grouped: ${full.length} routes total)`, ...truncate(lines, ROUTES_BUDGET - 40)];
}

function callsSection(edges: Array<{ from: string; to: string; detail?: string }>): string[] {
  const full = [...new Set(edges.map((e) => `${e.from} -> ${e.detail}`))].sort(cmp);
  if (size(full) <= CALLS_BUDGET) return full;
  const pairs = new Map<string, number>();
  for (const e of edges) { const k = `${e.from} -> ${e.to}`; pairs.set(k, (pairs.get(k) ?? 0) + 1); }
  const lines = [...pairs.entries()].sort(byCountThenName).map(([k, n]) => `${k} (${n} calls)`);
  return [`(grouped: ${edges.length} calls total)`, ...truncate(lines, CALLS_BUDGET - 40)];
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function dirOf(path: string, depth: number): string {
  const parts = path.split('/').slice(0, -1).slice(0, depth);
  return parts.join('/');
}
const parentDir = (d: string): string => d.split('/').slice(0, -1).join('/');
const label = (d: string): string => (d ? `${d}/` : './');

function directories(files: ParsedFile[]): string[] {
  const buckets = new Map<string, ParsedFile[]>();
  for (const f of files) {
    const d = dirOf(f.path, MAX_DIR_DEPTH);
    (buckets.get(d) ?? buckets.set(d, []).get(d)!).push(f);
  }
  // fold small directories into their parent, deepest first
  const order = [...buckets.keys()].sort((a, b) => b.split('/').length - a.split('/').length || cmp(a, b));
  for (const d of order) {
    if (d === '') continue;
    const list = buckets.get(d)!;
    if (list.length >= MIN_DIR_FILES) continue;
    const p = parentDir(d);
    (buckets.get(p) ?? buckets.set(p, []).get(p)!).push(...list);
    buckets.delete(d);
  }
  const lines: string[] = [];
  for (const d of [...buckets.keys()].sort(cmp)) {
    const list = buckets.get(d)!.sort((a, b) => cmp(a.path, b.path));
    const names: string[] = [];
    const seen = new Set<string>();
    for (const f of list) {
      for (const s of f.symbols) {
        if (s.kind === 'method' || seen.has(s.name)) continue;
        seen.add(s.name);
        names.push(s.name);
      }
    }
    const syms = names.slice(0, MAX_SYMBOLS_PER_DIR).join(', ');
    lines.push(`${label(d)} — ${list.length} files — ${syms}`);
  }
  if (lines.length > MAX_DIR_LINES) {
    const extra = lines.length - MAX_DIR_LINES;
    return [...lines.slice(0, MAX_DIR_LINES), `… ${extra} more directories`];
  }
  return lines;
}

function pyOnlyResolver(index: StructureIndex): Resolver {
  const pyR = createPyResolver(index.root, new Set(Object.keys(index.files)));
  return (from, imp) => (index.files[from]?.lang === 'py' ? pyR(from, imp) : []);
}

const ENTRY_NAMES = new Set(['main.py', 'app.py']);
function isEntry(path: string): boolean {
  const parts = path.split('/');
  const base = parts[parts.length - 1];
  if (ENTRY_NAMES.has(base)) return true;
  if ((base === 'page.tsx' || base === 'layout.tsx') && parts.slice(0, -1).includes('app')) return true;
  if (/^index\.tsx?$/.test(base) && (parts.length <= 2 || (parts.length === 3 && parts[1] === 'src'))) return true;
  return false;
}

export function summarize(index: StructureIndex): string {
  const all = Object.values(index.files);
  const src = all.filter((f) => !f.isTest);
  const tests = all.length - src.length;
  const out: string[] = [];

  out.push('# Repo summary', '', `Source files: ${src.length} (+${tests} test files)`, '');

  out.push('## Directories', '', ...directories(src), '');

  const srcPaths = new Set(src.map((f) => f.path));
  const pairs = new Map<string, number>();
  for (const e of index.edges) {
    if (e.kind !== 'import' || !srcPaths.has(e.from) || !srcPaths.has(e.to)) continue;
    const a = label(dirOf(e.from, MAX_IMPORT_DEPTH)), b = label(dirOf(e.to, MAX_IMPORT_DEPTH));
    if (a === b) continue;
    const k = `${a} -> ${b}`;
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
  }
  const top = [...pairs.entries()].sort((x, y) => y[1] - x[1] || cmp(x[0], y[0])).slice(0, MAX_IMPORT_PAIRS);
  out.push('## Cross-directory imports', '', ...top.map(([k, n]) => `${k}, ${n}`), '');

  let routes: Array<{ method: string; path: string; file: string }> = [];
  try { routes = routeTable(src, pyOnlyResolver(index)); } catch { routes = []; }
  out.push('## HTTP routes', '', ...routesSection(routes), '');

  const calls = index.edges.filter((e) => e.kind === 'call' && e.detail);
  out.push('## Frontend→backend calls', '', ...callsSection(calls), '');

  out.push('## Entry points', '', ...src.map((f) => f.path).filter(isEntry).sort(cmp), '');

  return out.join('\n');
}
