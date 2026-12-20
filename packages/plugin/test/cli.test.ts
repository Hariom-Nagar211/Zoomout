import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/cli.js';
import { findRoot } from '../src/root.js';

const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url));

type B = Record<string, unknown>;
const f = (value: string, setBy = 'ai') => ({ value, setBy });
const box = (id: string, parent: string | null, kind: string, patterns: Array<string | [string, string]> = [], over: B = {}): B => ({
  id, parent, kind, name: f(id), description: f(`the ${id}`),
  files: patterns.map(p => (typeof p === 'string' ? { pattern: p, setBy: 'ai' } : { pattern: p[0], setBy: p[1] })),
  inferredEdges: [], ...over,
});
const validBoxes = (): B[] => [
  box('app', null, 'app'),
  box('frontend', 'app', 'area', ['frontend/**']),
  box('backend', 'app', 'area', ['backend/**']),
  box('api', 'backend', 'module', ['backend/routers/**']),
  box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
];

let dir: string;
const dirs: string[] = [];
beforeEach(() => {
  dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'zoomout-plugin-')));
  dirs.push(dir);
  cpSync(FIXTURE, dir, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' });
});
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

const local = (name: string) => join(dir, '.codemap', '.local', name);
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const writeProposal = (boxes: B[]) => {
  mkdirSync(join(dir, '.codemap', '.local'), { recursive: true });
  writeFileSync(local('proposal.json'), JSON.stringify({ boxes }, null, 2));
};
function hashDir(p: string): string {
  const h = createHash('sha1');
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const n of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(d, n.name);
      if (n.isDirectory()) walk(full);
      else h.update(n.name).update(readFileSync(full));
    }
  };
  walk(p);
  return h.digest('hex');
}
const boxFiles = () => readdirSync(join(dir, '.codemap', 'boxes')).sort();
const applyValid = async () => { writeProposal(validBoxes()); return run(['apply'], dir); };

describe('findRoot', () => {
  test('from a subdirectory returns the git top-level', () => {
    expect(findRoot(join(dir, 'backend', 'routers'))).toBe(resolve(dir));
  });
  test('prefers the nearest ancestor containing a map directory', () => {
    mkdirSync(join(dir, 'backend', '.codemap'));
    expect(findRoot(join(dir, 'backend', 'routers'))).toBe(join(dir, 'backend'));
  });
  test('falls back to the start directory outside any repo or map', () => {
    const plain = realpathSync.native(mkdtempSync(join(tmpdir(), 'zoomout-plain-')));
    dirs.push(plain);
    expect(findRoot(plain)).toBe(plain);
  });
});

describe('init', () => {
  test('creates the layout and is idempotent', async () => {
    const r = await run(['init'], join(dir, 'backend'));
    expect(r.code).toBe(0);
    expect(r.out).toContain(dir);
    expect(readFileSync(join(dir, '.codemap', '.gitignore'), 'utf8')).toBe('.local/\n');
    expect(readJson(join(dir, '.codemap', 'settings.json'))).toEqual({ refreshDescriptionsAfterTurn: false });
    expect(existsSync(join(dir, '.codemap', 'boxes'))).toBe(true);
    const before = hashDir(join(dir, '.codemap'));
    const again = await run(['init'], dir);
    expect(again.code).toBe(0);
    expect(hashDir(join(dir, '.codemap'))).toBe(before);
  });
  test('uses the git top-level even when an ancestor holds a map', async () => {
    const outer = realpathSync.native(mkdtempSync(join(tmpdir(), 'zoomout-outer-')));
    dirs.push(outer);
    mkdirSync(join(outer, '.codemap'));
    const inner = join(outer, 'repo');
    cpSync(FIXTURE, inner, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: inner, stdio: 'ignore' });
    const r = await run(['init'], join(inner, 'backend'));
    expect(r.code).toBe(0);
    expect(existsSync(join(inner, '.codemap', 'boxes'))).toBe(true);
    expect(existsSync(join(outer, '.codemap', 'boxes'))).toBe(false);
  });
  test('does not overwrite existing settings', async () => {
    mkdirSync(join(dir, '.codemap'));
    writeFileSync(join(dir, '.codemap', 'settings.json'), '{"refreshDescriptionsAfterTurn":true}');
    await run(['init'], dir);
    expect(readJson(join(dir, '.codemap', 'settings.json'))).toEqual({ refreshDescriptionsAfterTurn: true });
  });
});

describe('usage', () => {
  test('unknown command and missing proposal fail cleanly', async () => {
    const u = await run(['bogus'], dir);
    expect(u.code).toBe(1);
    expect(u.err).toContain('usage');
    const none = await run(['apply'], dir);
    expect(none.code).toBe(1);
    expect(none.err).toContain('.codemap/.local/proposal.json');
    expect(none.err).not.toContain('    at ');
  });
});

describe('summary', () => {
  test('prints the structure summary and, with a map, the current map', async () => {
    const plain = await run(['summary'], dir);
    expect(plain.code).toBe(0);
    expect(plain.out).not.toContain('## Current map');
    await applyValid();
    const withMap = await run(['summary'], dir);
    expect(withMap.out).toContain('## Current map');
    expect(withMap.out).toMatch(/api \(module, parent backend\) "api" \[name:ai\] — 3 files/);
  });
});

describe('export', () => {
  test('with no map writes an empty proposal', async () => {
    const r = await run(['export'], dir);
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe('.codemap/.local/proposal.json');
    expect(readJson(local('proposal.json'))).toEqual({ boxes: [] });
  });
  test('before init still writes .codemap/.gitignore so .local/ is never committed', async () => {
    expect((await run(['export'], dir)).code).toBe(0);
    expect(readFileSync(join(dir, '.codemap', '.gitignore'), 'utf8')).toBe('.local/\n');
    expect(existsSync(join(dir, '.codemap', 'settings.json'))).toBe(false);
  });
  test('with a map writes boxes sorted by id', async () => {
    await applyValid();
    await run(['export'], dir);
    expect(readJson(local('proposal.json')).boxes.map((b: B) => b.id)).toEqual(['api', 'app', 'backend', 'data', 'frontend']);
  });
});

describe('apply', () => {
  test('a valid proposal is saved with coverage and cleanup', async () => {
    const r = await applyValid();
    expect(r.code).toBe(0);
    expect(boxFiles()).toEqual(['api.json', 'app.json', 'backend.json', 'data.json', 'frontend.json']);
    expect(r.out).toMatch(/^Saved 5 boxes \(2 areas, 2 modules\)\. Coverage: (\d+) of \1 source files \(0 unsorted\)\./);
    expect(existsSync(local('proposal.json'))).toBe(false);
    expect(existsSync(local('snapshot.json'))).toBe(false);
    expect(existsSync(local('fingerprints.json'))).toBe(true);
  });
  test('deletes box files that are not in the result', async () => {
    await applyValid();
    await run(['export'], dir);
    const p = readJson(local('proposal.json'));
    p.boxes = p.boxes.filter((b: B) => b.id !== 'data');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply'], dir);
    expect(r.code).toBe(0);
    expect(boxFiles()).not.toContain('data.json');
    expect(r.out).toContain('removed: data\n');
  });
  test('apply before init writes .codemap/.gitignore', async () => {
    writeProposal(validBoxes());
    expect(existsSync(join(dir, '.codemap', '.gitignore'))).toBe(false);
    expect((await run(['apply'], dir)).code).toBe(0);
    expect(readFileSync(join(dir, '.codemap', '.gitignore'), 'utf8')).toBe('.local/\n');
  });
  test('a user-set name over the length limit warns and does not block apply', async () => {
    await applyValid();
    const apiPath = join(dir, '.codemap', 'boxes', 'api.json');
    const api = readJson(apiPath);
    api.name = f('n'.repeat(47), 'user');
    writeFileSync(apiPath, JSON.stringify(api, null, 2));
    await run(['export'], dir);
    const r = await run(['apply'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('warning [api]: box "api" has a name of 47 characters (max 40)');
    expect(readJson(apiPath).name).toEqual(f('n'.repeat(47), 'user'));
  });

  const bad: Array<[string, () => void]> = [
    ['bad JSON', () => writeFileSync(local('proposal.json'), '{ nope')],
    ['duplicate id', () => writeProposal([...validBoxes(), box('api', 'backend', 'module')])],
    ['8 child areas', () => writeProposal([...validBoxes(), ...Array.from({ length: 8 }, (_, i) => box(`x${i}`, 'app', 'area'))])],
    ['dead glob', () => writeProposal([...validBoxes(), box('dead', 'backend', 'module', ['nope/**'])])],
    ['cycle', () => writeProposal([...validBoxes(), box('x', 'y', 'module'), box('y', 'x', 'module')])],
  ];
  for (const [name, setup] of bad) {
    test(`invalid proposal (${name}) exits 1 and leaves the map untouched`, async () => {
      await applyValid();
      mkdirSync(join(dir, '.codemap', '.local'), { recursive: true });
      setup();
      const before = hashDir(join(dir, '.codemap', 'boxes'));
      const r = await run(['apply'], dir);
      expect(r.code).toBe(1);
      expect(r.err + r.out).toMatch(/error/i);
      expect(hashDir(join(dir, '.codemap', 'boxes'))).toBe(before);
    });
  }

  test('a corrupt existing box file blocks apply and nothing changes', async () => {
    await applyValid();
    writeFileSync(join(dir, '.codemap', 'boxes', 'api.json'), '{ "id": "api", oops');
    writeProposal(validBoxes());
    const before = hashDir(join(dir, '.codemap', 'boxes'));
    const r = await run(['apply'], dir);
    expect(r.code).toBe(1);
    expect(r.err).toContain('api.json');
    expect(r.err).toMatch(/fix or delete/i);
    expect(hashDir(join(dir, '.codemap', 'boxes'))).toBe(before);
    expect(boxFiles()).toContain('api.json');
  });
  test('edits made to a box file after export are still protected', async () => {
    await applyValid();
    await run(['export'], dir);
    const apiPath = join(dir, '.codemap', 'boxes', 'api.json');
    const api = readJson(apiPath);
    api.name = f('Mine', 'user');
    writeFileSync(apiPath, JSON.stringify(api, null, 2));
    const p = readJson(local('proposal.json'));
    p.boxes.find((b: B) => b.id === 'api').name = f('Renamed');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('restored:');
    expect(readJson(apiPath).name).toEqual(f('Mine', 'user'));
  });

  async function userEditedSetup() {
    await applyValid();
    // the person renames "api" and pins a file to it
    const apiPath = join(dir, '.codemap', 'boxes', 'api.json');
    const api = readJson(apiPath);
    api.name = f('API', 'user');
    api.files = [{ pattern: 'backend/routers/users.py', setBy: 'ai' }, { pattern: 'backend/routers/items.py', setBy: 'user' }];
    writeFileSync(apiPath, JSON.stringify(api, null, 2));
    const dataPath = join(dir, '.codemap', 'boxes', 'data.json');
    const data = readJson(dataPath);
    data.files = [...data.files, { pattern: 'backend/routers/__init__.py', setBy: 'ai' }];
    writeFileSync(dataPath, JSON.stringify(data, null, 2));
    await run(['export'], dir);
    const p = readJson(local('proposal.json'));
    const pa = p.boxes.find((b: B) => b.id === 'api');
    pa.name = f('Renamed', 'ai');
    pa.files = pa.files.filter((x: B) => x.pattern !== 'backend/routers/items.py');
    p.boxes.find((b: B) => b.id === 'data').files.push({ pattern: 'backend/routers/items.py', setBy: 'ai' });
    writeFileSync(local('proposal.json'), JSON.stringify(p));
  }

  test('user-set fields are restored on apply', async () => {
    await userEditedSetup();
    const r = await run(['apply'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('restored:');
    const api = readJson(join(dir, '.codemap', 'boxes', 'api.json'));
    expect(api.name).toEqual(f('API', 'user'));
    expect(api.files).toContainEqual({ pattern: 'backend/routers/items.py', setBy: 'user' });
    const data = readJson(join(dir, '.codemap', 'boxes', 'data.json'));
    expect(data.files.map((x: B) => x.pattern)).not.toContain('backend/routers/items.py');
  });
  test('--by-user keeps the edit', async () => {
    await userEditedSetup();
    // the person's request: the changed values are themselves user-set
    const p = readJson(local('proposal.json'));
    p.boxes.find((b: B) => b.id === 'api').name = f('Renamed', 'user');
    p.boxes.find((b: B) => b.id === 'data').files.find((x: B) => x.pattern === 'backend/routers/items.py').setBy = 'user';
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply', '--by-user'], dir);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('restored:');
    const api = readJson(join(dir, '.codemap', 'boxes', 'api.json'));
    expect(api.name.value).toBe('Renamed');
    const data = readJson(join(dir, '.codemap', 'boxes', 'data.json'));
    expect(data.files.map((x: B) => x.pattern)).toContain('backend/routers/items.py');
  });

  async function publicApiSetup() {
    await applyValid();
    const apiPath = join(dir, '.codemap', 'boxes', 'api.json');
    const api = readJson(apiPath);
    api.name = f('Public API', 'user');
    api.files = [{ pattern: 'backend/routers/**', setBy: 'ai' }, { pattern: 'backend/routers/items.py', setBy: 'user' }];
    writeFileSync(apiPath, JSON.stringify(api, null, 2));
    await run(['export'], dir);
    return readJson(local('proposal.json'));
  }
  test('--by-user still restores user values the proposal writes back as ai or drops', async () => {
    const p = await publicApiSetup();
    p.boxes.find((b: B) => b.id === 'data').name = f('Storage', 'user');
    const pa = p.boxes.find((b: B) => b.id === 'api');
    pa.name = f('Public API', 'ai');
    pa.files = pa.files.filter((x: B) => x.pattern !== 'backend/routers/items.py');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply', '--by-user'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('restored: app/backend/api: name restored\n');
    expect(r.out).toContain('restored: app/backend/api: file backend/routers/items.py restored\n');
    const api = readJson(join(dir, '.codemap', 'boxes', 'api.json'));
    expect(api.name).toEqual(f('Public API', 'user'));
    expect(api.files).toContainEqual({ pattern: 'backend/routers/items.py', setBy: 'user' });
    expect(readJson(join(dir, '.codemap', 'boxes', 'data.json')).name).toEqual(f('Storage', 'user'));
  });
  test('--by-user keeps a user-set field changed to another user-set value', async () => {
    const p = await publicApiSetup();
    p.boxes.find((b: B) => b.id === 'api').name = f('Routes', 'user');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply', '--by-user'], dir);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('restored:');
    expect(readJson(join(dir, '.codemap', 'boxes', 'api.json')).name).toEqual(f('Routes', 'user'));
  });

  test('a user-set empty name warns and does not block apply', async () => {
    await applyValid();
    const dataPath = join(dir, '.codemap', 'boxes', 'data.json');
    const data = readJson(dataPath);
    data.name = f('', 'user');
    writeFileSync(dataPath, JSON.stringify(data, null, 2));
    expect((await run(['export'], dir)).code).toBe(0);
    const r = await run(['apply'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('warning [data]: box "data" has an empty name\n');
    expect(readJson(dataPath).name).toEqual(f('', 'user'));
  });
});

describe('apply --by-user with removed boxes', () => {
  const apiPath = () => join(dir, '.codemap', 'boxes', 'api.json');
  const boxesHash = () => hashDir(join(dir, '.codemap', 'boxes'));
  /** api holds a user name, a user file and a user edge; the proposal renames frontend and drops api. */
  async function droppedApiSetup(): Promise<B> {
    await applyValid();
    const api = readJson(apiPath());
    api.name = f('Public API', 'user');
    api.files = [...api.files, { pattern: 'backend/main.py', setBy: 'user' }];
    api.inferredEdges = [{ to: 'data', label: 'reads', setBy: 'user' }];
    writeFileSync(apiPath(), JSON.stringify(api, null, 2));
    await run(['export'], dir);
    const p = readJson(local('proposal.json'));
    p.boxes.find((b: B) => b.id === 'frontend').name = f('Web', 'user');
    p.boxes = p.boxes.filter((b: B) => b.id !== 'api');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    return api;
  }

  test('(a) a dropped box holding user edits is restored exactly', async () => {
    const api = await droppedApiSetup();
    const r = await run(['apply', '--by-user'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('restored: box api (it holds your edits; to delete it, pass --remove api)\n');
    expect(r.out).not.toContain('removed:');
    expect(readJson(apiPath())).toEqual(api);
    expect(readJson(join(dir, '.codemap', 'boxes', 'frontend.json')).name).toEqual(f('Web', 'user'));
  });

  test('(b) --remove deletes it and says where its user-set files now go', async () => {
    await droppedApiSetup();
    const r = await run(['apply', '--by-user', '--remove', 'api'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('removed: api (its user-set files now go to: backend/main.py -> backend)\n');
    expect(r.out).not.toContain('restored:');
    expect(existsSync(apiPath())).toBe(false);
    for (const n of boxFiles()) expect(readJson(join(dir, '.codemap', 'boxes', n)).inferredEdges).toEqual([]);
    const owners = JSON.parse((await run(['owners', '--json', 'backend/main.py'], dir)).out);
    expect(owners).toEqual({ 'backend/main.py': 'backend' });
  });

  test('(c) --remove <from>-><to> drops only that edge', async () => {
    const api = await droppedApiSetup();
    const p = readJson(local('proposal.json'));
    p.boxes.push({ ...api, inferredEdges: [] });
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply', '--by-user', '--remove', 'api->data'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('removed: edge api -> data\n');
    expect(r.out).not.toContain('restored:');
    expect(readJson(apiPath())).toEqual({ ...api, inferredEdges: [] });
  });

  test('--remove <from>:<to> drops only that edge', async () => {
    const api = await droppedApiSetup();
    const p = readJson(local('proposal.json'));
    p.boxes.push({ ...api, inferredEdges: [] });
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    const r = await run(['apply', '--by-user', '--remove', 'api:data'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('removed: edge api -> data\n');
    expect(r.out).not.toContain('restored:');
    expect(readJson(apiPath())).toEqual({ ...api, inferredEdges: [] });
  });

  test('(d) --remove with an id that is not in the map exits 1 and writes nothing', async () => {
    await droppedApiSetup();
    const before = boxesHash();
    const r = await run(['apply', '--by-user', '--remove', 'api,nope'], dir);
    expect(r.code).toBe(1);
    expect(r.err).toContain('nope');
    expect(boxesHash()).toBe(before);
    expect(existsSync(local('proposal.json'))).toBe(true);
    const edge = await run(['apply', '--by-user', '--remove', 'api:frontend'], dir);
    expect(edge.code).toBe(1);
    expect(edge.err).toContain('api:frontend');
    expect(boxesHash()).toBe(before);
  });

  test('(e) --remove without --by-user exits 1 with a usage error', async () => {
    await droppedApiSetup();
    const before = boxesHash();
    const r = await run(['apply', '--remove', 'api'], dir);
    expect(r.code).toBe(1);
    expect(r.err).toContain('usage');
    expect(boxesHash()).toBe(before);
  });

  test('(f) an unknown flag exits 1 with a usage error and writes nothing', async () => {
    await droppedApiSetup();
    const before = boxesHash();
    const r = await run(['apply', '--byuser'], dir);
    expect(r.code).toBe(1);
    expect(r.err).toContain('usage');
    expect(r.err).toContain('--byuser');
    expect(boxesHash()).toBe(before);
    expect(existsSync(local('proposal.json'))).toBe(true);
    for (const args of [['status', '--jsn'], ['export', '--json'], ['init', '--force'], ['apply', '--by-user', '--remove']]) {
      const u = await run(args, dir);
      expect(u.code, args.join(' ')).toBe(1);
      expect(u.err).toContain('usage');
    }
    expect(boxesHash()).toBe(before);
  });

  test('--remove for a box or edge the proposal still holds exits 1 and writes nothing', async () => {
    await applyValid();
    await run(['export'], dir);
    const before = boxesHash();
    const r = await run(['apply', '--by-user', '--remove', 'api'], dir);
    expect(r.code).toBe(1);
    expect(r.err).toContain('api');
    expect(boxesHash()).toBe(before);
  });
});

describe('status', () => {
  test('reports outdated boxes after the files under them change', async () => {
    await applyValid();
    for (const n of ['items.py', 'users.py']) {
      const p = join(dir, 'backend', 'routers', n);
      writeFileSync(p, readFileSync(p, 'utf8') + '\n# changed\n');
    }
    const r = await run(['status', '--json'], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.out);
    expect(Object.keys(s).sort()).toEqual(['coverage', 'needsRegrouping', 'outdated', 'problems', 'unsorted']);
    expect(s.outdated).toContain('api');
    expect(s.coverage.unsorted).toBe(0);
  });
  test('outdated markers survive applies that do not rewrite the description', async () => {
    await applyValid();
    for (const n of ['backend/services/items.py', 'backend/core/db.py']) {
      const p = join(dir, ...n.split('/'));
      writeFileSync(p, readFileSync(p, 'utf8') + '\n# changed\n');
    }
    const outdated = async () => JSON.parse((await run(['status', '--json'], dir)).out).outdated as string[];
    expect(await outdated()).toContain('data');
    await run(['export'], dir);
    let p = readJson(local('proposal.json'));
    p.boxes.find((b: B) => b.id === 'frontend').name = f('Web', 'user');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    expect((await run(['apply', '--by-user'], dir)).code).toBe(0);
    expect(await outdated()).toContain('data');
    await run(['export'], dir);
    p = readJson(local('proposal.json'));
    p.boxes.find((b: B) => b.id === 'data').description = f('Keeps items in the database.');
    writeFileSync(local('proposal.json'), JSON.stringify(p));
    expect((await run(['apply'], dir)).code).toBe(0);
    expect(await outdated()).not.toContain('data');
  });
  test('text output and no fingerprints means nothing outdated', async () => {
    await applyValid();
    rmSync(local('fingerprints.json'));
    const r = await run(['status'], dir);
    expect(r.code).toBe(0);
    expect(r.out).toContain('Coverage:');
    expect(JSON.parse((await run(['status', '--json'], dir)).out).outdated).toEqual([]);
  });
  test('lists unsorted files per area', async () => {
    writeProposal([box('app', null, 'app'), box('backend', 'app', 'area', ['backend/routers/**'])]);
    expect((await run(['apply'], dir)).code).toBe(0);
    const s = JSON.parse((await run(['status', '--json'], dir)).out);
    expect(s.unsorted.backend.count).toBe(5);
    expect(s.unsorted.backend.first).toContain('backend/main.py');
    expect(s.coverage.unsorted).toBeGreaterThan(0);
  });
});

describe('owners', () => {
  test('maps paths to box ids or null', async () => {
    await applyValid();
    const r = await run(['owners', '--json', 'backend/routers/items.py', 'nope.ts'], dir);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({ 'backend/routers/items.py': 'api', 'nope.ts': null });
  });
  test('works from a subdirectory and without a map', async () => {
    const r = await run(['owners', '--json', 'backend/routers/items.py'], join(dir, 'backend'));
    expect(JSON.parse(r.out)).toEqual({ 'backend/routers/items.py': null });
  });
});
