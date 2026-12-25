import { execFile, spawn } from 'node:child_process';
import { existsSync, promises as fs, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import ignore from 'ignore';
import { MAX_FILE_BYTES, MAX_PREVIEW_FILES } from './limits.js';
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

const realPosix = (p: string): string => toPosix(realpathSync.native(resolve(p))).replace(/\/+$/, '');

/**
 * Whether git can say which files here are ignored: `root` is a repo or a folder inside one. A repo that
 * ignores `root` itself, such as a home folder kept in git, knows nothing about the files in it.
 */
async function usesGit(root: string): Promise<boolean> {
  try {
    const top = realPosix((await execFileP('git', ['-C', root, 'rev-parse', '--show-toplevel'])).stdout.trim());
    const here = realPosix(root);
    if (top.toLowerCase() === here.toLowerCase()) return true;
    return (await gitIgnored(top, [here.slice(top.length + 1)])).size === 0;
  } catch { return false; }
}

/** Files git tracks or would track, under `root` or some folders in it. */
async function gitFiles(root: string, folders: string[] = []): Promise<string[]> {
  const { stdout } = await execFileP('git',
    ['-C', root, '--literal-pathspecs', 'ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', ...folders],
    { maxBuffer: 256 * 1024 * 1024 });
  return stdout.split('\0').filter(Boolean).map(toPosix);
}

async function gitList(root: string): Promise<string[] | null> {
  if (!(await usesGit(root))) return null;
  try { return await gitFiles(root); } catch { return null; }
}

/** The paths git ignores; tracked files never count. Rejects when git cannot tell. */
function gitIgnored(root: string, paths: string[]): Promise<Set<string>> {
  return new Promise((resolve, reject) => {
    const git = spawn('git', ['-C', root, 'check-ignore', '-z', '--stdin'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const out: Buffer[] = [];
    git.stdout.on('data', (d: Buffer) => out.push(d));
    git.stdin.on('error', () => { /* git exited early; its exit code tells */ });
    git.on('error', reject);
    // 0: some are ignored, 1: none are
    git.on('close', (code) => (code === 0 || code === 1
      ? resolve(new Set(Buffer.concat(out).toString('utf8').split('\0').filter(Boolean).map(toPosix)))
      : reject(new Error(`git check-ignore exited ${code}`))));
    git.stdin.end(paths.map((p) => `${p}\0`).join(''));
  });
}

const parentOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));

/**
 * Follows the .gitignore files where git is not there to ask. `own` judges a path by the files above it,
 * the nearest one with a matching rule deciding; `any` also counts an ignored folder above it.
 */
function ignoreRules(root: string): Record<'own' | 'any', (path: string, isDir: boolean) => Promise<boolean>> {
  const read = new Map<string, Promise<ReturnType<typeof ignore> | null>>();
  const rulesIn = (dir: string): Promise<ReturnType<typeof ignore> | null> => {
    let rules = read.get(dir);
    if (!rules) {
      rules = fs.readFile(join(root, dir, '.gitignore'), 'utf8').then((text) => ignore().add(text), () => null);
      read.set(dir, rules);
    }
    return rules;
  };
  const own = async (path: string, isDir: boolean): Promise<boolean> => {
    for (let dir = parentOf(path); ; dir = parentOf(dir)) {
      const verdict = (await rulesIn(dir))?.test(`${dir === '' ? path : path.slice(dir.length + 1)}${isDir ? '/' : ''}`);
      if (verdict?.ignored) return true;
      if (verdict?.unignored || dir === '') return false;
    }
  };
  const any = async (path: string, isDir: boolean): Promise<boolean> => {
    for (const d of foldersAbove(path)) if (await own(d, true)) return true;
    return own(path, isDir);
  };
  return { own, any };
}

class TooManyEntries extends Error {}

async function walkList(root: string, maxEntries = Infinity): Promise<string[]> {
  const rules = ignoreRules(root);
  const out: string[] = [];
  let entriesSeen = 0;
  async function walk(rel: string): Promise<void> {
    let entries;
    try { entries = await fs.readdir(join(root, rel), { withFileTypes: true }); } catch { return; }
    entriesSeen += entries.length;
    if (entriesSeen > maxEntries) throw new TooManyEntries();
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === 'node_modules' || e.name === '.codemap' || e.name === '.git') continue;
      if (e.isDirectory()) { if (!(await rules.own(r, true))) await walk(r); }
      else if (e.isFile() && !(await rules.own(r, false))) out.push(r);
    }
  }
  await walk('');
  return out;
}

async function listKept(root: string, keep: (root: string, rel: string) => Promise<boolean>): Promise<string[]> {
  return keepOf(root, (await gitList(root)) ?? (await walkList(root)), keep);
}

const STAT_BATCH = 64;
async function keepOf(root: string, candidates: string[], keep: (root: string, rel: string) => Promise<boolean>): Promise<string[]> {
  const all = [...new Set(candidates)];
  const kept: string[] = [];
  for (let i = 0; i < all.length; i += STAT_BATCH) {
    const batch = all.slice(i, i + STAT_BATCH);
    const ok = await Promise.all(batch.map((rel) => keep(root, rel)));
    kept.push(...batch.filter((_, k) => ok[k]));
  }
  return kept.sort();
}

export function listSourceFiles(root: string): Promise<string[]> { return listKept(root, accept); }

/** Entries looked at outside git before giving up, so opening a home folder doesn't walk the whole disk. */
const MAX_WALK_ENTRIES = 100_000;

/** Whether a folder map can be drawn: 'none' without any code file that is not a test, 'too-large' with more code files than `limit`. */
export async function probeSize(
  root: string, limit = MAX_PREVIEW_FILES, maxEntries = MAX_WALK_ENTRIES,
): Promise<'ok' | 'none' | 'too-large'> {
  await fs.readdir(root); // a folder that can't be read has to fail, not look empty
  let listed: string[];
  try { listed = (await gitList(root)) ?? (await walkList(root, maxEntries)); } catch (e) {
    if (e instanceof TooManyEntries) return 'too-large';
    throw e;
  }
  const code = listed.filter((p) => !excluded(p) && detectLang(p) !== null);
  if (code.length > limit) return 'too-large';
  return (await keepOf(root, code, accept)).some((p) => !isTestFile(p)) ? 'ok' : 'none';
}

/** Files git does not ignore that `listSourceFiles` leaves out. */
export function listOtherFiles(root: string): Promise<string[]> { return listKept(root, acceptOther); }

/** Every folder above a path, outermost first. */
function foldersAbove(path: string): string[] {
  const parts = path.split('/').slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}

/**
 * What `listOtherFiles` would list among `paths` (files, or folders standing for everything in them),
 * asking only about those paths. `ignoredFolders` are the ignored ones among them and the folders above.
 */
export async function pickOtherFiles(root: string, paths: string[]): Promise<{ files: string[]; ignoredFolders: string[] }> {
  const wanted = paths.filter((p) => !excluded(p));
  const folders: string[] = [];
  const files: string[] = [];
  await Promise.all(wanted.map(async (p) => {
    try {
      const st = await fs.stat(join(root, p));
      if (st.isDirectory()) folders.push(p); else if (st.isFile()) files.push(p);
    } catch { /* gone */ }
  }));
  if (files.length === 0 && folders.length === 0) return { files: [], ignoredFolders: [] };
  const above = [...new Set([...folders, ...[...files, ...folders].flatMap(foldersAbove)])];

  let ignored: Set<string>;
  let inside: string[] = [];
  const isGit = await usesGit(root);
  if (isGit) {
    // Git lists nothing inside another repository, such as a nested clone or a worktree.
    const nested = above.filter((d) => existsSync(join(root, d, '.git')));
    const outer = (p: string): boolean => !nested.some((d) => p === d || p.startsWith(`${d}/`));
    const ask = [...files, ...above].filter(outer);
    try {
      ignored = ask.length > 0 ? await gitIgnored(root, ask) : new Set();
      const open = folders.filter((d) => outer(d) && !ignored.has(d) && !foldersAbove(d).some((a) => ignored.has(a)));
      if (open.length > MAX_FOLDER_ARGS) inside = (await gitFiles(root)).filter((f) => open.some((d) => f.startsWith(`${d}/`)));
      else if (open.length > 0) inside = await gitFiles(root, open);
    } catch { return { files: await listUnder(root, wanted), ignoredFolders: [] }; }
    for (const f of files) if (!outer(f)) ignored.add(f);
  } else {
    const rules = ignoreRules(root);
    ignored = new Set();
    for (const f of files) if (await rules.any(f, false)) ignored.add(f);
    for (const d of above) if (await rules.any(d, true)) ignored.add(d);
    if (folders.some((d) => !ignored.has(d))) inside = await walkList(root).then((l) => l.filter((f) => folders.some((d) => f.startsWith(`${d}/`))));
  }
  return {
    files: await keepOf(root, [...files.filter((f) => !ignored.has(f)), ...inside], acceptOther),
    ignoredFolders: above.filter((d) => ignored.has(d)).sort(),
  };
}

/** Folders passed to git on one command line, which Windows keeps short. */
const MAX_FOLDER_ARGS = 50;
const listUnder = async (root: string, paths: string[]): Promise<string[]> =>
  (await listOtherFiles(root)).filter((f) => paths.some((p) => f === p || f.startsWith(`${p}/`)));
