import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** After a git operation, file changes are ignored for `ms` milliseconds (they come from git, not the AI). */
export class QuietWindow {
  private last: number | null = null;

  constructor(private readonly ms = 2000) {}

  mark(now: number): void {
    this.last = now;
  }

  isQuiet(now: number): boolean {
    return this.last !== null && now - this.last < this.ms;
  }
}

/**
 * Finds the git directory for a workspace root.
 * A `.git` directory is returned as is. A `.git` file with `gitdir: <path>` (worktrees, submodules)
 * resolves that path against the root. Anything else gives null.
 */
export function resolveGitDir(root: string): string | null {
  const dotGit = join(root, '.git');
  let isDir: boolean;
  try {
    isDir = statSync(dotGit).isDirectory();
  } catch {
    return null;
  }
  if (isDir) return dotGit;
  let text: string;
  try {
    text = readFileSync(dotGit, 'utf8');
  } catch {
    return null;
  }
  const match = /^gitdir:\s*(.+?)\s*$/m.exec(text);
  return match ? resolve(root, match[1]!) : null;
}
