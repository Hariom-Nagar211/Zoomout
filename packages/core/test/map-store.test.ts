import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadMap, saveBox, deleteBox } from '../src/map/store.js';
import { guardUserFields } from '../src/map/guard.js';
import type { Box, CodeMap } from '../src/types.js';

let TMP: string;
beforeEach(() => { TMP = mkdtempSync(join(tmpdir(), 'zoomout-map-')); });
afterEach(() => { rmSync(TMP, { recursive: true, force: true }); });

const box = (id: string, parent: string | null, kind: Box['kind'], over: Partial<Box> = {}): Box => ({
  id, parent, kind,
  name: { value: id, setBy: 'ai' },
  description: { value: `${id} desc`, setBy: 'ai' },
  files: [], inferredEdges: [],
  ...over,
});
const BOX = box('app', null, 'app');
const boxesDir = () => join(TMP, '.codemap', 'boxes');
const write = (name: string, content: string) => {
  mkdirSync(boxesDir(), { recursive: true });
  writeFileSync(join(boxesDir(), name), content);
};

test('round trip: saveBox then loadMap', async () => {
  const app = box('app', null, 'app', { name: { value: 'My App', setBy: 'user' } });
  const area = box('payments', 'app', 'area', { files: [{ pattern: 'backend/pay/**', setBy: 'ai' }] });
  const mod = box('stripe', 'payments', 'module', {
    files: [{ pattern: 'backend/pay/stripe.py', setBy: 'user' }],
    inferredEdges: [{ to: 'payments', label: 'charges', setBy: 'ai' }],
  });
  for (const b of [app, area, mod]) await saveBox(TMP, b);
  const { map, problems } = await loadMap(TMP);
  expect(problems).toEqual([]);
  expect(map).toEqual({ boxes: { app, payments: area, stripe: mod } });
});

test('bad box files are reported, the rest still load', async () => {
  await saveBox(TMP, BOX);
  write('broken.json', '{');
  write('orphan.json', JSON.stringify(box('orphan', 'nope', 'area')));
  write('a.json', JSON.stringify(box('a', 'b', 'area')));
  write('b.json', JSON.stringify(box('b', 'a', 'area')));
  const { map, problems } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
  expect(problems.map(p => p.file).sort()).toEqual(['a.json', 'b.json', 'broken.json', 'orphan.json']);
});

test('id must match file name; non-json files ignored', async () => {
  await saveBox(TMP, BOX);
  write('x.json', JSON.stringify(box('y', 'app', 'area')));
  write('notes.txt', 'hello');
  const { map, problems } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
  expect(problems.map(p => p.file)).toEqual(['x.json']);
});

test('missing .codemap dir gives empty map and one problem', async () => {
  const { map, problems } = await loadMap(TMP);
  expect(map).toEqual({ boxes: {} });
  expect(problems).toHaveLength(1);
  expect(problems[0].message).toMatch(/app/);
});

test('box with wrong field types is skipped', async () => {
  await saveBox(TMP, BOX);
  write('bad1.json', JSON.stringify({ ...box('bad1', 'app', 'area'), name: 'plain string' }));
  write('bad2.json', JSON.stringify({ ...box('bad2', 'app', 'area'), files: 'nope' }));
  write('bad3.json', JSON.stringify({ ...box('bad3', 'app', 'area'), kind: 'galaxy' }));
  write('bad4.json', JSON.stringify({ ...box('bad4', 'app', 'area'), description: { value: 3, setBy: 'ai' } }));
  write('bad5.json', JSON.stringify({ ...box('bad5', 'app', 'area'), files: [{ pattern: 'a', setBy: 'robot' }] }));
  write('bad6.json', JSON.stringify({ ...box('bad6', 'app', 'area'), inferredEdges: [{ to: 1 }] }));
  write('bad7.json', 'null');
  const { map, problems } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
  expect(problems).toHaveLength(7);
});

test('children of a dropped box are dropped too', async () => {
  await saveBox(TMP, BOX);
  write('bad.json', '{');
  await saveBox(TMP, box('kid', 'bad', 'area'));
  const { map } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
});

test('saveBox rejects unsafe ids', async () => {
  await expect(saveBox(TMP, { ...BOX, id: '../evil' })).rejects.toThrow();
  await expect(saveBox(TMP, { ...BOX, id: 'A b' })).rejects.toThrow();
  await expect(saveBox(TMP, { ...BOX, id: '' })).rejects.toThrow();
  await expect(deleteBox(TMP, '../evil')).rejects.toThrow();
  expect(existsSync(join(TMP, 'evil.json'))).toBe(false);
});

test('saveBox is byte-stable, LF only, ordered keys, trailing newline', async () => {
  const b = box('app', null, 'app', { files: [{ setBy: 'user', pattern: 'a.ts' }] });
  const shuffled = { inferredEdges: [], files: b.files, description: b.description, name: b.name, kind: b.kind, parent: b.parent, id: b.id } as Box;
  await saveBox(TMP, shuffled);
  const first = readFileSync(join(boxesDir(), 'app.json'));
  await saveBox(TMP, shuffled);
  const second = readFileSync(join(boxesDir(), 'app.json'));
  expect(first.equals(second)).toBe(true);
  const text = first.toString('utf8');
  expect(text).not.toContain('\r');
  expect(text.endsWith('}\n')).toBe(true);
  expect(Object.keys(JSON.parse(text))).toEqual(['id', 'parent', 'kind', 'name', 'description', 'files', 'inferredEdges']);
  expect(Object.keys(JSON.parse(text).files[0])).toEqual(['pattern', 'setBy']);
  expect(text).toContain('\n  "id": "app"');
});

test('deleteBox removes the file and tolerates missing', async () => {
  await saveBox(TMP, BOX);
  await deleteBox(TMP, 'app');
  expect(existsSync(join(boxesDir(), 'app.json'))).toBe(false);
  await expect(deleteBox(TMP, 'app')).resolves.toBeUndefined();
});

const BEFORE: CodeMap = {
  boxes: {
    app: box('app', null, 'app'),
    payments: box('payments', 'app', 'area', {
      name: { value: 'Billing (mine)', setBy: 'user' },
      description: { value: 'my words', setBy: 'user' },
      files: [{ pattern: 'backend/services/stripe.py', setBy: 'user' }, { pattern: 'backend/pay.py', setBy: 'ai' }],
    }),
    notifications: box('notifications', 'app', 'area', { name: { value: 'Notify', setBy: 'user' } }),
    other: box('other', 'app', 'area'),
  },
};
const AFTER: CodeMap = {
  boxes: {
    app: box('app', null, 'app'),
    payments: box('payments', 'app', 'area', {
      name: { value: 'Payments', setBy: 'ai' },
      description: { value: 'ai words', setBy: 'ai' },
      files: [{ pattern: 'backend/pay.py', setBy: 'ai' }],
    }),
    other: box('other', 'app', 'area', { files: [{ pattern: 'backend/services/stripe.py', setBy: 'ai' }] }),
  },
};

test('guard restores user name, description, file assignment and deleted user box', () => {
  const { map, restored } = guardUserFields(BEFORE, AFTER);
  expect(map.boxes['payments'].name).toEqual({ value: 'Billing (mine)', setBy: 'user' });
  expect(map.boxes['payments'].description).toEqual({ value: 'my words', setBy: 'user' });
  expect(map.boxes['payments'].files).toContainEqual({ pattern: 'backend/services/stripe.py', setBy: 'user' });
  expect(map.boxes['other'].files).toEqual([]);
  expect(map.boxes['notifications']).toBeDefined();
  expect(restored).toHaveLength(4);
  expect(restored).toContain('app/payments: name restored');
  expect(restored).toContain('app/payments: description restored');
  expect(restored).toContain('app/payments: file backend/services/stripe.py restored');
  expect(restored).toContain('app/notifications: box restored');
});

test('guard lets AI change ai-set fields and add sub-boxes', () => {
  const before: CodeMap = { boxes: { app: box('app', null, 'app'), a: box('a', 'app', 'area', { files: [{ pattern: 'x.ts', setBy: 'ai' }] }) } };
  const after: CodeMap = {
    boxes: {
      app: box('app', null, 'app', { name: { value: 'Renamed by ai', setBy: 'ai' } }),
      a: box('a', 'app', 'area', { description: { value: 'new', setBy: 'ai' } }),
      sub: box('sub', 'a', 'module', { files: [{ pattern: 'x.ts', setBy: 'ai' }] }),
    },
  };
  const { map, restored } = guardUserFields(before, after);
  expect(restored).toEqual([]);
  expect(map).toEqual(after);
});

test('guard restores deleted ancestors of a deleted user box', () => {
  const before: CodeMap = {
    boxes: {
      app: box('app', null, 'app'),
      area: box('area', 'app', 'area'),
      mod: box('mod', 'area', 'module', { files: [{ pattern: 'm.ts', setBy: 'user' }] }),
    },
  };
  const after: CodeMap = { boxes: { app: box('app', null, 'app') } };
  const { map, restored } = guardUserFields(before, after);
  expect(Object.keys(map.boxes).sort()).toEqual(['app', 'area', 'mod']);
  expect(restored).toContain('app/area: box restored');
  expect(restored).toContain('app/area/mod: box restored');
});

test('guard does not mutate inputs and never throws', () => {
  const b = structuredClone(BEFORE);
  const a = structuredClone(AFTER);
  const out = guardUserFields(b, a);
  expect(b).toEqual(BEFORE);
  expect(a).toEqual(AFTER);
  expect(out.map).not.toBe(a);
  expect(out.map.boxes['payments']).not.toBe(a.boxes['payments']);
  expect(() => guardUserFields(null as any, undefined as any)).not.toThrow();
  expect(() => guardUserFields({ boxes: {} }, { boxes: {} })).not.toThrow();
});

test('app invariants: id app <=> parent null <=> kind app', async () => {
  await saveBox(TMP, BOX);
  write('rootless.json', JSON.stringify(box('rootless', null, 'area')));
  write('kindless.json', JSON.stringify(box('kindless', 'app', 'app')));
  const { map, problems } = await loadMap(TMP);
  expect(Object.keys(map.boxes)).toEqual(['app']);
  expect(problems.map(p => p.file).sort()).toEqual(['kindless.json', 'rootless.json']);
});

test('a malformed app box gives the empty map', async () => {
  write('app.json', JSON.stringify(box('app', 'other', 'area')));
  write('other.json', JSON.stringify(box('other', 'app', 'area')));
  const { map, problems } = await loadMap(TMP);
  expect(map).toEqual({ boxes: {} });
  expect(problems.length).toBeGreaterThan(0);
});

const edgeBox = (over: Partial<Box> = {}) => box('a', 'app', 'area', over);

test('guard restores user inferred edges (missing and relabelled) and restores a deleted box holding one', () => {
  const before: CodeMap = { boxes: { app: box('app', null, 'app'), a: edgeBox({ inferredEdges: [{ to: 'b', label: 'mine', setBy: 'user' }, { to: 'c', label: 'x', setBy: 'user' }] }), b: box('b', 'app', 'area'), c: box('c', 'app', 'area'), d: box('d', 'app', 'area', { inferredEdges: [{ to: 'b', label: 'keep', setBy: 'user' }] }) } };
  const after: CodeMap = { boxes: { app: box('app', null, 'app'), a: edgeBox({ inferredEdges: [{ to: 'b', label: 'ai label', setBy: 'ai' }] }), b: box('b', 'app', 'area'), c: box('c', 'app', 'area') } };
  const { map, restored } = guardUserFields(before, after);
  expect(map.boxes['a'].inferredEdges).toContainEqual({ to: 'b', label: 'mine', setBy: 'user' });
  expect(map.boxes['a'].inferredEdges).toContainEqual({ to: 'c', label: 'x', setBy: 'user' });
  expect(map.boxes['a'].inferredEdges).toHaveLength(2);
  expect(map.boxes['d']).toBeDefined();
  expect(restored).toContain('app/a: edge to b restored');
  expect(restored).toContain('app/a: edge to c restored');
});

test('guard keeps a user box under its before-parent', () => {
  const before: CodeMap = { boxes: { app: box('app', null, 'app'), p: box('p', 'app', 'area'), q: box('q', 'app', 'area'), m: box('m', 'p', 'module', { name: { value: 'Mine', setBy: 'user' } }) } };
  const after: CodeMap = { boxes: { ...structuredClone(before.boxes), m: box('m', 'q', 'module', { name: { value: 'Mine', setBy: 'user' } }) } };
  const { map, restored } = guardUserFields(before, after);
  expect(map.boxes['m'].parent).toBe('p');
  expect(restored).toContain('app/p/m: parent restored');
});

test('guard repairs a new parent cycle, and the result survives save + load', async () => {
  const before: CodeMap = { boxes: { app: box('app', null, 'app'), p: box('p', 'app', 'area', { name: { value: 'P', setBy: 'user' } }), c: box('c', 'p', 'module') } };
  const after: CodeMap = { boxes: { app: box('app', null, 'app'), p: box('p', 'c', 'area', { name: { value: 'P', setBy: 'user' } }), c: box('c', 'p', 'module') } };
  const { map } = guardUserFields(before, after);
  expect(map.boxes['p'].parent).toBe('app');
  for (const b of Object.values(map.boxes)) await saveBox(TMP, b);
  const loaded = await loadMap(TMP);
  expect(loaded.problems).toEqual([]);
  expect(Object.keys(loaded.map.boxes).sort()).toEqual(['app', 'c', 'p']);

  // cycle among non-user boxes is also repaired
  const b2: CodeMap = { boxes: { app: box('app', null, 'app'), x: box('x', 'app', 'area'), y: box('y', 'x', 'module') } };
  const a2: CodeMap = { boxes: { app: box('app', null, 'app'), x: box('x', 'y', 'area'), y: box('y', 'x', 'module') } };
  const r2 = guardUserFields(b2, a2);
  expect(r2.map.boxes['x'].parent).toBe('app');
  expect(r2.restored).toContain('app/x: parent restored');
});

test('I3: malformed refresh fails closed with the previous map and a message', () => {
  const bad = { boxes: null } as unknown as CodeMap;
  const { map, restored } = guardUserFields(BEFORE, bad);
  expect(map).toEqual(BEFORE);
  expect(map.boxes.payments.name).toEqual({ value: 'Billing (mine)', setBy: 'user' });
  expect(restored).toEqual(['guard failed: user edits restored from previous map']);
  const bad2 = { boxes: { payments: { id: 'payments', parent: 'app' } } } as unknown as CodeMap;
  expect(guardUserFields(BEFORE, bad2).restored).toEqual(['guard failed: user edits restored from previous map']);
});

describe('guard with allowUserChanges (apply --by-user)', () => {
  const userBefore = (): CodeMap => ({
    boxes: {
      app: box('app', null, 'app'),
      backend: box('backend', 'app', 'area'),
      api: box('api', 'backend', 'module', {
        name: { value: 'Public API', setBy: 'user' },
        files: [{ pattern: 'backend/routers/users.py', setBy: 'ai' }, { pattern: 'backend/routers/items.py', setBy: 'user' }],
        inferredEdges: [{ to: 'data', label: 'reads', setBy: 'user' }],
      }),
      data: box('data', 'backend', 'module', { files: [{ pattern: 'backend/services/**', setBy: 'ai' }] }),
    },
  });

  test('restores user values the proposal wrote back as ai or dropped', () => {
    const after = structuredClone(userBefore());
    after.boxes.data.description = { value: 'regrouped data', setBy: 'user' };
    after.boxes.api.name = { value: 'Public API', setBy: 'ai' };
    after.boxes.api.files = [{ pattern: 'backend/routers/users.py', setBy: 'ai' }];
    after.boxes.api.inferredEdges = [];
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true });
    expect(map.boxes.api.name).toEqual({ value: 'Public API', setBy: 'user' });
    expect(map.boxes.api.files).toContainEqual({ pattern: 'backend/routers/items.py', setBy: 'user' });
    expect(map.boxes.api.inferredEdges).toEqual([{ to: 'data', label: 'reads', setBy: 'user' }]);
    expect(map.boxes.data.description).toEqual({ value: 'regrouped data', setBy: 'user' });
    expect(restored.sort()).toEqual([
      'app/backend/api: edge to data restored',
      'app/backend/api: file backend/routers/items.py restored',
      'app/backend/api: name restored',
    ]);
  });

  test('keeps changes whose proposed value is itself user-set', () => {
    const after = structuredClone(userBefore());
    after.boxes.api.name = { value: 'Routes', setBy: 'user' };
    after.boxes.api.files = [{ pattern: 'backend/routers/users.py', setBy: 'ai' }];
    after.boxes.data.files.push({ pattern: 'backend/routers/items.py', setBy: 'user' });
    after.boxes.api.inferredEdges = [{ to: 'data', label: 'writes', setBy: 'user' }];
    after.boxes.api.parent = 'app';
    after.boxes.api.kind = 'area';
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true });
    expect(restored).toEqual([]);
    expect(map).toEqual(after);
  });

  test('restores a dropped box that holds user values', () => {
    const after = structuredClone(userBefore());
    delete after.boxes.api;
    after.boxes.data.files.push({ pattern: 'backend/routers/**', setBy: 'user' });
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true });
    expect(map.boxes.api).toEqual(userBefore().boxes.api);
    expect(restored).toEqual(['box api (it holds your edits; to delete it, pass --remove api)']);
  });

  test('lets the person delete a user-set box named in remove.boxes', () => {
    const after = structuredClone(userBefore());
    delete after.boxes.api;
    after.boxes.data.files.push({ pattern: 'backend/routers/**', setBy: 'user' });
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true, remove: { boxes: ['api'], edges: [] } });
    expect(restored).toEqual([]);
    expect(map.boxes.api).toBeUndefined();
  });

  test('a dropped box with no user values stays dropped', () => {
    const after = structuredClone(userBefore());
    delete after.boxes.data;
    after.boxes.api.inferredEdges = [];
    const before = userBefore();
    before.boxes.api.inferredEdges = [];
    const { map, restored } = guardUserFields(before, after, { allowUserChanges: true });
    expect(restored).toEqual([]);
    expect(map.boxes.data).toBeUndefined();
  });

  test('a user edge named in remove.edges is not restored', () => {
    const after = structuredClone(userBefore());
    after.boxes.api.inferredEdges = [];
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true, remove: { boxes: [], edges: [['api', 'data']] } });
    expect(restored).toEqual([]);
    expect(map.boxes.api.inferredEdges).toEqual([]);
    expect(map.boxes.api.name).toEqual({ value: 'Public API', setBy: 'user' });
  });

  test('a restored box loses an edge named in remove.edges', () => {
    const after = structuredClone(userBefore());
    delete after.boxes.api;
    const { map, restored } = guardUserFields(userBefore(), after, { allowUserChanges: true, remove: { boxes: [], edges: [['api', 'data']] } });
    expect(restored).toEqual(['box api (it holds your edits; to delete it, pass --remove api)']);
    expect(map.boxes.api.inferredEdges).toEqual([]);
    expect(map.boxes.api.files).toEqual(userBefore().boxes.api.files);
  });

  test('the plain guard still restores those same changes', () => {
    const after = structuredClone(userBefore());
    after.boxes.api.name = { value: 'Routes', setBy: 'user' };
    const { map, restored } = guardUserFields(userBefore(), after);
    expect(map.boxes.api.name).toEqual({ value: 'Public API', setBy: 'user' });
    expect(restored).toEqual(['app/backend/api: name restored']);
  });
});
