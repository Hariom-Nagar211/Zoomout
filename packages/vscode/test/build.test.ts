import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = join(dirname(fileURLToPath(import.meta.url)), '..');
// Exact strings that live in bundled library code and are never fetched.
const ALLOWED_URLS: string[] = [
  'http:///org/eclipse/emf/ecore/util/ExtendedMetaData', // elkjs: EMF metadata key
  'http://www.eclipse.org/elk/ElkGraph', // elkjs: graph namespace identifier
  'http://www.eclipse.org/emf/2002/Ecore', // elkjs: EMF namespace identifier
  'http://www.eclipse.org/emf/2003/XMLType', // elkjs: EMF namespace identifier
  'https://${u}flow.dev/error#001', // @xyflow/react: error-message link text
  'https://react.dev/errors/', // react-dom: error-message link text
  'https://reactflow.dev/', // @xyflow/react: attribution link (hidden by proOptions)
  'https://reactflow.dev?utm_source=attribution', // @xyflow/react: attribution link (hidden by proOptions)
];

describe('build', () => {
  it('writes every output and the webview has no network URLs', () => {
    execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: PKG, stdio: 'pipe' });
    for (const f of ['extension.cjs', 'webview.js', 'webview.css',
      'wasm/tree-sitter.wasm', 'wasm/tree-sitter-typescript.wasm', 'wasm/tree-sitter-tsx.wasm',
      'wasm/tree-sitter-javascript.wasm', 'wasm/tree-sitter-python.wasm']) {
      expect(existsSync(join(PKG, 'dist', f)), f).toBe(true);
    }
    const js = readFileSync(join(PKG, 'dist', 'webview.js'), 'utf8');
    const urls = (js.match(/https?:\/\/[^\s"'`)\\]+/g) ?? [])
      .filter((u) => !u.startsWith('http://www.w3.org/') && !ALLOWED_URLS.includes(u));
    expect(urls).toEqual([]);
  }, 60000);
});
