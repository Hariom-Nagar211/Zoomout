import { expect, test } from 'vitest';
import { extractPy } from '../src/parse/python.js';

test('symbols, imports, routers, routes, includes', async () => {
  const src = [
    'from fastapi import APIRouter, FastAPI',
    'from routers import items as it',
    'from . import deps',
    'import services.billing',
    'router = APIRouter(prefix="/items")',
    '@router.get("/{item_id}")',
    'async def read_item(item_id: int): ...',
    'class Repo:',
    '    def save(self): ...',
    'app = FastAPI()',
    'app.include_router(it.router, prefix="/api")',
  ].join('\n');
  const r = await extractPy(src);
  expect(r.imports).toEqual([
    {specifier:'fastapi',names:['APIRouter','FastAPI'],line:1},{specifier:'routers',names:['items:it'],line:2},
    {specifier:'.',names:['deps'],line:3},{specifier:'services.billing',names:['services'],line:4,plain:true}]);
  expect(r.routers).toEqual([{varName:'router',prefix:'/items'},{varName:'app',prefix:'',app:true}]);
  expect(r.routes).toEqual([{method:'GET',path:'/{item_id}',routerVar:'router',handler:'read_item',line:6}]);
  expect(r.includes).toEqual([{target:'it.router',prefix:'/api',line:11,owner:'app'}]);
  expect(r.symbols.map(s => [s.name, s.kind, s.startLine])).toEqual([['read_item','function',6],['Repo','class',8],['Repo.save','method',9]]);
});
test('half-written python returns recovered symbols with parseError', async () => {
  const r = await extractPy('def ok():\n    pass\ndef broken(:\n');
  expect(r.parseError).toBe(true);
  expect(r.symbols.map(s => s.name)).toContain('ok');
});
test('import forms: as, relative, wildcard, parenthesised', async () => {
  const r = await extractPy('import a.b as c\nfrom ..pkg import m\nfrom x import *\nfrom y import (p,\n  q as r)\nimport os, sys as s\n');
  expect(r.imports).toEqual([
    {specifier:'a.b',names:['c'],line:1,plain:true},{specifier:'..pkg',names:['m'],line:2},{specifier:'x',names:['*'],line:3},
    {specifier:'y',names:['p','q:r'],line:4},{specifier:'os',names:['os'],line:6,plain:true},{specifier:'sys',names:['s'],line:6,plain:true}]);
});
test('route verbs map via safe lookup; non-verbs ignored; CRLF ok', async () => {
  const r = await extractPy('r = APIRouter()\r\n@r.post("/a")\r\ndef a(): ...\r\n@r.constructor("/b")\r\ndef b(): ...\r\n@r.delete("/c")\r\ndef c(): ...\r\n');
  expect(r.routes.map(x => [x.method, x.path, x.handler])).toEqual([['POST','/a','a'],['DELETE','/c','c']]);
  expect(r.routers).toEqual([{varName:'r',prefix:''}]);
});
test('include_router without prefix; bare router target', async () => {
  const r = await extractPy('app.include_router(router)\n');
  expect(r.includes).toEqual([{target:'router',prefix:'',line:1,owner:'app'}]);
});
test('never throws on half-written inputs; keeps earlier symbols', async () => {
  for (const tail of ['from x import (', '@router.get(', 'router = APIRouter(prefix=', 'app.include_router(']) {
    const r = await extractPy(`def good():\n    pass\n${tail}`);
    expect(r.parseError).toBe(true);
    expect(r.symbols.map(s => s.name)).toContain('good');
  }
});
test('comments inside call arguments are ignored', async () => {
  const r = await extractPy('app.include_router(  # users\n    users.router, prefix="/u")\n@router.get(  # list\n "/x")\ndef f(): ...\n');
  expect(r.includes).toEqual([{target:'users.router',prefix:'/u',line:1,owner:'app'}]);
  expect(r.routes).toEqual([{method:'GET',path:'/x',routerVar:'router',handler:'f',line:3}]);
});
test('non-literal prefix is flagged unresolved', async () => {
  const r = await extractPy('a = APIRouter(prefix=f"/v{N}")\nb = APIRouter(prefix=settings.X)\nc = APIRouter()\napp.include_router(a, prefix=PREFIX)\napp.include_router(b)\n');
  expect(r.routers).toEqual([
    {varName:'a',prefix:'',prefixUnresolved:true},{varName:'b',prefix:'',prefixUnresolved:true},{varName:'c',prefix:''}]);
  expect(r.includes).toEqual([{target:'a',prefix:'',prefixUnresolved:true,line:4,owner:'app'},{target:'b',prefix:'',line:5,owner:'app'}]);
});
test('include_router accepts router= keyword target', async () => {
  const r = await extractPy('app.include_router(router=x.router, prefix="/p")\n');
  expect(r.includes).toEqual([{target:'x.router',prefix:'/p',line:1,owner:'app'}]);
});
