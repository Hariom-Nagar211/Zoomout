import { existsSync } from 'node:fs';
import path from 'node:path';
import type { RawImport, ResolvedImport } from '../types.js';
import type { Resolver } from './typescript.js';

const MARKERS = ['pyproject.toml', 'setup.py', 'requirements.txt', 'main.py'];

export function createPyResolver(root: string, files: Set<string>): Resolver {
  const dirs = new Set<string>(['.']);
  for (const f of files) {
    if (!f.endsWith('.py')) continue;
    let d = path.posix.dirname(f);
    while (d !== '.' && d !== '/' && !dirs.has(d)) { dirs.add(d); d = path.posix.dirname(d); }
  }
  const roots: string[] = ['.'];
  for (const d of [...dirs].sort()) {
    if (d === '.') continue;
    try {
      if (MARKERS.some((m) => existsSync(path.join(root, ...d.split('/'), m)))) roots.push(d);
    } catch { /* ignore */ }
  }
  const joinp = (...p: string[]) => path.posix.join(...p.filter((x) => x && x !== '.'));

  // Python prefers the package (X/__init__.py) over the module X.py.
  // With no parts (`from . import x`) the target is the package itself: only base/__init__.py.
  const moduleFile = (base: string, parts: string[]): string | undefined => {
    const p = joinp(base, ...parts);
    if (!p) return files.has('__init__.py') ? '__init__.py' : undefined;
    if (files.has(p + '/__init__.py')) return p + '/__init__.py';
    if (parts.length && files.has(p + '.py')) return p + '.py';
    return undefined;
  };

  // base dirs to try, in order
  const basesFor = (fromPath: string, spec: string): { bases: string[]; parts: string[] } | undefined => {
    const m = /^(\.*)(.*)$/.exec(spec);
    if (!m) return undefined;
    const dots = m[1].length;
    const rest = m[2] ? m[2].split('.') : [];
    if (rest.some((s) => !s)) return undefined;
    if (dots === 0) {
      if (!rest.length) return undefined;
      const from = path.posix.dirname(fromPath);
      const anc = roots.filter((r) => r === '.' || from === r || from.startsWith(r + '/'));
      anc.sort((a, b) => b.length - a.length);
      return { bases: anc, parts: rest };
    }
    let base = path.posix.dirname(fromPath);
    for (let i = 1; i < dots; i++) {
      if (base === '.') return undefined;
      base = path.posix.dirname(base);
    }
    return { bases: [base], parts: rest };
  };

  return (fromPath, imp: RawImport) => {
    try {
      if (typeof imp?.specifier !== 'string' || !imp.specifier || !Array.isArray(imp.names)) return [];
      const b = basesFor(fromPath, imp.specifier);
      if (!b) return [];
      const out: ResolvedImport[] = [];
      // plain `import a.b`: the bound name is the top package, never a submodule called `a`
      const dotted = !imp.specifier.startsWith('.') && imp.specifier.includes('.') && imp.names.length === 1 && imp.names[0] === imp.specifier.split('.')[0];
      for (const raw of imp.names) {
        if (typeof raw !== 'string') continue;
        const i = raw.indexOf(':');
        const imported = i === -1 ? raw : raw.slice(0, i);
        const local = i === -1 ? raw : raw.slice(i + 1);
        let hit: string | undefined;
        for (const base of b.bases) {
          if (!dotted && imported !== '*' && /^\w+$/.test(imported)) hit = moduleFile(base, [...b.parts, imported]);
          if (!hit && (b.parts.length || base !== '.')) hit = moduleFile(base, b.parts);
          if (hit) break;
        }
        if (hit) out.push({ localName: dotted ? imp.specifier : local, path: hit });
      }
      return out;
    } catch {
      return [];
    }
  };
}
