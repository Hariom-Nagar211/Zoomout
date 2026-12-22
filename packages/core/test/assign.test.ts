import { expect, test, vi } from 'vitest';
import picomatch from 'picomatch';
import { assignFiles, placeFile } from '../src/map/assign.js';
import type { Box, CodeMap, ParsedFile, SetBy, StructureIndex } from '../src/types.js';

vi.mock('picomatch', async (original) => {
  const real = (await original<{ default: typeof picomatch }>()).default;
  return { default: vi.fn(real) };
});

function box(id: string, parent: string | null, kind: Box['kind'], patterns: Array<[string, SetBy]> = []): Box {
  return {
    id, parent, kind,
    name: { value: id, setBy: 'ai' }, description: { value: '', setBy: 'ai' },
    files: patterns.map(([pattern, setBy]) => ({ pattern, setBy })), inferredEdges: [],
  };
}
const mapOf = (...boxes: Box[]): CodeMap => ({ boxes: Object.fromEntries(boxes.map((b) => [b.id, b])) });
const pf = (path: string): ParsedFile => ({ path, lang: 'py', isTest: false, parseError: false, symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: 'h' });
const idx = (paths: string[]): StructureIndex => ({ root: '/x', files: Object.fromEntries(paths.map((p) => [p, pf(p)])), edges: [] });

test('C1: AI exact path cannot steal a file from a user glob', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('notifications', 'app', 'area', [['backend/email/**', 'user']]),
    box('misc', 'app', 'area', [['backend/email/send.py', 'ai']]));
  expect(assignFiles(m, idx(['backend/email/send.py'])).byFile['backend/email/send.py']).toBe('notifications');
});

test('C1: a deeper AI glob outside the user box also loses', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('notifications', 'app', 'area', [['backend/email/**', 'user']]),
    box('misc', 'app', 'area'),
    box('deep', 'misc', 'module', [['backend/email/*.py', 'ai']]));
  expect(assignFiles(m, idx(['backend/email/send.py'])).byFile['backend/email/send.py']).toBe('notifications');
});

test('C1: an AI child of the user box with a deeper match wins', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('notifications', 'app', 'area', [['backend/email/**', 'user']]),
    box('senders', 'notifications', 'module', [['backend/email/send.py', 'ai']]));
  expect(assignFiles(m, idx(['backend/email/send.py'])).byFile['backend/email/send.py']).toBe('senders');
});

test('C3: file sharing no directory with any area goes to unsorted.app', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('backend', 'app', 'area', [['backend/**', 'ai']]),
    box('frontend', 'app', 'area', [['frontend/**', 'ai']]));
  const r = assignFiles(m, idx(['backend/a.py', 'frontend/b.ts', 'middleware.ts']));
  expect(r.unsorted).toEqual({ app: ['middleware.ts'] });
});

test('placeFile: patterns first, then the area sharing folders, then the app', () => {
  const m = mapOf(box('app', null, 'app'), box('web', 'app', 'area', [['web/src/**', 'ai']]));
  const a = assignFiles(m, idx(['web/src/main.ts']));
  expect(placeFile(m, a, 'web/src/a.css')).toEqual({ box: 'web', loose: false });
  expect(placeFile(m, a, 'web/package.json')).toEqual({ box: 'web', loose: true });
  expect(placeFile(m, a, 'package.json')).toEqual({ box: 'app', loose: true });
  expect(placeFile(mapOf(), { byFile: {}, unsorted: {} }, 'package.json')).toBeNull();
});

test('placeFile: areas that share a path equally do not claim it', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('api', 'app', 'area', [['backend/app/api/**', 'ai']]),
    box('database', 'app', 'area', [['backend/app/db/**', 'ai']]));
  const a = assignFiles(m, idx(['backend/app/api/x.py', 'backend/app/db/y.py']));
  expect(placeFile(m, a, 'backend/requirements.txt')).toEqual({ box: 'app', loose: true });
  expect(placeFile(m, a, 'backend/app/db/seed/data.sql')).toEqual({ box: 'database', loose: false });
});

test('placeFile prepares a map once, however many files it places', () => {
  const m = mapOf(box('app', null, 'app'), box('a', 'app', 'area', [['a/**', 'ai']]), box('b', 'app', 'area', [['b/**', 'ai']]));
  const a = assignFiles(m, idx(['a/x.py', 'b/y.py']));
  vi.mocked(picomatch).mockClear();
  for (let i = 0; i < 100; i++) placeFile(m, a, `a/${i}.css`);
  expect(vi.mocked(picomatch).mock.calls.length).toBeLessThanOrEqual(2);
});

test('placeFile agrees with assignFiles, assigned and unsorted alike', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('backend', 'app', 'area', [['backend/**', 'ai']]),
    box('api', 'backend', 'module', [['backend/routers/**', 'user']]),
    box('exact', 'backend', 'module', [['backend/routers/a.py', 'ai']]),
    box('web', 'app', 'area', [['web/src/**', 'ai']]));
  const i = idx(['backend/main.py', 'backend/routers/a.py', 'backend/routers/b.py', 'web/src/x.ts', 'web/vite.ts', 'root.ts']);
  const a = assignFiles(m, i);
  expect(a.unsorted).toEqual({ web: ['web/vite.ts'], app: ['root.ts'] });
  for (const [p, b] of Object.entries(a.byFile)) expect(placeFile(m, a, p), p).toEqual({ box: b, loose: false });
  for (const [b, ps] of Object.entries(a.unsorted)) for (const p of ps) expect(placeFile(m, a, p), p).toEqual({ box: b, loose: true });
});

test('C1b: a box\'s AI exact path does not lend exactness to its user glob', () => {
  const m = mapOf(
    box('app', null, 'app'),
    box('a', 'app', 'area', [['src/x/**', 'user']]),
    box('b', 'app', 'area', [['src/**', 'user'], ['src/x/y.ts', 'ai']]));
  expect(assignFiles(m, idx(['src/x/y.ts'])).byFile['src/x/y.ts']).toBe('a');
});
