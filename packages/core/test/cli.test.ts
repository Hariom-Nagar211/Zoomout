import { beforeAll, expect, test } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { saveBox } from '../src/map/store.js';
import type { Box } from '../src/types.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));
const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const PKG = fileURLToPath(new URL('..', import.meta.url));

beforeAll(() => {
  const r = spawnSync('npm', ['run', 'build'], { cwd: PKG, shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('build failed: ' + r.stdout + r.stderr);
}, 120000);

const run = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
const listing = (d: string) => readdirSync(d, { recursive: true }).map(String).sort();

function box(id: string, parent: string | null, kind: Box['kind'], patterns: string[]): Box {
  return { id, parent, kind, name: { value: id, setBy: 'ai' }, description: { value: id + ' d', setBy: 'ai' }, files: patterns.map((pattern) => ({ pattern, setBy: 'ai' as const })), inferredEdges: [] };
}

test('cli summary prints and writes nothing', () => {
  const before = listing(FIXTURE);
  const r = run('summary', FIXTURE);
  expect(r.status).toBe(0);
  expect(r.stdout).toContain('# Repo summary');
  expect(listing(FIXTURE)).toEqual(before);
});

test('cli index prints JSON', () => {
  const r = run('index', FIXTURE);
  expect(r.status).toBe(0);
  expect(JSON.parse(r.stdout).files['backend/main.py']).toBeTruthy();
});

test('cli view without .codemap exits 2', () => {
  const r = run('view', FIXTURE);
  expect(r.status).toBe(2);
});

test('cli view with .codemap prints view JSON', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zoomout-cli-'));
  try {
    cpSync(FIXTURE, tmp, { recursive: true });
    await saveBox(tmp, box('app', null, 'app', []));
    await saveBox(tmp, box('backend', 'app', 'area', ['backend/**']));
    await saveBox(tmp, box('frontend', 'app', 'area', ['frontend/**']));
    const r = run('view', tmp);
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.view.nodes.length).toBeGreaterThan(0);
    expect(Array.isArray(out.problems)).toBe(true);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
