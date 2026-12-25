import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listOtherFiles, listSourceFiles, pickOtherFiles, isTestFile, detectLang, toPosix } from '../src/scan.js';
import { parseFile } from '../src/parse/index.js';

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mini-app');

test('lists supported files, honours .gitignore, POSIX paths', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zo-walk-')); // outside this repo, so its .gitignore is all there is
  let files: string[];
  try {
    cpSync(FIXTURE, tmp, { recursive: true });
    mkdirSync(join(tmp, '.next'));
    writeFileSync(join(tmp, '.next', 'build.js'), 'x');
    files = await listSourceFiles(tmp);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  expect(files).toContain('frontend/components/ItemCard.tsx');
  expect(files).toContain('backend/routers/items.py');
  expect(files.some(f => f.startsWith('.next/'))).toBe(false);
  expect(files.every(f => !f.includes('\\'))).toBe(true);
  expect(files).toHaveLength(14);
  expect(files).toEqual([...files].sort());
});

test('git path gives the same list as the walk path', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zo-git-'));
  try {
    cpSync(FIXTURE, tmp, { recursive: true });
    mkdirSync(join(tmp, '.next'));
    writeFileSync(join(tmp, '.next', 'build.js'), 'x');
    const walked = await listSourceFiles(tmp);
    execFileSync('git', ['init', '-q'], { cwd: tmp });
    execFileSync('git', ['add', '-A'], { cwd: tmp });
    expect(await listSourceFiles(tmp)).toEqual(walked);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('skips files over MAX_FILE_BYTES and node_modules/.codemap', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zo-big-'));
  try {
    writeFileSync(join(tmp, 'big.js'), 'a'.repeat(1_000_001));
    writeFileSync(join(tmp, 'ok.js'), 'a');
    for (const d of ['node_modules/x', '.codemap']) { mkdirSync(join(tmp, d), { recursive: true }); writeFileSync(join(tmp, d, 'z.js'), 'a'); }
    expect(await listSourceFiles(tmp)).toEqual(['ok.js']);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

for (const git of [false, true]) {
  test(`listOtherFiles gives what listSourceFiles leaves out (${git ? 'git' : 'no git'})`, async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'zo-other-'));
    try {
      if (git) execFileSync('git', ['init', '-q'], { cwd: tmp });
      const files: Record<string, string> = {
        'a.ts': 'x', 'style.css': 'x', 'package.json': '{}', '.gitignore': '*.log\n', 'out.log': 'x',
        'big.ts': 'a'.repeat(1_000_001), 'node_modules/x/readme.md': 'x', '.codemap/settings.json': '{}',
      };
      for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(tmp, p)), { recursive: true }); writeFileSync(join(tmp, p), t); }
      expect(await listOtherFiles(tmp)).toEqual(['.gitignore', 'big.ts', 'package.json', 'style.css']);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
}

for (const git of [false, true]) {
  test(`pickOtherFiles answers for given paths what listOtherFiles would (${git ? 'git' : 'no git'})`, async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'zo-pick-'));
    try {
      if (git) execFileSync('git', ['init', '-q'], { cwd: tmp });
      const files = ['.gitignore', 'a.ts', 'style.css', 'app/[id]/page.css', 'out.log', 'dist/main.3f.css', 'dist/deep/x.map', 'db/a.sql', 'db/b.log', 'node_modules/x/r.md'];
      for (const p of files) { mkdirSync(dirname(join(tmp, p)), { recursive: true }); writeFileSync(join(tmp, p), 'x'); }
      writeFileSync(join(tmp, '.gitignore'), '*.log\ndist/\n');
      const got = await pickOtherFiles(tmp, ['a.ts', 'style.css', 'app/[id]/page.css', 'out.log', 'dist/main.3f.css', 'dist/deep/x.map', 'db', 'gone.css', 'node_modules/x/r.md']);
      expect(got.files).toEqual(['app/[id]/page.css', 'db/a.sql', 'style.css']);
      expect(got.ignoredFolders).toContain('dist');
      expect(got.ignoredFolders).not.toContain('db');
      expect((await pickOtherFiles(tmp, ['dist'])).files).toEqual([]);
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
}

test('pickOtherFiles keeps a tracked file that matches an ignore rule', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zo-tracked-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: tmp });
    writeFileSync(join(tmp, 'keep.log'), 'x');
    execFileSync('git', ['add', 'keep.log'], { cwd: tmp });
    writeFileSync(join(tmp, '.gitignore'), '*.log\n');
    expect((await pickOtherFiles(tmp, ['keep.log'])).files).toEqual(['keep.log']);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('isTestFile', () => {
  for (const p of ['frontend/__tests__/a.ts','backend/tests/test_x.py','x/foo.spec.tsx','e2e/login.ts','backend/conftest.py']) expect(isTestFile(p)).toBe(true);
  for (const p of ['frontend/lib/api.ts','backend/services/testing_utils.py']) expect(isTestFile(p)).toBe(false);
});

test('detectLang and toPosix', () => {
  expect(['a.ts','a.tsx','a.js','a.jsx','a.mjs','a.cjs','a.py','a.txt'].map(detectLang)).toEqual(['ts','tsx','js','js','js','js','py',null]);
  expect(toPosix('a\\b\\c.ts')).toBe('a/b/c.ts');
});

test('parseFile fills path, lang, isTest', async () => {
  const f = await parseFile(FIXTURE, 'frontend/__tests__/api.test.ts');
  expect([f!.path, f!.lang, f!.isTest]).toEqual(['frontend/__tests__/api.test.ts','ts',true]);
  expect(await parseFile(FIXTURE, 'backend/requirements.txt')).toBeNull();
  const py = await parseFile(FIXTURE, 'backend/main.py');
  expect(py!.includes).toHaveLength(2);
  expect(py!.httpCalls).toEqual([]);
  const ts = await parseFile(FIXTURE, 'frontend/lib/api.ts');
  expect(ts!.httpCalls.length).toBe(2);
  expect(ts!.routes).toEqual([]);
});

describe('ignored files when the opened folder is not the top of a repo', () => {
  const withTree = async (files: Record<string, string>, run: (dir: string) => Promise<void>): Promise<void> => {
    const dir = mkdtempSync(join(tmpdir(), 'zo-nested-'));
    try {
      for (const [f, text] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); }
      await run(dir);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };

  test('a subfolder of a repo follows the rules of the whole repo', () => withTree({
    '.gitignore': 'dist/\n', 'packages/web/a.ts': 'x', 'packages/web/a.css': 'x',
    'packages/web/dist/out.js': 'x', 'packages/web/dist/out.css': 'x', 'packages/api/b.ts': 'x',
  }, async (dir) => {
    execFileSync('git', ['init', '-q', dir]);
    const web = join(dir, 'packages', 'web');
    expect(await listSourceFiles(web)).toEqual(['a.ts']);
    expect(await listOtherFiles(web)).toEqual(['a.css']);
    expect(await pickOtherFiles(web, ['a.css', 'dist/out.css', 'dist'])).toEqual({ files: ['a.css'], ignoredFolders: ['dist'] });
  }));

  test('a project inside a repo that ignores it is still read', () => withTree({
    '.gitignore': '*\n', 'code/shop/a.ts': 'x', 'code/shop/.gitignore': 'dist/\n', 'code/shop/dist/b.ts': 'x',
  }, async (dir) => {
    execFileSync('git', ['init', '-q', dir]);
    expect(await listSourceFiles(join(dir, 'code', 'shop'))).toEqual(['a.ts']);
  }));

  test('without git, each folder follows its own .gitignore', () => withTree({
    '.gitignore': '*.log\n', 'frontend/.gitignore': '/.next/\n!keep.log\n', 'frontend/page.ts': 'x', 'frontend/keep.log': 'x',
    'frontend/.next/chunk.js': 'x', 'frontend/.next/a.css': 'x', 'frontend/sub/.next/real.ts': 'x', 'backend/.next/real.ts': 'x', 'backend/x.log': 'x',
  }, async (dir) => {
    expect(await listSourceFiles(dir)).toEqual(['backend/.next/real.ts', 'frontend/page.ts', 'frontend/sub/.next/real.ts']);
    expect(await listOtherFiles(dir)).toEqual(['.gitignore', 'frontend/.gitignore', 'frontend/keep.log']);
    expect(await pickOtherFiles(dir, ['frontend/.next/a.css', 'frontend/keep.log', 'backend/x.log']))
      .toEqual({ files: ['frontend/keep.log'], ignoredFolders: ['frontend/.next'] });
  }));
});
