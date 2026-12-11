import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(PKG, '..', '..');
const DIST = join(PKG, 'dist');

mkdirSync(join(DIST, 'wasm'), { recursive: true });

await build({
  absWorkingDir: PKG,
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.cjs',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node20',
  external: ['vscode'],
  // core uses import.meta.url (createRequire); give the cjs bundle the equivalent.
  banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" },
  define: { 'import.meta.url': '__importMetaUrl' },
  mainFields: ['module', 'main'],
  legalComments: 'none',
  alias: { '@zoomout/core': join(REPO, 'packages', 'core', 'src', 'index.ts') },
  logLevel: 'warning',
});

await build({
  absWorkingDir: PKG,
  entryPoints: ['webview/main.tsx'],
  outfile: 'dist/webview.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { '@zoomout/core': join(REPO, 'packages', 'core', 'src', 'index.ts') },
  logLevel: 'warning',
});

const css = [
  join(REPO, 'node_modules', '@xyflow', 'react', 'dist', 'style.css'),
  join(PKG, 'webview', 'styles.css'),
].map((f) => readFileSync(f, 'utf8')).join('\n');
writeFileSync(join(DIST, 'webview.css'), css, 'utf8');

const wasm = [
  join(REPO, 'node_modules', 'web-tree-sitter', 'tree-sitter.wasm'),
  ...['typescript', 'tsx', 'javascript', 'python'].map((g) =>
    join(REPO, 'node_modules', 'tree-sitter-wasms', 'out', `tree-sitter-${g}.wasm`)),
];
for (const f of wasm) copyFileSync(f, join(DIST, 'wasm', f.split(/[\\/]/).pop()));
