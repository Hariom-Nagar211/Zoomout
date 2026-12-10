import { createHash } from 'node:crypto';
import type Parser from 'web-tree-sitter';
import type { CodeSymbol, HttpMethod, ParsedFile, RawImport, RouteDef, RouterDecl, RouterInclude } from '../types.js';
import { getParser } from './loader.js';

type Node = Parser.SyntaxNode;
type PyResult = Pick<ParsedFile, 'parseError' | 'symbols' | 'imports' | 'routes' | 'routers' | 'includes'>;

const VERBS = new Map<string, HttpMethod>([
  ['get', 'GET'], ['post', 'POST'], ['put', 'PUT'], ['patch', 'PATCH'], ['delete', 'DELETE'],
]);
const ROUTER_CTORS = new Set(['APIRouter', 'FastAPI']);

const hashOf = (n: Node) => createHash('sha1').update(n.text).digest('hex');
const symbol = (name: string, kind: CodeSymbol['kind'], n: Node): CodeSymbol => ({
  name, kind, startLine: n.startPosition.row + 1, endLine: n.endPosition.row + 1, hash: hashOf(n),
});

/** Plain (non-f) string literal value, or null. */
function strValue(n: Node | null | undefined): string | null {
  if (!n || n.type !== 'string') return null;
  const m = /^([A-Za-z]*)("""|'''|"|')([\s\S]*)$/.exec(n.text);
  if (!m || /f/i.test(m[1])) return null;
  const body = m[3];
  return body.endsWith(m[2]) ? body.slice(0, body.length - m[2].length) : null;
}

/** Unwrap `decorated_definition` to the underlying def/class, keeping the outer node for lines/hash. */
function definitionOf(n: Node): { outer: Node; def: Node; decorators: Node[] } | null {
  if (n.type === 'decorated_definition') {
    const def = n.childForFieldName('definition');
    if (!def) return null;
    return { outer: n, def, decorators: n.namedChildren.filter(c => c.type === 'decorator') };
  }
  return { outer: n, def: n, decorators: [] };
}

function kwString(args: Node[], key: string): string | null {
  for (const a of args) {
    if (a.type === 'keyword_argument' && a.childForFieldName('name')?.text === key) {
      return strValue(a.childForFieldName('value'));
    }
  }
  return null;
}

/** `prefix=` kwarg: literal value, '' when absent, or unresolved when present but not a plain string. */
function prefixOf(args: Node[]): { prefix: string; prefixUnresolved?: true } {
  const present = args.some(a => a.type === 'keyword_argument' && a.childForFieldName('name')?.text === 'prefix');
  const v = kwString(args, 'prefix');
  if (v !== null) return { prefix: v };
  return present ? { prefix: '', prefixUnresolved: true } : { prefix: '' };
}

function callArgs(call: Node): Node[] {
  return (call.childForFieldName('arguments')?.namedChildren ?? []).filter(a => a.type !== 'comment');
}

function collectSymbols(root: Node, out: CodeSymbol[], routes: RouteDef[]): void {
  for (const n of root.namedChildren) {
    const d = definitionOf(n);
    if (!d) continue;
    const name = d.def.childForFieldName('name')?.text;
    if (!name) continue;
    if (d.def.type === 'function_definition') {
      out.push(symbol(name, 'function', d.outer));
      for (const dec of d.decorators) {
        const r = routeOf(dec, name);
        if (r) routes.push(r);
      }
    } else if (d.def.type === 'class_definition') {
      out.push(symbol(name, 'class', d.outer));
      for (const m of d.def.childForFieldName('body')?.namedChildren ?? []) {
        const md = definitionOf(m);
        const mName = md?.def.type === 'function_definition' ? md.def.childForFieldName('name')?.text : undefined;
        if (md && mName) out.push(symbol(`${name}.${mName}`, 'method', md.outer));
      }
    }
  }
}

function routeOf(dec: Node, handler: string): RouteDef | null {
  const call = dec.namedChildren[0];
  if (call?.type !== 'call') return null;
  const fn = call.childForFieldName('function');
  if (fn?.type !== 'attribute') return null;
  const obj = fn.childForFieldName('object');
  const method = VERBS.get(fn.childForFieldName('attribute')?.text ?? '');
  if (!method || obj?.type !== 'identifier') return null;
  const args = callArgs(call);
  const first = args.find(a => a.type !== 'keyword_argument');
  const path = strValue(first) ?? kwString(args, 'path');
  if (path === null) return null;
  return { method, path, routerVar: obj.text, handler, line: dec.startPosition.row + 1 };
}

function importOf(n: Node): RawImport[] {
  const line = n.startPosition.row + 1;
  if (n.type === 'import_statement') {
    const out: RawImport[] = [];
    for (const c of n.namedChildren) {
      if (c.type === 'dotted_name') out.push({ specifier: c.text, names: [c.text.split('.')[0]], line, plain: true });
      else if (c.type === 'aliased_import') {
        const nm = c.childForFieldName('name')?.text, al = c.childForFieldName('alias')?.text;
        if (nm) out.push({ specifier: nm, names: [al ?? nm.split('.')[0]], line, plain: true });
      }
    }
    return out;
  }
  const mod = n.childForFieldName('module_name');
  if (!mod) return [];
  const names: string[] = [];
  let first = true;
  for (const c of n.namedChildren) {
    if (first) { first = false; continue; } // module_name is the first named child
    if (c.type === 'dotted_name') names.push(c.text);
    else if (c.type === 'aliased_import') {
      const nm = c.childForFieldName('name')?.text, al = c.childForFieldName('alias')?.text;
      if (nm) names.push(al && al !== nm ? `${nm}:${al}` : nm);
    } else if (c.type === 'wildcard_import') names.push('*');
  }
  return [{ specifier: mod.text, names: names.length ? names : ['*'], line }];
}

function routerOf(stmt: Node): RouterDecl | null {
  const asg = stmt.namedChildren[0];
  if (stmt.type !== 'expression_statement' || asg?.type !== 'assignment') return null;
  const left = asg.childForFieldName('left'), right = asg.childForFieldName('right');
  if (left?.type !== 'identifier' || right?.type !== 'call') return null;
  const ctor = right.childForFieldName('function');
  const ctorName = ctor?.type === 'identifier' ? ctor.text : ctor?.type === 'attribute' ? ctor.childForFieldName('attribute')?.text : undefined;
  if (!ctorName || !ROUTER_CTORS.has(ctorName)) return null;
  return { varName: left.text, ...(ctorName === 'APIRouter' ? prefixOf(callArgs(right)) : { prefix: '', app: true as const }) };
}

function includeOf(call: Node): RouterInclude | null {
  const fn = call.childForFieldName('function');
  if (fn?.type !== 'attribute' || fn.childForFieldName('attribute')?.text !== 'include_router') return null;
  const args = callArgs(call);
  const target = args.find(a => a.type !== 'keyword_argument')
    ?? args.find(a => a.type === 'keyword_argument' && a.childForFieldName('name')?.text === 'router')?.childForFieldName('value');
  if (!target) return null;
  const obj = fn.childForFieldName('object');
  const owner = obj?.type === 'identifier' ? obj.text : undefined;
  return { target: target.text, ...prefixOf(args), line: call.startPosition.row + 1, ...(owner ? { owner } : {}) };
}

function walk(n: Node, imports: RawImport[], includes: RouterInclude[]): void {
  if (n.type === 'import_statement' || n.type === 'import_from_statement') imports.push(...importOf(n));
  else if (n.type === 'call') {
    const inc = includeOf(n);
    if (inc) includes.push(inc);
  }
  for (const c of n.namedChildren) walk(c, imports, includes);
}

export async function extractPy(source: string): Promise<PyResult> {
  const parser = await getParser('py');
  const imports: RawImport[] = [];
  const includes: RouterInclude[] = [];
  const routes: RouteDef[] = [];
  const routers: RouterDecl[] = [];
  const symbols: CodeSymbol[] = [];
  let parseError = false;
  let tree: Parser.Tree | undefined;
  try {
    tree = parser.parse(source.replace(/\r\n/g, '\n'));
    parseError = tree.rootNode.hasError;
    collectSymbols(tree.rootNode, symbols, routes);
    for (const stmt of tree.rootNode.namedChildren) {
      const r = routerOf(stmt);
      if (r) routers.push(r);
    }
    walk(tree.rootNode, imports, includes);
  } catch {
    parseError = true; // never throw on a bad file; keep whatever was collected
  } finally {
    tree?.delete();
  }
  return { parseError, symbols, imports, routes, routers, includes };
}
