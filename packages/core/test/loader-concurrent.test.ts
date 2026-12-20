import { expect, test } from 'vitest';
import { getParser } from '../src/parse/loader.js';

// Its own file, so the tree-sitter runtime starts fresh in this worker and the
// first grammar loads really do overlap.
test('grammars requested at the same time all load and parse', async () => {
  // Overlapping loads used to race in web-tree-sitter on Node 20: one grammar
  // failed with "bad export type for 'tree_sitter_*_external_scanner_create'".
  const cases = [['ts', 'const a: number = 1;'], ['tsx', 'const A = () => <div/>;'],
    ['js', 'function f(){}'], ['py', 'def f():\n  pass\n']] as const;
  const parsers = await Promise.all(cases.map(([lang]) => getParser(lang)));
  cases.forEach(([, src], i) => expect(parsers[i].parse(src).rootNode.hasError).toBe(false));
});
