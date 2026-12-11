// Pinned pair: web-tree-sitter 0.22.6 + tree-sitter-wasms 0.1.12 (exact versions, no ranges).
// Grammars from tree-sitter-wasms load under this runtime ABI; if upgrading either, re-run the loader tests.
import { createRequire } from 'node:module';
import { join } from 'node:path';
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
let wasmDir: string | undefined;

/** Must be called before the first getParser(); later calls throw. Loads tree-sitter.wasm and grammar files from `dir`. */
export function setWasmDir(dir: string): void {
  if (initPromise || parsers.size > 0) throw new Error('setWasmDir must be called before the first getParser()');
  wasmDir = dir;
}

export function getParser(lang: Lang): Promise<Parser> {
  let p = parsers.get(lang);
  if (!p) {
    p = (async () => {
      const dir = wasmDir;
      initPromise ??= dir
        ? Parser.init({ locateFile: (name: string) => join(dir, name) })
        : Parser.init();
      await initPromise;
      const wasm = dir ? join(dir, GRAMMAR_FILES[lang]) : require.resolve(`tree-sitter-wasms/out/${GRAMMAR_FILES[lang]}`);
      const language = await Parser.Language.load(wasm);
      const parser = new Parser();
      parser.setLanguage(language);
      return parser;
    })();
    parsers.set(lang, p);
  }
  return p;
}
