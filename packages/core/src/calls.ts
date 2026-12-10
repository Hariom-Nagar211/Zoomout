import type { Resolver } from './resolve/typescript.js';
import type { Edge, HttpMethod, ParsedFile, RawImport, RouterDecl } from './types.js';

export interface RouteEntry { method: HttpMethod; path: string; file: string; handler: string; }

interface Binding { prefix: string; unresolved: boolean; fromFile: string; owner?: string; }

const keyOf = (file: string, v: string) => `${file}\u0000${v}`;

function joinPaths(...parts: string[]): string {
  const segs: string[] = [];
  for (const p of parts) for (const s of (p ?? '').split('/')) if (s) segs.push(s);
  return '/' + segs.join('/');
}

function safe<T>(fn: () => T, dflt: T): T {
  try { return fn(); } catch { return dflt; }
}

const isImportedName = (f: ParsedFile, name: string): boolean =>
  (f.imports ?? []).some((imp) => imp.names.some((n) => (n.includes(':') ? n.split(':')[1] : n) === name));

export function routeTable(allFiles: ParsedFile[], resolve: Resolver): RouteEntry[] {
  const files = allFiles.filter((f) => !f.isTest);
  const decls = new Map<string, RouterDecl>();
  const declsByFile = new Map<string, RouterDecl[]>();
  for (const f of files) {
    for (const r of f.routers ?? []) {
      decls.set(keyOf(f.path, r.varName), r);
      (declsByFile.get(f.path) ?? declsByFile.set(f.path, []).get(f.path)!).push(r);
    }
  }

  const resolveImp = (from: string, imp: RawImport) => safe(() => resolve(from, imp), []);

  // Bind an include target (in file `f`) to a router key, or undefined.
  const bind = (f: ParsedFile, target: string): string | undefined => {
    const segs = target.split('.');
    if (segs.some((s) => !s)) return undefined;
    if (segs.length === 1) {
      const y = segs[0];
      if (decls.has(keyOf(f.path, y))) return keyOf(f.path, y);
      for (const imp of f.imports ?? []) {
        for (const n of imp.names) {
          const [imported, local] = n.includes(':') ? n.split(':') : [n, n];
          if (local !== y) continue;
          const hit = resolveImp(f.path, { ...imp, names: [n] }).find((r) => r.localName === y);
          if (!hit) continue;
          if (decls.has(keyOf(hit.path, imported))) return keyOf(hit.path, imported);
          return undefined;
        }
      }
      return undefined;
    }
    const varName = segs[segs.length - 1];
    const head = segs.slice(0, -1).join('.');
    let best: { localName: string; path: string } | undefined;
    for (const imp of f.imports ?? []) {
      for (const r of resolveImp(f.path, imp)) {
        if (r.localName === head && (!best || r.localName.length > best.localName.length)) best = r;
      }
    }
    return best && decls.has(keyOf(best.path, varName)) ? keyOf(best.path, varName) : undefined;
  };

  // incoming includes per router key
  const incoming = new Map<string, Binding[]>();
  let allIncludesBound = true;
  for (const f of files) {
    for (const inc of f.includes ?? []) {
      const k = safe(() => bind(f, inc.target), undefined);
      if (!k) { allIncludesBound = false; continue; }
      (incoming.get(k) ?? incoming.set(k, []).get(k)!).push({ prefix: inc.prefix ?? '', unresolved: !!inc.prefixUnresolved, fromFile: f.path, owner: inc.owner });
    }
  }

  // All fully-resolved prefixes for a router; unresolved chains are dropped.
  // No memoization: results depend on where a cycle is cut, so caching would make them order-dependent.
  const prefixesOf = (key: string, stack: Set<string>): string[] => {
    if (stack.has(key)) return [];
    const decl = decls.get(key);
    if (!decl || decl.prefixUnresolved) return [];
    stack.add(key);
    const own = decl.prefix ?? '';
    const inc = incoming.get(key) ?? [];
    const out = new Set<string>();
    // A real app is always the root. A router nobody includes is at the root only if every
    // include in the repo bound (otherwise an unbound include may be what mounts it).
    if (decl.app || (!inc.length && allIncludesBound)) out.add(joinPaths(own));
    if (!decl.app) for (const b of inc) {
      if (b.unresolved) continue;
      if (!b.owner) continue; // receiver unknown: cannot be placed with certainty
      const pk = keyOf(b.fromFile, b.owner);
      if (pk === key) continue;
      let bases: string[];
      if (decls.has(pk)) {
        if (stack.has(pk)) continue; // cycle
        bases = prefixesOf(pk, stack);
      } else bases = []; // owner is not a known router or FastAPI() app: cannot be placed
      for (const base of bases) out.add(joinPaths(base, b.prefix, own));
    }
    stack.delete(key);
    return [...out];
  };

  const seen = new Set<string>();
  const table: RouteEntry[] = [];
  for (const f of files) {
    for (const r of f.routes ?? []) {
      let key: string | undefined = keyOf(f.path, r.routerVar);
      let prefixes: string[];
      if (!decls.has(key)) key = isImportedName(f, r.routerVar) ? safe(() => bind(f, r.routerVar), undefined) : undefined;
      if (key) prefixes = safe(() => prefixesOf(key!, new Set()), []);
      else prefixes = []; // undeclared and unbound: the prefix would be a guess
      for (const p of prefixes) {
        const path = joinPaths(p, r.path);
        const id = `${r.method} ${path} ${f.path}`;
        if (seen.has(id)) continue;
        seen.add(id);
        table.push({ method: r.method, path, file: f.path, handler: r.handler });
      }
    }
  }
  return table;
}

function segMatch(call: string, route: string): boolean {
  const a = call.split('/').filter(Boolean);
  const b = route.split('/').filter(Boolean);
  if (a.length !== b.length) return false;
  return a.every((s, i) => s === b[i] || s === ':param' || (b[i].startsWith('{') && b[i].endsWith('}')));
}

export function matchCalls(allFiles: ParsedFile[], resolve: Resolver): Edge[] {
  const files = allFiles.filter((f) => !f.isTest);
  const table = safe(() => routeTable(files, resolve), [] as RouteEntry[]);
  const find = (method: HttpMethod, path: string): RouteEntry[] =>
    table.filter((r) => (method === 'ANY' || r.method === method) && segMatch(path, r.path));
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    for (const c of f.httpCalls ?? []) {
      let hits = find(c.method, c.path);
      if (!hits.length && c.path.startsWith('/api/')) hits = find(c.method, c.path.slice(4));
      if (!hits.length) continue;
      if (new Set(hits.map((h) => h.file)).size > 1) continue;
      if (new Set(hits.map((h) => h.path)).size > 1) continue;
      const perMethod = new Map<string, number>();
      for (const h of hits) perMethod.set(h.method, (perMethod.get(h.method) ?? 0) + 1);
      if ([...perMethod.values()].some((n) => n > 1)) continue;
      for (const h of hits) {
        const detail = `${h.method} ${h.path}`;
        const id = `${f.path}\u0000${h.file}\u0000${detail}`;
        if (seen.has(id)) continue;
        seen.add(id);
        edges.push({ from: f.path, to: h.file, kind: 'call', exact: true, detail });
      }
    }
  }
  return edges;
}
