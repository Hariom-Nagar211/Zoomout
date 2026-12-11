import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { QuietWindow, resolveGitDir } from '../src/git.js';
import { cleanDirs } from './helpers.js';

let root: string;
const dirs: string[] = [];

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-git-')));
  dirs.push(root);
});

afterEach(() => cleanDirs(dirs));

describe('QuietWindow', () => {
  it('is quiet for 2000 ms after a mark, and not at 2000 ms', () => {
    const w = new QuietWindow();
    w.mark(10_000);
    expect(w.isQuiet(10_000 + 1999)).toBe(true);
    expect(w.isQuiet(10_000 + 2000)).toBe(false);
  });

  it('is not quiet before any mark', () => {
    expect(new QuietWindow().isQuiet(10_000)).toBe(false);
  });

  it('takes a custom length', () => {
    const w = new QuietWindow(500);
    w.mark(0);
    expect(w.isQuiet(499)).toBe(true);
    expect(w.isQuiet(500)).toBe(false);
  });
});

describe('resolveGitDir', () => {
  it('returns the .git directory itself', () => {
    mkdirSync(join(root, '.git'));
    expect(resolveGitDir(root)).toBe(join(root, '.git'));
  });

  it('follows a .git file with a gitdir pointer, resolved against the root', () => {
    mkdirSync(join(root, 'real-git-dir'));
    writeFileSync(join(root, '.git'), 'gitdir: real-git-dir\n');
    expect(resolveGitDir(root)).toBe(join(root, 'real-git-dir'));
  });

  it('returns null when there is no .git', () => {
    expect(resolveGitDir(root)).toBeNull();
  });
});
