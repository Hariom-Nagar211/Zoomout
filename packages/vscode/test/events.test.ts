import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EventsReader } from '../src/events.js';

let dir: string;
let file: string;
const ev = (turn: number, type = 'bash') => JSON.stringify({ v: 1, type, session: 's', turn, at: 't' });
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'zoomout-events-')); file = join(dir, 'events.jsonl'); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('EventsReader', () => {
  it('returns lines appended after construction exactly once', () => {
    writeFileSync(file, ev(1) + '\n');
    const r = new EventsReader(file);
    expect(r.readNew()).toEqual([]);
    appendFileSync(file, ev(2) + '\n' + ev(3) + '\n');
    expect(r.readNew().map((e) => e.turn)).toEqual([2, 3]);
    expect(r.readNew()).toEqual([]);
  });

  it('returns a partial last line only after its newline arrives', () => {
    writeFileSync(file, '');
    const r = new EventsReader(file);
    const line = ev(7);
    appendFileSync(file, line.slice(0, 10));
    expect(r.readNew()).toEqual([]);
    appendFileSync(file, line.slice(10));
    expect(r.readNew()).toEqual([]);
    appendFileSync(file, '\n');
    expect(r.readNew().map((e) => e.turn)).toEqual([7]);
  });

  it('restarts when the file is truncated', () => {
    writeFileSync(file, ev(1) + '\n' + ev(2) + '\n');
    const r = new EventsReader(file);
    writeFileSync(file, ev(9) + '\n');
    expect(r.readNew().map((e) => e.turn)).toEqual([9]);
  });

  it('returns [] for a missing file and picks it up when created', () => {
    const r = new EventsReader(join(dir, 'nope.jsonl'));
    expect(r.readNew()).toEqual([]);
    writeFileSync(join(dir, 'nope.jsonl'), ev(4) + '\n');
    expect(r.readNew().map((e) => e.turn)).toEqual([4]);
  });

  it('keeps a multi-byte character intact when appends split it', () => {
    writeFileSync(file, '');
    const r = new EventsReader(file);
    const bytes = Buffer.from(JSON.stringify({ v: 1, type: 'turn-end', session: 's', turn: 1, at: 't', message: 'caf\u00e9 ok' }) + '\n', 'utf8');
    const cut = bytes.indexOf(0xc3) + 1;
    appendFileSync(file, bytes.subarray(0, cut));
    expect(r.readNew()).toEqual([]);
    appendFileSync(file, bytes.subarray(cut));
    const out = r.readNew();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ message: 'caf\u00e9 ok' });
  });
});
