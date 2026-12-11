import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const hasMap = (dir: string): boolean => {
  try { return statSync(join(dir, '.codemap')).isDirectory(); } catch { return false; }
};

/** Nearest ancestor (inclusive) holding a `.codemap/` directory; else the git top-level; else `start`. */
export function findRoot(start: string): string {
  const from = resolve(start);
  for (let dir = from; ; dir = dirname(dir)) {
    if (hasMap(dir)) return dir;
    if (dirname(dir) === dir) break;
  }
  return gitTopLevel(from);
}

/** The git top-level of `start`, else `start` itself. */
export function gitTopLevel(start: string): string {
  const from = resolve(start);
  try {
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: from, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim();
    if (top && existsSync(top)) return resolve(top);
  } catch { /* not a git repository, or git is not installed */ }
  return from;
}
