import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fsp from 'node:fs/promises';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readOthers } from '../src/others.js';
import type { OtherFile } from '../src/others.js';

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return { ...real, readFile: vi.fn(real.readFile) };
});
const lockNextRead = (): void => { vi.mocked(fsp.readFile).mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'EBUSY' })); };

let dir: string;
beforeEach(() => { dir = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-others-'))); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const put = (p: string, t: string | Buffer): void => writeFileSync(join(dir, p), t);
const read = async (p: string, have = new Map<string, OtherFile>(), cap?: number): Promise<OtherFile | undefined> =>
  (await readOthers(dir, [p], have, cap)).get(p);

describe('readOthers', () => {
  it('keeps the text of a text file', async () => {
    put('style.css', 'a { color: red }\n');
    expect((await read('style.css'))?.text).toBe('a { color: red }\n');
  });

  it('keeps no text for a binary file, but its hash follows the content', async () => {
    put('logo.png', Buffer.from([1, 0, 2]));
    const a = await read('logo.png');
    put('logo.png', Buffer.from([1, 0, 3]));
    const b = await read('logo.png');
    expect(a?.text).toBeNull();
    expect(b?.text).toBeNull();
    expect(b?.hash).not.toBe(a?.hash);
  });

  it('keeps no text for a file over 1 MB, but its hash follows its size', async () => {
    put('dump.sql', 'a'.repeat(1_000_001));
    const a = await read('dump.sql');
    put('dump.sql', 'a'.repeat(1_000_002));
    const b = await read('dump.sql');
    expect(a?.text).toBeNull();
    expect(b?.hash).not.toBe(a?.hash);
  });

  it('keeps no text past the total cap, counting what is already held', async () => {
    put('a.css', '12345678');
    put('b.css', '12345678');
    const held = await readOthers(dir, ['a.css'], new Map(), 10);
    expect(held.get('a.css')?.text).toBe('12345678');
    const both = await readOthers(dir, ['b.css'], held, 10);
    expect(both.get('a.css')?.text).toBe('12345678');
    expect(both.get('b.css')).toMatchObject({ text: null });
    expect(both.get('b.css')?.hash).toMatch(/^[0-9a-f]{40}$/);
  });

  it('replacing a file frees its room under the cap', async () => {
    put('a.css', '12345678');
    const held = await readOthers(dir, ['a.css'], new Map(), 10);
    put('a.css', '87654321');
    expect((await read('a.css', new Map(held), 10))?.text).toBe('87654321');
  });

  it('keeps what it knew about a file it cannot read right now', async () => {
    put('app.db', 'x');
    const held = await readOthers(dir, ['app.db'], new Map());
    lockNextRead();
    expect((await readOthers(dir, ['app.db'], held)).get('app.db')).toEqual(held.get('app.db'));
  });

  it('still knows about a file it could never read, without text', async () => {
    put('app.db', 'x');
    lockNextRead();
    const first = await read('app.db');
    expect(first?.text).toBeNull();
    expect((await read('app.db'))?.hash).not.toBe(first?.hash);
  });

  it('leaves out files that are gone', async () => {
    put('a.css', 'x');
    const held = await readOthers(dir, ['a.css'], new Map());
    rmSync(join(dir, 'a.css'));
    expect((await readOthers(dir, ['a.css'], held)).has('a.css')).toBe(false);
  });
});
