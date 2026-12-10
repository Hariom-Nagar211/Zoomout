import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { detectLang, isTestFile, toPosix } from '../scan.js';
import type { ParsedFile } from '../types.js';
import { extractPy } from './python.js';
import { extractTs } from './typescript.js';

export async function parseFile(root: string, path: string): Promise<ParsedFile | null> {
  const p = toPosix(path);
  const lang = detectLang(p);
  if (!lang) return null;
  const source = (await fs.readFile(join(root, p), 'utf8')).replace(/\r\n/g, '\n');
  const base = { path: p, lang, isTest: isTestFile(p), contentHash: createHash('sha1').update(source).digest('hex') };
  if (lang === 'py') {
    const r = await extractPy(source);
    return { ...base, parseError: r.parseError, symbols: r.symbols, imports: r.imports,
      routes: r.routes, routers: r.routers, includes: r.includes, httpCalls: [] };
  }
  const r = await extractTs(source, lang);
  return { ...base, parseError: r.parseError, symbols: r.symbols, imports: r.imports,
    routes: [], routers: [], includes: [], httpCalls: r.httpCalls };
}
