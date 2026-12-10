// Pinned pair: web-tree-sitter 0.22.6 + tree-sitter-wasms 0.1.12 (exact versions, no ranges).
// Grammars from tree-sitter-wasms load under this runtime ABI; if upgrading either, re-run the loader tests.
import { createRequire } from 'node:module';
import Parser from 'web-tree-sitter';
import type { Lang } from '../types.js';

const require = createRequire(import.meta.url);

const GRAMMAR_FILES: Record<Lang, string> = {
  ts: 'tree-sitter-typescript.wasm',
  tsx: 'tree-sitter-tsx.wasm',
  js: 'tree-sitter-javascript.wasm',
  py: 'tree-sitter-python.wasm',
};

let initPromise: Promise<void> | undefined;
const parsers = new Map<Lang, Promise<Parser>>();

export function getParser(lang: Lang): Promise<Parser> {
  let p = parsers.get(lang);
  if (!p) {
    p = (async () => {
      initPromise ??= Parser.init();
      await initPromise;
      const wasm = require.resolve(`tree-sitter-wasms/out/${GRAMMAR_FILES[lang]}`);
      const language = await Parser.Language.load(wasm);
      const parser = new Parser();
      parser.setLanguage(language);
      return parser;
    })();
    parsers.set(lang, p);
  }
  return p;
}
