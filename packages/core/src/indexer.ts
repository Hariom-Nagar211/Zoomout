import { isAbsolute, relative } from 'node:path';
import { listSourceFiles, toPosix } from './scan.js';
import { parseFile } from './parse/index.js';
import { createTsResolver } from './resolve/typescript.js';
import type { Resolver } from './resolve/typescript.js';
import { createPyResolver } from './resolve/python.js';
import { matchCalls } from './calls.js';
import type { Edge, ParsedFile, StructureIndex } from './types.js';

const CONCURRENCY = 8;

/** Parse one file; any failure (vanished, unreadable, unsupported) means "absent". */
async function safeParse(root: string, path: string): Promise<ParsedFile | null> {
  try {
    return await parseFile(root, path);
  } catch {
    return null;
  }
}

async function parseMany(root: string, paths: string[]): Promise<Array<ParsedFile | null>> {
  const out: Array<ParsedFile | null> = new Array(paths.length).fill(null);
  let next = 0;
  const worker = async (): Promise<void> => {
    for (;;) {
      const i = next++;
      if (i >= paths.length) return;
      out[i] = await safeParse(root, paths[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, worker));
  return out;
}

const cmp = (a: string | undefined, b: string | undefined): number => {
  const x = a ?? '', y = b ?? '';
  return x < y ? -1 : x > y ? 1 : 0;
};

async function computeEdges(root: string, files: Record<string, ParsedFile>): Promise<Edge[]> {
  const paths = Object.keys(files);
  const set = new Set(paths);
  const tsR = await createTsResolver(root, set);
  const pyR = createPyResolver(root, set);
  const resolve: Resolver = (from, imp) => (files[from]?.lang === 'py' ? pyR(from, imp) : tsR(from, imp));

  const seen = new Set<string>();
  const edges: Edge[] = [];
  for (const p of paths) {
    for (const imp of files[p].imports) {
      for (const r of resolve(p, imp)) {
        if (r.path === p || !set.has(r.path)) continue;
        const key = `${p}\0${r.path}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ from: p, to: r.path, kind: 'import', exact: true });
      }
    }
  }
  for (const e of matchCalls(Object.values(files), resolve)) {
    if (e.from !== e.to) edges.push(e);
  }
  return edges.sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.kind, b.kind) || cmp(a.detail, b.detail));
}

async function assemble(root: string, files: Record<string, ParsedFile>): Promise<StructureIndex> {
  const sorted: Record<string, ParsedFile> = {};
  for (const k of Object.keys(files).sort()) sorted[k] = files[k];
  return { root, files: sorted, edges: await computeEdges(root, sorted) };
}

export async function buildIndex(root: string): Promise<StructureIndex> {
  const listed = await listSourceFiles(root);
  const parsed = await parseMany(root, listed);
  const files: Record<string, ParsedFile> = {};
  listed.forEach((p, i) => { const pf = parsed[i]; if (pf) files[p] = pf; });
  return assemble(root, files);
}

/** Root-relative, posix, no leading `./` or trailing `/`; '' for the root itself; null when outside the root. */
function normaliseChanged(root: string, p: string): string | null {
  if (typeof p !== 'string') return null;
  if (!p) return '';
  let q = p;
  try { if (isAbsolute(q)) q = relative(root, q); } catch { return null; }
  q = toPosix(q).replace(/^(\.\/)+/, '').replace(/\/+$/, '');
  if (q === '..' || q.startsWith('../')) return null;
  return q === '.' ? '' : q;
}

export async function updateIndex(index: StructureIndex, changedPaths: string[]): Promise<StructureIndex> {
  const root = index.root;
  const changed = [...new Set(changedPaths.map((p) => normaliseChanged(root, p)).filter((p): p is string => p !== null))];
  const files: Record<string, ParsedFile> = { ...index.files };
  const indexed = Object.keys(index.files);

  const toParse = new Set<string>();
  const unknown: string[] = [];
  if (changed.includes('')) {
    // the root itself changed: re-list and re-parse everything
    for (const f of indexed) toParse.add(f);
    unknown.push('');
  }
  for (const p of changed) {
    if (p === '') continue;
    const dirPrefix = p + '/';
    // a file, or a directory (changed, renamed or deleted) holding indexed files
    if (p in index.files) toParse.add(p);
    let isDir = false;
    for (const f of indexed) if (f.startsWith(dirPrefix)) { toParse.add(f); isDir = true; }
    if (!(p in index.files) || isDir) unknown.push(p);
  }
  if (unknown.length > 0) {
    let listed: string[] | null = null;
    try { listed = await listSourceFiles(root); } catch { listed = null; }
    if (listed) {
      for (const f of listed) {
        if (unknown.some((p) => p === '' || f === p || f.startsWith(p + '/'))) toParse.add(f);
      }
    }
  }

  const list = [...toParse];
  const parsed = await parseMany(root, list);
  list.forEach((p, i) => {
    const pf = parsed[i];
    if (pf) files[p] = pf; else delete files[p];
  });
  return assemble(root, files);
}
