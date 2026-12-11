import { beforeAll, describe, expect, test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildIndex } from '../src/indexer.js';
import { parseBox } from '../src/map/store.js';
import { MAX_DESCRIPTION_CHARS, MAX_LABEL_CHARS, MAX_NAME_CHARS } from '../src/limits.js';
import { parseProposal, validateProposal } from '../src/proposal.js';
import type { Box, CodeMap, SetBy, StructureIndex } from '../src/types.js';

const FIXTURE = fileURLToPath(new URL('./fixtures/mini-app', import.meta.url));
let IDX: StructureIndex;
beforeAll(async () => { IDX = await buildIndex(FIXTURE); });

function box(id: string, parent: string | null, kind: Box['kind'], patterns: Array<string | [string, SetBy]> = [], over: Partial<Box> = {}): Box {
  return {
    id, parent, kind,
    name: { value: id, setBy: 'ai' }, description: { value: `the ${id}`, setBy: 'ai' },
    files: patterns.map(p => (typeof p === 'string' ? { pattern: p, setBy: 'ai' as SetBy } : { pattern: p[0], setBy: p[1] })),
    inferredEdges: [], ...over,
  };
}
const valid = (): Box[] => [
  box('app', null, 'app'),
  box('frontend', 'app', 'area', ['frontend/**']),
  box('backend', 'app', 'area', ['backend/**']),
  box('api', 'backend', 'module', ['backend/routers/**']),
  box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
];
const mapOf = (boxes: Box[]): CodeMap => ({ boxes: Object.fromEntries(boxes.map(b => [b.id, b])) });
const run = (boxes: Box[]) => validateProposal(mapOf(boxes), IDX);
const errors = (boxes: Box[]) => run(boxes).issues.filter(i => i.level === 'error');

describe('parseBox', () => {
  test('accepts a valid box and rejects shape and root-invariant problems', () => {
    expect('box' in parseBox(box('app', null, 'app'))).toBe(true);
    expect(parseBox('x')).toEqual({ error: 'not a JSON object' });
    expect(parseBox({ ...box('app', 'x', 'app') })).toHaveProperty('error');
    expect(parseBox(box('api', null, 'module'))).toHaveProperty('error');
  });
});

describe('parseProposal', () => {
  test('parses a valid proposal without issues', () => {
    const r = parseProposal({ boxes: valid() });
    expect(r.issues).toEqual([]);
    expect(Object.keys(r.map.boxes).sort()).toEqual(['api', 'app', 'backend', 'data', 'frontend']);
  });
  test('non-object input is an error', () => {
    expect(parseProposal(null).issues[0].level).toBe('error');
    expect(parseProposal({ boxes: 3 }).issues[0].level).toBe('error');
  });
  test('an invalid entry is an error carrying its string id as boxId', () => {
    const r = parseProposal({ boxes: [{ id: 'oops', parent: 'app' }] });
    expect(r.issues).toHaveLength(1);
    expect(r.issues[0]).toMatchObject({ level: 'error', boxId: 'oops' });
    expect(r.map.boxes).toEqual({});
  });
  test('an invalid entry with no id has no boxId', () => {
    const r = parseProposal({ boxes: [5] });
    expect(r.issues[0].boxId).toBeUndefined();
    expect(r.issues[0].message).toContain('boxes[0]');
  });
  test('duplicate ids are an error', () => {
    const r = parseProposal({ boxes: [...valid(), box('api', 'backend', 'module')] });
    expect(r.issues).toEqual([expect.objectContaining({ level: 'error', boxId: 'api' })]);
    expect(r.issues[0].message).toContain('duplicate');
  });
  test('ids must match the id pattern', () => {
    const r = parseProposal({ boxes: [box('Bad_Id', 'app', 'area')] });
    expect(r.issues[0]).toMatchObject({ level: 'error', boxId: 'Bad_Id' });
  });
});

describe('validateProposal', () => {
  test('a valid proposal has no errors and full coverage', () => {
    const r = run(valid());
    expect(r.issues.filter(i => i.level === 'error')).toEqual([]);
    expect(r.coverage.sourceFiles).toBeGreaterThan(0);
    expect(r.coverage.assigned).toBe(r.coverage.sourceFiles);
    expect(r.coverage.unsorted).toBe(0);
  });
  test('missing app', () => {
    expect(errors(valid().slice(1)).some(i => i.boxId === 'app')).toBe(true);
  });
  test('unknown parent', () => {
    const e = errors([...valid(), box('ghost', 'nowhere', 'module')]);
    expect(e).toContainEqual(expect.objectContaining({ boxId: 'ghost', level: 'error' }));
    expect(e.find(i => i.boxId === 'ghost')!.message).toContain('nowhere');
  });
  test('parent cycle', () => {
    const e = errors([...valid(), box('x', 'y', 'module'), box('y', 'x', 'module')]);
    expect(e.filter(i => i.message.includes('cycle')).map(i => i.boxId).sort()).toEqual(['x', 'y']);
  });
  test('area must have parent app', () => {
    const e = errors([...valid(), box('sub', 'backend', 'area')]);
    expect(e).toEqual([expect.objectContaining({ boxId: 'sub', level: 'error' })]);
  });
  test('module must have an area or module parent', () => {
    const e = errors([...valid(), box('m', 'app', 'module')]);
    expect(e).toEqual([expect.objectContaining({ boxId: 'm', level: 'error' })]);
  });
  test('more than 7 child boxes', () => {
    const kids = Array.from({ length: 8 }, (_, i) => box(`m${i}`, 'backend', 'module'));
    const e = errors([...valid(), ...kids]);
    expect(e).toEqual([expect.objectContaining({ boxId: 'backend', message: expect.stringContaining('has 10 child boxes (max 7)') })]);
  });
  test('ai pattern that matches nothing is an error; user pattern a warning', () => {
    const ai = run([...valid(), box('dead', 'backend', 'module', ['nope/**'])]);
    expect(ai.issues).toContainEqual(expect.objectContaining({ level: 'error', boxId: 'dead', message: expect.stringContaining('"nope/**"') }));
    const user = run([...valid(), box('dead', 'backend', 'module', [['nope/**', 'user']])]);
    expect(user.issues.filter(i => i.level === 'error')).toEqual([]);
    expect(user.issues).toContainEqual(expect.objectContaining({ level: 'warning', boxId: 'dead' }));
  });
  test('a pattern matching only test files is dead', () => {
    const e = errors([...valid(), box('t', 'backend', 'module', ['backend/tests/**'])]);
    expect(e).toContainEqual(expect.objectContaining({ boxId: 't' }));
  });
  test('an exact path matches', () => {
    expect(errors([...valid(), box('t', 'backend', 'module', ['backend/main.py'])])).toEqual([]);
  });
  test('name empty or too long', () => {
    expect(errors([...valid(), box('a1', 'backend', 'module', [], { name: { value: '', setBy: 'ai' } })])).toEqual([expect.objectContaining({ boxId: 'a1' })]);
    expect(errors([...valid(), box('a2', 'backend', 'module', [], { name: { value: 'x'.repeat(41), setBy: 'ai' } })])).toEqual([expect.objectContaining({ boxId: 'a2' })]);
    expect(errors([...valid(), box('a3', 'backend', 'module', [], { name: { value: 'x'.repeat(40), setBy: 'ai' } })])).toEqual([]);
  });
  test('limits are exported and used', () => {
    expect(MAX_NAME_CHARS).toBe(40);
    expect(MAX_DESCRIPTION_CHARS).toBe(160);
    expect(MAX_LABEL_CHARS).toBe(30);
    const e = errors([...valid(), box('n1', 'backend', 'module', [], { name: { value: 'x'.repeat(41), setBy: 'ai' } })]);
    expect(e.find(i => i.boxId === 'n1')!.message).toContain('(max 40)');
  });
  test('description too long or with newline', () => {
    expect(errors([...valid(), box('d1', 'backend', 'module', [], { description: { value: 'x'.repeat(161), setBy: 'ai' } })])).toEqual([expect.objectContaining({ boxId: 'd1' })]);
    expect(errors([...valid(), box('d2', 'backend', 'module', [], { description: { value: 'a\nb', setBy: 'ai' } })])).toEqual([expect.objectContaining({ boxId: 'd2' })]);
  });
  test('edges: unknown target, self target, long label', () => {
    const e = (to: string, label = 'uses') => errors([...valid(), box('ed', 'backend', 'module', [], { inferredEdges: [{ to, label, setBy: 'ai' }] })]);
    expect(e('nowhere')).toEqual([expect.objectContaining({ boxId: 'ed' })]);
    expect(e('ed')).toEqual([expect.objectContaining({ boxId: 'ed' })]);
    expect(e('api', 'x'.repeat(31))).toEqual([expect.objectContaining({ boxId: 'ed' })]);
    expect(e('api', 'x'.repeat(30))).toEqual([]);
  });
  test('user-set name, description and edge label over the limit are warnings, not errors', () => {
    const r = run([...valid(), box('u', 'backend', 'module', [], {
      name: { value: 'n'.repeat(47), setBy: 'user' },
      description: { value: 'd'.repeat(161), setBy: 'user' },
      inferredEdges: [{ to: 'api', label: 'l'.repeat(31), setBy: 'user' }],
    })]);
    expect(r.issues.filter(i => i.level === 'error')).toEqual([]);
    const warnings = r.issues.filter(i => i.level === 'warning' && i.boxId === 'u').map(i => i.message);
    expect(warnings).toEqual([
      expect.stringContaining('a description of 161 characters (max 160)'),
      expect.stringContaining('a name of 47 characters (max 40)'),
      expect.stringContaining('a label of 31 characters (max 30)'),
    ]);
  });
  test('a user-set empty name or a user-set description with a line break is a warning, not an error', () => {
    const r = run([...valid(), box('u', 'backend', 'module', [], {
      name: { value: '', setBy: 'user' },
      description: { value: 'first\nsecond', setBy: 'user' },
    })]);
    expect(r.issues.filter(i => i.level === 'error')).toEqual([]);
    const warnings = r.issues.filter(i => i.level === 'warning' && i.boxId === 'u').map(i => i.message);
    expect(warnings).toEqual([
      'box "u" has a description with a line break: use a single line',
      'box "u" has an empty name',
    ]);
  });
  test('warning: leaf module with more than 25 files', () => {
    const idx: StructureIndex = {
      root: '/x', edges: [],
      files: Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`src/f${i}.py`, { path: `src/f${i}.py`, lang: 'py', isTest: false, parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h' }])),
    } as StructureIndex;
    const r = validateProposal(mapOf([box('app', null, 'app'), box('src', 'app', 'area', ['src/**']), box('big', 'src', 'module', ['src/**'])]), idx);
    expect(r.issues).toEqual([expect.objectContaining({ level: 'warning', boxId: 'big', message: expect.stringContaining('regrouping') })]);
  });
  test('warning: low coverage lists unsorted directories', () => {
    const r = run([box('app', null, 'app'), box('frontend', 'app', 'area', ['frontend/**'])]);
    expect(r.coverage.assigned).toBeLessThan(r.coverage.sourceFiles);
    expect(r.coverage.unsorted).toBe(r.coverage.sourceFiles - r.coverage.assigned);
    const w = r.issues.find(i => i.level === 'warning')!;
    expect(w.message).toContain('backend/routers (');
  });
  test('issues sorted: errors first, then boxId, then message', () => {
    const r = run([...valid(), box('zz', 'backend', 'module', ['nope/**']), box('aa', 'backend', 'module', ['nope/**'], { name: { value: '', setBy: 'ai' } }),
      box('ww', 'backend', 'module', [['nope/**', 'user']])]);
    const keys = r.issues.map(i => `${i.level}:${i.boxId}`);
    expect(keys).toEqual(['error:aa', 'error:aa', 'error:zz', 'warning:ww']);
  });
});
