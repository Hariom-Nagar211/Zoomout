import { afterEach, describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = fileURLToPath(new URL('..', import.meta.url));
const BIN = join(PKG, 'bin', 'zoomout.mjs');
const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url));

const temps: string[] = [];
const tempDir = (prefix: string): string => { const d = mkdtempSync(join(tmpdir(), prefix)); temps.push(d); return d; };
afterEach(() => { for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('bundle', () => {
  it('(a) committed bundle is fresh', async () => {
    // @ts-expect-error plain script without types
    const { bundle } = await import('../scripts/bundle.mjs');
    const dir = tempDir('zo-fresh-');
    const out = join(dir, 'zoomout.mjs');
    await bundle(out);
    expect(readFileSync(out).equals(readFileSync(BIN))).toBe(true);
  }, 120000);

  it('(b) runs standalone with no node_modules reachable', () => {
    const dir = tempDir('zo-run-');
    const work = join(dir, 'app');
    cpSync(FIXTURE, work, { recursive: true });
    const r = spawnSync(process.execPath, [BIN, 'summary'], { cwd: work, encoding: 'utf8', timeout: 90000 });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('GET /api/items/{item_id} -> backend/routers/items.py');
  }, 120000);

  it('(c) contains no vendor or product names', () => {
    const text = readFileSync(BIN, 'utf8').toLowerCase();
    for (const s of ['cl' + 'aude', 'anth' + 'ropic']) expect(text).not.toContain(s);
  });
});
