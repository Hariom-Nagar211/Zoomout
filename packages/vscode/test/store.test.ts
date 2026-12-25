import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BaselineStore, loadHighlights, saveHighlights } from '../src/store.js';
import type { Highlights, TurnFileChange } from '../src/turns.js';
import { cleanDirs } from './helpers.js';

const sha = (s: string): string => createHash('sha1').update(s, 'utf8').digest('hex');
const LOCAL = ['.codemap', '.local'];

let root: string;
const dirs: string[] = [];

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-store-')));
  dirs.push(root);
  mkdirSync(join(root, '.codemap'));
});

afterEach(() => cleanDirs(dirs));

describe('BaselineStore', () => {
  it('writes nothing until the first put', () => {
    new BaselineStore(root);
    expect(existsSync(join(root, ...LOCAL))).toBe(false);
  });

  it('round-trips content through put and get, keyed by the sha1 of the utf8 bytes', () => {
    const store = new BaselineStore(root);
    const content = 'héllo\nworld\n';
    const key = store.put(content);
    expect(key).toBe(sha(content));
    expect(readFileSync(join(root, ...LOCAL, 'baseline', `${key}.txt`), 'utf8')).toBe(content);
    expect(store.get(key)).toBe(content);
  });

  it('writes the same content only once', () => {
    const store = new BaselineStore(root);
    const key = store.put('same');
    writeFileSync(join(root, ...LOCAL, 'baseline', `${key}.txt`), 'sentinel');
    expect(store.put('same')).toBe(key);
    expect(readFileSync(join(root, ...LOCAL, 'baseline', `${key}.txt`), 'utf8')).toBe('sentinel');
  });

  it('returns null for an unknown or malformed sha', () => {
    const store = new BaselineStore(root);
    expect(store.get(sha('never stored'))).toBeNull();
    expect(store.get('../../turns')).toBeNull();
  });

  it('clear empties the baseline folder', () => {
    const store = new BaselineStore(root);
    store.put('a');
    store.put('b');
    store.clear();
    const folder = join(root, ...LOCAL, 'baseline');
    expect(existsSync(folder) ? readdirSync(folder) : []).toEqual([]);
    expect(store.get(sha('a'))).toBeNull();
  });
});

describe('highlights', () => {
  const file: TurnFileChange = {
    path: 'backend/a.py', status: 'changed', symbolsAdded: [], symbolsRemoved: [], symbolsChanged: [],
    owner: { chain: ['backend', 'app'], loose: false }, baseline: null, parseError: false, kind: 'code',
  };
  const sample: Highlights = {
    v: 1,
    turns: [{
      turn: 3, session: 's1', prompt: 'add a route', message: 'done', startedAt: '2026-12-11T10:00:00Z',
      endedAt: '2026-12-11T10:01:00Z', files: [file], edgesAdded: [], edgesRemoved: [],
    }],
    outside: { 'frontend/app.ts': { chain: ['frontend', 'app'], loose: true } },
  };

  it('round-trips through saveHighlights and loadHighlights', () => {
    saveHighlights(root, sample);
    expect(loadHighlights(root)).toEqual(sample);
    expect(readFileSync(join(root, ...LOCAL, 'turns.json'), 'utf8')).toContain('"v": 1');
  });

  it('drops saved turns that changed nothing', () => {
    saveHighlights(root, { ...sample, turns: [{ ...sample.turns[0], turn: 2, files: [] }, sample.turns[0]] });
    expect(loadHighlights(root)).toEqual(sample);
  });

  it('reads files saved without a kind as code', () => {
    const { kind: _, ...old } = file;
    saveHighlights(root, { ...sample, turns: [{ ...sample.turns[0], files: [old as TurnFileChange] }] });
    expect(loadHighlights(root)).toEqual(sample);
  });

  it('returns empty highlights when the file is missing', () => {
    expect(loadHighlights(root)).toEqual({ v: 1, turns: [], outside: {} });
  });

  it('returns empty highlights when turns.json is corrupt', () => {
    mkdirSync(join(root, ...LOCAL), { recursive: true });
    writeFileSync(join(root, ...LOCAL, 'turns.json'), '{ not json');
    expect(loadHighlights(root)).toEqual({ v: 1, turns: [], outside: {} });
  });

  it('returns empty highlights when the version is not 1, or turns or outside is missing', () => {
    mkdirSync(join(root, ...LOCAL), { recursive: true });
    const file = join(root, ...LOCAL, 'turns.json');
    const empty = { v: 1, turns: [], outside: {} };
    writeFileSync(file, JSON.stringify({ ...sample, v: 2 }));
    expect(loadHighlights(root)).toEqual(empty);
    writeFileSync(file, JSON.stringify({ v: 1, outside: {} }));
    expect(loadHighlights(root)).toEqual(empty);
    writeFileSync(file, JSON.stringify({ v: 1, turns: [] }));
    expect(loadHighlights(root)).toEqual(empty);
  });

  it('leaves no temp file behind after a save', () => {
    saveHighlights(root, sample);
    expect(readdirSync(join(root, ...LOCAL))).toEqual(['turns.json']);
  });
});
