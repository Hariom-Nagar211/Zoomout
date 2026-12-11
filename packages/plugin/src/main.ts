import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setWasmDir } from '@zoomout/core';
import { run } from './cli.js';

setWasmDir(join(dirname(fileURLToPath(import.meta.url)), 'wasm'));
const r = await run(process.argv.slice(2), process.cwd());
if (r.out) process.stdout.write(r.out);
if (r.err) process.stderr.write(r.err);
process.exitCode = r.code;
