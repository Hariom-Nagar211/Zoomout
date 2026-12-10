import type { Resolver } from './resolve/typescript.js';
import type { Edge, HttpMethod, ParsedFile, RawImport, RouterDecl } from './types.js';

export interface RouteEntry { method: HttpMethod; path: string; file: string; handler: string; }

interface Binding { prefix: string; unresolved: boolean; fromFile: string; }

const keyOf = (file: string, v: string) => `${file}\u0000${v}`;

function joinPaths(...parts: string[]): string {
  const segs: string[] = [];
  for (const p of parts) for (const s of (p ?? '').split('/')) if (s) segs.push(s);
  return '/' + segs.join('/');
}

function safe<T>(fn: () => T, dflt: T): T {
  try { return fn(); } catch { return dflt; }
}

export function routeTable(files: ParsedFile[], resolve: Resolver): RouteEntry[] {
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
          const only = declsByFile.get(hit.path);
          return only && only.length === 1 ? keyOf(hit.path, only[0].varName) : undefined;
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
  for (const f of files) {
    for (const inc of f.includes ?? []) {
      const k = safe(() => bind(f, inc.target), undefined);
      if (!k) continue;
      (incoming.get(k) ?? incoming.set(k, []).get(k)!).push({ prefix: inc.prefix ?? '', unresolved: !!inc.prefixUnresolved, fromFile: f.path });
    }
  }

  // All fully-resolved prefixes for a router; unresolved chains are dropped.
  const memo = new Map<string, string[]>();
  const prefixesOf = (key: string, stack: Set<string>): string[] => {
    const cached = memo.get(key);
    if (cached) return cached;
    if (stack.has(key)) return [];
    const decl = decls.get(key);
    if (!decl || decl.prefixUnresolved) return [];
    stack.add(key);
    const own = decl.prefix ?? '';
    const inc = incoming.get(key) ?? [];
    const out = new Set<string>();
    if (!inc.length) out.add(joinPaths(own));
    for (const b of inc) {
      if (b.unresolved) continue;
      // The include receiver is unknown: if the including file declares routers that are
      // themselves included elsewhere, nest under their chains; else it is a root app.
      const parents: string[] = [];
      let cyc = false;
      for (const d of declsByFile.get(b.fromFile) ?? []) {
        const pk = keyOf(b.fromFile, d.varName);
        if (pk === key || !incoming.has(pk)) continue;
        if (stack.has(pk)) { cyc = true; break; }
        const pp = prefixesOf(pk, stack);
        if (!pp.length) cyc = true;
        parents.push(...pp);
      }
      if (cyc && !parents.length) continue;
      const bases = parents.length ? parents : [''];
      for (const base of bases) out.add(joinPaths(base, b.prefix, own));
    }
    stack.delete(key);
    const res = [...out];
    if (stack.size === 0) memo.set(key, res);
    return res;
  };

  const seen = new Set<string>();
  const table: RouteEntry[] = [];
  for (const f of files) {
    for (const r of f.routes ?? []) {
      const key = keyOf(f.path, r.routerVar);
      const prefixes = decls.has(key) ? safe(() => prefixesOf(key, new Set()), []) : [''];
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

export function matchCalls(files: ParsedFile[], resolve: Resolver): Edge[] {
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
