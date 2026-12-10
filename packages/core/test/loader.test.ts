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
