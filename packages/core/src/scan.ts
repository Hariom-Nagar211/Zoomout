import { execFile } from 'node:child_process';
import { promises as fs, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import ignore from 'ignore';
import { MAX_FILE_BYTES } from './limits.js';
import type { Lang } from './types.js';

const execFileP = promisify(execFile);
const EXTS: Record<string, Lang> = {
  '.ts': 'ts', '.tsx': 'tsx', '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js', '.py': 'py',
};

export function toPosix(p: string): string { return p.replace(/\\/g, '/'); }

export function detectLang(path: string): Lang | null {
  const base = toPosix(path).split('/').pop() ?? '';
  const i = base.lastIndexOf('.');
  if (i < 0) return null;
  return EXTS[base.slice(i).toLowerCase()] ?? null;
}

export function isTestFile(path: string): boolean {
  const parts = toPosix(path).split('/');
  const base = parts[parts.length - 1];
  if (parts.slice(0, -1).some(s => s === '__tests__' || s === 'tests' || s === 'test' || s === 'e2e')) return true;
  return /\.(test|spec)\./.test(base) || /^test_.*\.py$/.test(base) || /_test\.py$/.test(base) || base === 'conftest.py';
}

function excluded(p: string): boolean {
  return p.split('/').some(s => s === 'node_modules' || s === '.codemap');
}

async function accept(root: string, rel: string): Promise<boolean> {
  if (excluded(rel) || detectLang(rel) === null) return false;
  try {
    const st = await fs.stat(join(root, rel));
    return st.isFile() && st.size <= MAX_FILE_BYTES;
  } catch { return false; }
}

/** The listed files `accept` turns away: files in other languages, and code files over the size limit. */
async function acceptOther(root: string, rel: string): Promise<boolean> {
  if (excluded(rel)) return false;
  try {
    const st = await fs.stat(join(root, rel));
    return st.isFile() && (detectLang(rel) === null || st.size > MAX_FILE_BYTES);
  } catch { return false; }
}

function sameDir(a: string, b: string): boolean {
  const norm = (p: string) => toPosix(realpathSync.native(resolve(p))).replace(/\/+$/, '').toLowerCase();
  try { return norm(a) === norm(b); } catch { return false; }
}

async function gitList(root: string): Promise<string[] | null> {
  try {
    const top = (await execFileP('git', ['-C', root, 'rev-parse', '--show-toplevel'])).stdout.trim();
    if (!top || !sameDir(top, root)) return null;
    const { stdout } = await execFileP('git', ['-C', root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z'],
      { maxBuffer: 256 * 1024 * 1024 });
    return stdout.split('\0').filter(Boolean).map(toPosix);
  } catch { return null; }
}

async function walkList(root: string): Promise<string[]> {
  const ig = ignore();
  try { ig.add(await fs.readFile(join(root, '.gitignore'), 'utf8')); } catch { /* no .gitignore */ }
  const out: string[] = [];
  async function walk(rel: string): Promise<void> {
    let entries;
    try { entries = await fs.readdir(join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === 'node_modules' || e.name === '.codemap' || e.name === '.git') continue;
      if (e.isDirectory()) { if (!ig.ignores(r + '/')) await walk(r); }
      else if (e.isFile() && !ig.ignores(r)) out.push(r);
    }
  }
  await walk('');
  return out;
}

async function listKept(root: string, keep: (root: string, rel: string) => Promise<boolean>): Promise<string[]> {
  const candidates = (await gitList(root)) ?? (await walkList(root));
  const kept: string[] = [];
  for (const rel of new Set(candidates)) if (await keep(root, rel)) kept.push(rel);
  return kept.sort();
}

export function listSourceFiles(root: string): Promise<string[]> { return listKept(root, accept); }

/** Files git does not ignore that `listSourceFiles` leaves out. */
export function listOtherFiles(root: string): Promise<string[]> { return listKept(root, acceptOther); }
