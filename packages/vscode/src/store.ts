import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Highlights } from './turns.js';

const LOCAL = ['.codemap', '.local'];
const SHA_PATTERN = /^[0-9a-f]{40}$/;

const localDir = (root: string): string => join(root, ...LOCAL);
const baselineDir = (root: string): string => join(localDir(root), 'baseline');
const highlightsFile = (root: string): string => join(localDir(root), 'turns.json');

/** A project without `.codemap/` is never written to, also when the folder goes away while the map is open. */
const hasCodemap = (root: string): boolean => existsSync(join(root, '.codemap'));

/** Stores file contents by sha1 under `.codemap/.local/baseline/`. Nothing is written until the first `put`. */
export class BaselineStore {
  constructor(private readonly root: string) {}

  put(content: string): string {
    const sha = createHash('sha1').update(content, 'utf8').digest('hex');
    const file = join(baselineDir(this.root), `${sha}.txt`);
    if (!existsSync(file) && hasCodemap(this.root)) {
      mkdirSync(baselineDir(this.root), { recursive: true });
      writeFileSync(file, content, 'utf8');
    }
    return sha;
  }

  get(sha: string): string | null {
    if (!SHA_PATTERN.test(sha)) return null;
    const file = join(baselineDir(this.root), `${sha}.txt`);
    return existsSync(file) ? readFileSync(file, 'utf8') : null;
  }

  clear(): void {
    rmSync(baselineDir(this.root), { recursive: true, force: true });
  }
}

function emptyHighlights(): Highlights {
  return { v: 1, turns: [], outside: {} };
}

/** Reads saved highlights, leaving out turns that changed nothing. Files saved by 0.1.0 have no kind; they are code. Missing, corrupt or wrong-version files give empty highlights. */
export function loadHighlights(root: string): Highlights {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(highlightsFile(root), 'utf8'));
  } catch {
    return emptyHighlights();
  }
  if (typeof parsed !== 'object' || parsed === null) return emptyHighlights();
  const o = parsed as Record<string, unknown>;
  const valid = o.v === 1
    && Array.isArray(o.turns)
    && typeof o.outside === 'object' && o.outside !== null;
  if (!valid) return emptyHighlights();
  const h = parsed as Highlights;
  const turns = h.turns.filter((t) => Array.isArray(t?.files) && t.files.length > 0);
  return { ...h, turns: turns.map((t) => ({ ...t, files: t.files.map((f) => ({ ...f, kind: f.kind ?? 'code' })) })) };
}

/** Writes highlights to a temp file, then renames it over `turns.json`. */
export function saveHighlights(root: string, h: Highlights): void {
  if (!hasCodemap(root)) return;
  mkdirSync(localDir(root), { recursive: true });
  const file = highlightsFile(root);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(h, null, 2), 'utf8');
  renameSync(tmp, file);
}
