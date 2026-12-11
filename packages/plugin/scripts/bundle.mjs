import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(PKG, '..', '..');

const BANNER = [
  '#!/usr/bin/env node',
  "import { createRequire as __zoCreateRequire } from 'node:module';",
  "import { fileURLToPath as __zoFileURLToPath } from 'node:url';",
  "import { dirname as __zoDirname } from 'node:path';",
  'const require = __zoCreateRequire(import.meta.url);',
  'const __filename = __zoFileURLToPath(import.meta.url);',
  'const __dirname = __zoDirname(__filename);',
].join('\n');

/** Bundles the CLI into `outFile` (same options every time; only the path differs). */
export async function bundle(outFile) {
  const result = await build({
    absWorkingDir: PKG,
    entryPoints: ['src/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    mainFields: ['module', 'main'],
    minify: false,
    legalComments: 'none',
    banner: { js: BANNER },
    alias: { '@zoomout/core': join(REPO, 'packages', 'core', 'src', 'index.ts') },
    write: false,
    outfile: 'zoomout.mjs',
    logLevel: 'warning',
  });
  const text = result.outputFiles[0].text.replace(/\r\n/g, '\n');
  mkdirSync(dirname(resolve(outFile)), { recursive: true });
  writeFileSync(outFile, text, 'utf8');
}

function copyWasm() {
  const dest = join(PKG, 'bin', 'wasm');
  mkdirSync(dest, { recursive: true });
  const from = [
    join(REPO, 'node_modules', 'web-tree-sitter', 'tree-sitter.wasm'),
    ...['typescript', 'tsx', 'javascript', 'python'].map((g) =>
      join(REPO, 'node_modules', 'tree-sitter-wasms', 'out', `tree-sitter-${g}.wasm`)),
  ];
  for (const f of from) copyFileSync(f, join(dest, f.split(/[\\/]/).pop()));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await bundle(join(PKG, 'bin', 'zoomout.mjs'));
  copyWasm();
}
