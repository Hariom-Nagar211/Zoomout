import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import type { RawImport, ResolvedImport } from '../types.js';

export type Resolver = (fromPath: string, imp: RawImport) => ResolvedImport[];

interface TsConfig {
  baseUrl?: string; // repo-relative POSIX dir
  paths?: Record<string, string[]>;
  pathsBase: string; // dir paths are relative to when baseUrl is absent
}

const EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'];

const abs = (root: string, rel: string) => path.join(root, ...rel.split('/'));

async function readJson(root: string, rel: string): Promise<any | undefined> {
  try {
    const text = await fs.readFile(abs(root, rel), 'utf8');
    const v = parseJsonc(text, [], { allowTrailingComma: true });
    return v && typeof v === 'object' ? v : undefined;
  } catch {
    return undefined;
  }
}

async function exists(root: string, rel: string): Promise<boolean> {
  try {
    return (await fs.stat(abs(root, rel))).isFile();
  } catch {
    return false;
  }
}

async function loadConfig(root: string, rel: string, depth = 0): Promise<TsConfig | undefined> {
  if (depth > 10) return undefined;
  const json = await readJson(root, rel);
  if (!json) return undefined;
  const dir = path.posix.dirname(rel);
  let out: TsConfig = { pathsBase: dir };
  const ext = json.extends;
  const exts: unknown[] = Array.isArray(ext) ? ext : ext === undefined ? [] : [ext];
  for (const e of exts) {
    if (typeof e !== 'string' || !(e.startsWith('./') || e.startsWith('../'))) continue;
    let target = path.posix.normalize(path.posix.join(dir, e));
    if (!target.endsWith('.json')) target += '.json';
    const parent = await loadConfig(root, target, depth + 1);
    if (parent) out = { ...out, ...parent };
  }
  const co = json.compilerOptions;
  if (co && typeof co === 'object') {
    if (typeof co.baseUrl === 'string') out.baseUrl = path.posix.normalize(path.posix.join(dir, co.baseUrl));
    if (co.paths && typeof co.paths === 'object') {
      out.paths = co.paths as Record<string, string[]>;
      out.pathsBase = dir;
    }
  }
  return out;
}

export async function createTsResolver(root: string, files: Set<string>): Promise<Resolver> {
  // Pre-load the nearest config for every directory that holds a source file.
  const dirConfig = new Map<string, TsConfig | null>(); // dir -> nearest config (null = none/broken)
  const loaded = new Map<string, TsConfig | undefined>();
  const dirs = new Set<string>();
  for (const f of files) dirs.add(path.posix.dirname(f));

  const lookup = async (dir: string): Promise<TsConfig | null> => {
    const cached = dirConfig.get(dir);
    if (cached !== undefined) return cached;
    let result: TsConfig | null = null;
    let found = false;
    for (const n of CONFIG_NAMES) {
      const rel = dir === '.' ? n : `${dir}/${n}`;
      if (await exists(root, rel)) {
        if (!loaded.has(rel)) loaded.set(rel, await loadConfig(root, rel));
        result = loaded.get(rel) ?? null;
        found = true;
        break;
      }
    }
    if (!found && dir !== '.') result = await lookup(path.posix.dirname(dir));
    dirConfig.set(dir, result);
    return result;
  };
  for (const d of dirs) {
    try { await lookup(d); } catch { dirConfig.set(d, null); }
  }

  const findFile = (base: string): string | undefined => {
    base = path.posix.normalize(base);
    if (base.startsWith('../') || base === '..') return undefined;
    const cands = [base, ...EXTS.map((e) => base + e), ...EXTS.map((e) => `${base}/index${e}`)];
    const m = /\.(js|jsx|mjs|cjs)$/.exec(base);
    if (m) {
      const stem = base.slice(0, -m[0].length);
      cands.push(stem + '.ts', stem + '.tsx');
    }
    return cands.find((c) => files.has(c));
  };

  const resolveSpec = (fromPath: string, spec: string): string | undefined => {
    const fromDir = path.posix.dirname(fromPath);
    if (spec === '.' || spec === '..' || spec.startsWith('./') || spec.startsWith('../')) {
      return findFile(path.posix.join(fromDir, spec));
    }
    const cfg = dirConfig.get(fromDir) ?? null;
    if (!cfg) return undefined;
    if (cfg.paths) {
      const base = cfg.baseUrl ?? cfg.pathsBase;
      let best: { prefix: string; suffix: string; targets: string[]; star: boolean } | undefined;
      for (const [pat, targets] of Object.entries(cfg.paths)) {
        if (!Array.isArray(targets)) continue;
        const star = pat.indexOf('*');
        if (star === -1) {
          if (pat === spec) { best = { prefix: pat, suffix: '', targets, star: false }; break; }
          continue;
        }
        const prefix = pat.slice(0, star), suffix = pat.slice(star + 1);
        if (spec.length >= prefix.length + suffix.length && spec.startsWith(prefix) && spec.endsWith(suffix)) {
          if (!best || prefix.length > best.prefix.length) best = { prefix, suffix, targets, star: true };
        }
      }
      if (best) {
        const mid = best.star ? spec.slice(best.prefix.length, spec.length - best.suffix.length) : '';
        for (const t of best.targets) {
          if (typeof t !== 'string') continue;
          const hit = findFile(path.posix.join(base, t.replace('*', mid)));
          if (hit) return hit;
        }
        return undefined;
      }
    }
    if (cfg.baseUrl !== undefined) return findFile(path.posix.join(cfg.baseUrl, spec));
    return undefined;
  };

  return (fromPath, imp) => {
    try {
      if (typeof imp?.specifier !== 'string' || !imp.specifier || !Array.isArray(imp.names)) return [];
      const hit = resolveSpec(fromPath, imp.specifier);
      if (!hit) return [];
      return imp.names.map((n) => ({ localName: n, path: hit }));
    } catch {
      return [];
    }
  };
}
