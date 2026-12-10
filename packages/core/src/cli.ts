#!/usr/bin/env node
import { buildIndex } from './indexer.js';
import { summarize } from './summary.js';
import { loadMap } from './map/store.js';
import { assignFiles } from './map/assign.js';
import { buildView } from './map/view.js';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const USAGE = 'usage: zoomout-core <index|summary|view> <root> [boxId]';

async function main(argv: string[]): Promise<number> {
  const [cmd, rootArg, boxId = 'app'] = argv;
  if (!cmd || !rootArg || !['index', 'summary', 'view'].includes(cmd)) {
    process.stderr.write(USAGE + '\n');
    return 1;
  }
  const root = resolve(rootArg);
  if (!existsSync(root)) { process.stderr.write(`error: no such directory: ${root}\n`); return 1; }

  if (cmd === 'view' && !existsSync(join(root, '.codemap'))) {
    process.stderr.write(`error: no .codemap directory in ${root}; run the map skill first\n`);
    return 2;
  }
  const index = await buildIndex(root);
  if (cmd === 'index') { process.stdout.write(JSON.stringify(index) + '\n'); return 0; }
  if (cmd === 'summary') { process.stdout.write(summarize(index) + '\n'); return 0; }

  const { map, problems } = await loadMap(root);
  if (!map.boxes[boxId]) { process.stderr.write(`error: unknown box "${boxId}"\n`); return 1; }
  const view = buildView(map, index, assignFiles(map, index), boxId);
  process.stdout.write(JSON.stringify({ view, problems }, null, 2) + '\n');
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  (err) => { process.stderr.write(`error: ${err instanceof Error ? err.message : String(err)}\n`); process.exitCode = 1; },
);
