import { cpSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveBox } from '@zoomout/core';
import type { Box } from '@zoomout/core';

const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url));

/** Copies the mini-app fixture into a fresh temp dir and saves its five boxes. */
export async function makeMiniApp(prefix: string, dirs: string[]): Promise<string> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  dirs.push(dir);
  cpSync(FIXTURE, dir, { recursive: true });
  const f = (v: string) => ({ value: v, setBy: 'ai' as const });
  const box = (id: string, parent: string | null, kind: Box['kind'], pats: string[]): Box => ({
    id, parent, kind, name: f(id), description: f(`the ${id}`),
    files: pats.map((p) => ({ pattern: p, setBy: 'ai' as const })), inferredEdges: [],
  });
  for (const b of [
    box('app', null, 'app', []), box('frontend', 'app', 'area', ['frontend/**']), box('backend', 'app', 'area', ['backend/**']),
    box('api', 'backend', 'module', ['backend/routers/**']), box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
  ]) await saveBox(dir, b);
  return dir;
}

export function cleanDirs(dirs: string[]): void {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
}
