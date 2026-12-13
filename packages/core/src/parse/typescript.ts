import { createHash } from 'node:crypto';
import type Parser from 'web-tree-sitter';
import type { CodeSymbol, HttpCall, HttpMethod, ParsedFile, RawImport } from '../types.js';
import { getParser } from './loader.js';

type Node = Parser.SyntaxNode;
type TsResult = Pick<ParsedFile, 'parseError' | 'symbols' | 'imports' | 'httpCalls'>;

// HTTP call detection is by camelCase name segments, never by raw substring (`capitalize('/x')` is not a call).
const segmentsOf = (name: string): string[] =>
  (name.replace(/^\$+/, '').match(/[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g) ?? []).map((x) => x.toLowerCase());
const edgeSegmentIn = (name: string, wanted: Set<string>): boolean => {
  const segs = segmentsOf(name);
  return segs.length > 0 && (wanted.has(segs[0]) || wanted.has(segs[segs.length - 1]));
};
const BARE_SEGMENTS = new Set(['fetch', 'request', 'api', 'http']);
const RECEIVER_SEGMENTS = new Set(['api', 'client', 'http', 'axios', 'ky', 'instance']);
const RECEIVER_DENY_RE = /redis|cache|map|store|storage/i;

/** The receiver's own name: the identifier itself, the last property of a member chain, or the callee name of a call. Never walks further. */
function receiverName(n: Node): string | undefined {
  if (n.type === 'identifier' || n.type === 'property_identifier') return n.text;
  if (n.type === 'member_expression') return n.childForFieldName('property')?.text;
  if (n.type === 'parenthesized_expression' || n.type === 'await_expression') {
    const inner = n.namedChildren[0];
    return inner ? receiverName(inner) : undefined;
  }
  if (n.type === 'call_expression') {
    const f = n.childForFieldName('function');
    if (!f) return undefined;
    if (f.type === 'member_expression' && f.childForFieldName('property')?.text === 'create') {
      const o = f.childForFieldName('object');
      return o ? receiverName(o) : undefined; // axios.create({...}).get(...)
    }
    return receiverName(f);
  }
  return undefined;
}
function isClientReceiver(n: Node): boolean {
  const name = receiverName(n);
  if (!name || RECEIVER_DENY_RE.test(name)) return false;
  return name === 'API' || edgeSegmentIn(name, RECEIVER_SEGMENTS);
}

const VERBS: Record<string, HttpMethod> = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE' };

export function normalizeCallPath(raw: string): string | null {
  let p = raw;
  while (p.startsWith('${')) {
    const end = p.indexOf('}');
    if (end < 0) break;
    p = p.slice(end + 1);
  }
  p = p.replace(/\$\{[^}]*\}/g, ':param');
  p = p.replace(/[?#].*$/s, '');
  if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
  return p.startsWith('/') ? p : null;
}

const hashOf = (n: Node) => createHash('sha1').update(n.text).digest('hex');
const symbol = (name: string, kind: CodeSymbol['kind'], n: Node): CodeSymbol => ({
  name, kind, startLine: n.startPosition.row + 1, endLine: n.endPosition.row + 1, hash: hashOf(n),
});
const strValue = (n: Node) => n.text.slice(1, -1);

function classSymbols(cls: Node, out: CodeSymbol[]): void {
  const name = cls.childForFieldName('name')?.text;
  if (!name) return;
  out.push(symbol(name, 'class', cls));
  for (const m of cls.childForFieldName('body')?.namedChildren ?? []) {
    const mName = m.type === 'method_definition' ? m.childForFieldName('name')?.text : undefined;
    if (mName) out.push(symbol(`${name}.${mName}`, 'method', m));
  }
}

function topLevelSymbols(root: Node): CodeSymbol[] {
  const out: CodeSymbol[] = [];
  for (let n of root.namedChildren) {
    if (n.type === 'export_statement') n = n.childForFieldName('declaration') ?? n;
    if (n.type === 'function_declaration' || n.type === 'generator_function_declaration') {
      const name = n.childForFieldName('name')?.text;
      if (name) out.push(symbol(name, 'function', n));
    } else if (n.type === 'class_declaration') {
      classSymbols(n, out);
    } else if (n.type === 'lexical_declaration' || n.type === 'variable_declaration') {
      for (const d of n.namedChildren) {
        const v = d.childForFieldName('value');
        const name = d.childForFieldName('name');
        if (d.type === 'variable_declarator' && name?.type === 'identifier' && v &&
            (v.type === 'arrow_function' || v.type === 'function_expression' || v.type === 'function' ||
             (v.type === 'call_expression' && !['require', 'import'].includes(v.childForFieldName('function')?.text ?? '')) ||
             v.type === 'tagged_template_expression')) {
          // a call / tagged template (forwardRef, memo, styled.div``) builds a component: treat as a function
          out.push(symbol(name.text, 'function', n));
        }
      }
    }
  }
  return out;
}

function importFromStatement(n: Node, source: Node): RawImport {
  const specifier = strValue(source);
  const names: string[] = [];
  const clause = n.namedChildren.find(c => c.type === 'import_clause');
  for (const c of clause?.namedChildren ?? []) {
    if (c.type === 'identifier') names.push(c.text);
    else if (c.type === 'namespace_import') {
      const id = c.namedChildren.find(x => x.type === 'identifier');
      if (id) names.push(id.text);
    }
    else if (c.type === 'named_imports') {
      for (const s of c.namedChildren) {
        if (s.type !== 'import_specifier') continue;
        const local = s.childForFieldName('alias') ?? s.childForFieldName('name');
        if (local) names.push(local.text);
      }
    }
  }
  return { specifier, names: names.length ? names : ['*'], line: n.startPosition.row + 1 };
}

/** Flatten a string / template / `+` concatenation into text with `${…}` for non-literal parts. */
function flattenPath(n: Node): string | null {
  if (n.type === 'string') return strValue(n);
  if (n.type === 'template_string') {
    return n.namedChildren.map(c => (c.type === 'template_substitution' ? '${…}' : c.text)).join('');
  }
  if (n.type === 'binary_expression' && n.childForFieldName('operator')?.text === '+') {
    const l = n.childForFieldName('left'), r = n.childForFieldName('right');
    if (!l || !r) return null;
    const lt = flattenPath(l), rt = flattenPath(r);
    if (lt === null && rt === null) return null;
    return (lt ?? '${…}') + (rt ?? '${…}');
  }
  return null;
}

function methodOption(arg: Node | undefined): HttpMethod | undefined {
  if (arg?.type !== 'object') return undefined;
  for (const p of arg.namedChildren) {
    if (p.type !== 'pair') continue;
    const k = p.childForFieldName('key');
    if (!k) continue;
    const key = k.type === 'string' ? strValue(k) : k.text;
    const v = p.childForFieldName('value');
    if (key === 'method' && v?.type === 'string') return VERBS[strValue(v).toLowerCase()];
  }
  return undefined;
}

function httpCallOf(call: Node): HttpCall | null {
  let fn = call.childForFieldName('function');
  // The grammar parses `await api.get<T>(...)` as a call of `await api.get`: look inside the await.
  if (fn?.type === 'await_expression') fn = fn.namedChildren[0] ?? null;
  const args = call.childForFieldName('arguments')?.namedChildren;
  if (!fn || !args?.length) return null;
  let prop: string | undefined;
  if (fn.type === 'identifier') {
    if (!edgeSegmentIn(fn.text, BARE_SEGMENTS)) return null;
  } else if (fn.type === 'member_expression') {
    prop = fn.childForFieldName('property')?.text.toLowerCase();
    const obj = fn.childForFieldName('object');
    const isWindowFetch = prop === 'fetch' && obj?.type === 'identifier' && (obj.text === 'window' || obj.text === 'globalThis');
    if (!isWindowFetch && (!prop || !VERBS[prop] || !obj || !isClientReceiver(obj))) return null;
  } else return null;
  const raw = flattenPath(args[0]);
  const path = raw === null ? null : normalizeCallPath(raw);
  if (path === null) return null;
  const method = (prop && VERBS[prop]) || methodOption(args[1]) || 'ANY';
  return { method, path, line: call.startPosition.row + 1 };
}

function walk(n: Node, imports: RawImport[], httpCalls: HttpCall[]): void {
  const src = n.childForFieldName('source');
  if (n.type === 'import_statement' && src) {
    imports.push(importFromStatement(n, src));
  } else if (n.type === 'export_statement' && src) {
    imports.push({ specifier: strValue(src), names: ['*'], line: n.startPosition.row + 1 });
  } else if (n.type === 'call_expression') {
    const fn = n.childForFieldName('function');
    const first = n.childForFieldName('arguments')?.namedChildren[0];
    if ((fn?.type === 'import' || (fn?.type === 'identifier' && fn.text === 'require')) && first?.type === 'string') {
      imports.push({ specifier: strValue(first), names: ['*'], line: n.startPosition.row + 1 });
    }
    const hc = httpCallOf(n);
    if (hc) httpCalls.push(hc);
  }
  for (const c of n.namedChildren) walk(c, imports, httpCalls);
}

export async function extractTs(source: string, lang: 'ts' | 'tsx' | 'js'): Promise<TsResult> {
  const parser = await getParser(lang);
  const imports: RawImport[] = [];
  const httpCalls: HttpCall[] = [];
  let symbols: CodeSymbol[] = [];
  let parseError = false;
  let tree: Parser.Tree | undefined;
  try {
    tree = parser.parse(source.replace(/\r\n/g, '\n'));
    parseError = tree.rootNode.hasError;
    symbols = topLevelSymbols(tree.rootNode);
    walk(tree.rootNode, imports, httpCalls);
  } catch {
    parseError = true; // never throw on a bad file; keep whatever was collected
  } finally {
    tree?.delete();
  }
  return { parseError, symbols, imports, httpCalls };
}
