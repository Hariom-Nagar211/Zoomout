import { expect, test } from 'vitest';
import { getParser } from '../src/parse/loader.js';

test('parses TypeScript, TSX, JavaScript and Python', async () => {
  for (const [lang, src] of [['ts','const a: number = 1;'],['tsx','const A = () => <div/>;'],['js','function f(){}'],['py','def f():\n  pass\n']] as const) {
    const tree = (await getParser(lang)).parse(src);
    expect(tree.rootNode.hasError).toBe(false);
  }
});
test('returns the same parser instance on repeat calls', async () => {
  expect(await getParser('py')).toBe(await getParser('py'));
});

import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';

test('setWasmDir loads the runtime and grammars from the given folder', async () => {
  const req = createRequire(import.meta.url);
  const tmp = mkdtempSync(join(tmpdir(), 'zo-wasm-'));
  try {
    copyFileSync(req.resolve('web-tree-sitter/tree-sitter.wasm'), join(tmp, 'tree-sitter.wasm'));
    for (const f of ['typescript', 'tsx', 'javascript', 'python']) {
      copyFileSync(req.resolve(`tree-sitter-wasms/out/tree-sitter-${f}.wasm`), join(tmp, `tree-sitter-${f}.wasm`));
    }
    vi.resetModules();
    const mod = await import('../src/parse/loader.js');
    mod.setWasmDir(tmp);
    const tree = (await mod.getParser('py')).parse('def f():\n  pass\n');
    expect(tree.rootNode.hasError).toBe(false);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
test('setWasmDir throws once a parser has been requested', async () => {
  vi.resetModules();
  const mod = await import('../src/parse/loader.js');
  await mod.getParser('py');
  expect(() => mod.setWasmDir('/nowhere')).toThrow();
});
test('setWasmDir really redirects loading: an empty folder makes getParser reject', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zo-empty-'));
  try {
    vi.resetModules();
    const mod = await import('../src/parse/loader.js');
    mod.setWasmDir(tmp);
    await expect(mod.getParser('py')).rejects.toThrow();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
