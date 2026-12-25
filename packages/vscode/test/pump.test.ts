import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ZoomoutEvent } from '@zoomout/core';
import { Controller } from '../src/controller.js';
import type { Host } from '../src/controller.js';
import type { PanelState } from '../src/protocol.js';
import { Pump } from '../src/pump.js';
import type { PumpTarget } from '../src/pump.js';
import { cleanDirs, makeMiniApp } from './helpers.js';

const base = { v: 1 as const, session: 's1' };
const ev = {
  start: (turn: number): ZoomoutEvent => ({ ...base, type: 'turn-start', turn, at: 't0', prompt: `prompt ${turn}` }),
  edit: (turn: number, path: string): ZoomoutEvent => ({ ...base, type: 'edit', turn, at: 't1', tool: 'Edit', path }),
  end: (turn: number): ZoomoutEvent => ({ ...base, type: 'turn-end', turn, at: 't2', message: 'done' }),
};

/** Records calls in the order they are enqueued and runs them one at a time, like Controller.run. */
class FakeTarget implements PumpTarget {
  calls: string[] = [];
  ran: string[] = [];
  failEvents = false;
  private queue: Promise<void> = Promise.resolve();
  private run(label: string, fail: boolean): Promise<void> {
    this.calls.push(label);
    const r = this.queue.then(() => { this.ran.push(label); if (fail) throw new Error(`failed ${label}`); });
    this.queue = r.then(() => undefined, () => undefined);
    return r;
  }
  onEvents(events: ZoomoutEvent[]): Promise<void> {
    return this.run(`events:${events.map((e) => e.type).join(',')}`, this.failEvents);
  }
  onFiles(paths: string[], quiet: boolean): Promise<void> {
    return this.run(`files${quiet ? '(quiet)' : ''}:${paths.join(',')}`, false);
  }
}

describe('Pump', () => {
  let target: FakeTarget;
  let log: ZoomoutEvent[];
  let errors: unknown[];
  let quiet: boolean;
  let pump: Pump;
  const emit = (...events: ZoomoutEvent[]): void => { log.push(...events); };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    target = new FakeTarget();
    log = [];
    errors = [];
    quiet = false;
    pump = new Pump({
      target,
      readEvents: () => log.splice(0),
      isQuiet: () => quiet,
      onError: (e) => errors.push(e),
    });
  });
  afterEach(() => { pump.dispose(); vi.useRealTimers(); });

  it('applies the last file batch before a turn-end that arrives 150 ms after the edit', async () => {
    emit(ev.start(1)); pump.eventsChanged();
    emit(ev.edit(1, 'a.py')); pump.eventsChanged();
    pump.fileChanged('a.py');
    await vi.advanceTimersByTimeAsync(150);
    emit(ev.end(1)); pump.eventsChanged();
    expect(target.calls).toEqual(['events:turn-start', 'events:edit']);
    await vi.advanceTimersByTimeAsync(1000);
    expect(target.calls).toEqual(['events:turn-start', 'events:edit', 'files:a.py', 'events:turn-end']);
    expect(target.ran).toEqual(target.calls);
    expect(errors).toEqual([]);
  });

  it('collects late file notices during the turn-end hold', async () => {
    emit(ev.start(1), ev.edit(1, 'a.py'), ev.end(1));
    pump.eventsChanged();
    expect(target.calls).toEqual(['events:turn-start,edit']);
    await vi.advanceTimersByTimeAsync(200);
    pump.fileChanged('a.py');
    await vi.advanceTimersByTimeAsync(99);
    expect(target.calls).toEqual(['events:turn-start,edit']);
    await vi.advanceTimersByTimeAsync(1);
    expect(target.calls).toEqual(['events:turn-start,edit', 'files:a.py', 'events:turn-end']);
  });

  it('holds events that arrive during the hold behind the turn-end', async () => {
    emit(ev.start(1)); pump.eventsChanged();
    pump.fileChanged('a.py');
    emit(ev.end(1)); pump.eventsChanged();
    await vi.advanceTimersByTimeAsync(100);
    emit(ev.start(2)); pump.eventsChanged();
    expect(target.calls).toEqual(['events:turn-start']);
    await vi.advanceTimersByTimeAsync(200);
    expect(target.calls).toEqual(['events:turn-start', 'files:a.py', 'events:turn-end', 'events:turn-start']);
  });

  it('a second turn-end in the held events gets its own hold', async () => {
    emit(ev.start(1), ev.end(1)); pump.eventsChanged();
    await vi.advanceTimersByTimeAsync(100);
    emit(ev.end(1)); pump.eventsChanged();
    await vi.advanceTimersByTimeAsync(200);
    expect(target.calls).toEqual(['events:turn-start', 'events:turn-end']);
    pump.fileChanged('late.py');
    await vi.advanceTimersByTimeAsync(299);
    expect(target.calls).toEqual(['events:turn-start', 'events:turn-end']);
    await vi.advanceTimersByTimeAsync(1);
    expect(target.calls).toEqual(['events:turn-start', 'events:turn-end', 'files:late.py', 'events:turn-end']);
  });

  it('applies a pending batch before a turn-start', async () => {
    pump.fileChanged('hand.py');
    await vi.advanceTimersByTimeAsync(100);
    emit(ev.start(1)); pump.eventsChanged();
    expect(target.calls).toEqual(['files:hand.py', 'events:turn-start']);
    await vi.advanceTimersByTimeAsync(3000);
    expect(target.calls).toEqual(['files:hand.py', 'events:turn-start']);
  });

  it('flushes within 2,000 ms under a continuous stream of writes', async () => {
    for (let t = 0; t < 1900; t += 100) { pump.fileChanged(`w${t}.js`); await vi.advanceTimersByTimeAsync(100); }
    expect(target.calls).toEqual([]);
    pump.fileChanged('last.js');
    await vi.advanceTimersByTimeAsync(99);
    expect(target.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(target.calls).toHaveLength(1);
    expect(target.calls[0]).toMatch(/^files:/);
    expect(target.calls[0].split(',')).toHaveLength(20);
  });

  it('debounces file batches by 300 ms', async () => {
    pump.fileChanged('b.py');
    await vi.advanceTimersByTimeAsync(200);
    pump.fileChanged('a.py');
    await vi.advanceTimersByTimeAsync(299);
    expect(target.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(target.calls).toEqual(['files:a.py,b.py']);
  });

  it('the debounced flush reads new events first, then the files', async () => {
    pump.fileChanged('a.py');
    emit(ev.edit(1, 'a.py')); // the events watcher has not fired yet
    await vi.advanceTimersByTimeAsync(300);
    expect(target.calls).toEqual(['events:edit', 'files:a.py']);
  });

  it('passes the quiet flag at flush time', async () => {
    pump.fileChanged('a.py');
    quiet = true;
    await vi.advanceTimersByTimeAsync(300);
    expect(target.calls).toEqual(['files(quiet):a.py']);
  });

  it('a rejected onEvents still lets onFiles run in order', async () => {
    target.failEvents = true;
    emit(ev.start(1)); pump.eventsChanged();
    pump.fileChanged('a.py');
    emit(ev.end(1)); pump.eventsChanged();
    await vi.advanceTimersByTimeAsync(300);
    pump.fileChanged('b.py');
    emit(ev.edit(2, 'b.py'));
    await vi.advanceTimersByTimeAsync(300);
    expect(target.ran).toEqual(['events:turn-start', 'files:a.py', 'events:turn-end', 'events:edit', 'files:b.py']);
    expect(errors).toHaveLength(3);
  });

  it('does nothing after dispose', async () => {
    pump.fileChanged('a.py');
    emit(ev.start(1), ev.end(1)); pump.eventsChanged();
    expect(target.calls).toEqual(['files:a.py', 'events:turn-start']);
    pump.fileChanged('b.py');
    pump.dispose();
    await vi.advanceTimersByTimeAsync(5000);
    expect(target.calls).toEqual(['files:a.py', 'events:turn-start']);
  });
});

class NullHost implements Host {
  post(_s: PanelState): void {}
  async openFile(): Promise<void> {}
  async showChanges(): Promise<void> {}
  async copyAndFocusAi(): Promise<void> {}
  async pickFile(): Promise<void> {}
  async confirm(): Promise<boolean> { return true; }
  showError(): void {}
  showInfo(): void {}
  openSetup(): void {}
  async copyMapCommand(): Promise<void> {}
}

describe('Pump with the Controller', () => {
  const dirs: string[] = [];
  afterEach(() => { vi.useRealTimers(); cleanDirs(dirs); });

  it('a turn-end 150 ms after the edit keeps the file in the turn (not outside)', async () => {
    const USERS = 'backend/routers/users.py';
    const dir = await makeMiniApp('zoomout-pump-', dirs);
    const c = new Controller(dir, new NullHost());
    await c.start();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const log: ZoomoutEvent[] = [];
    const errors: unknown[] = [];
    const pump = new Pump({ target: c, readEvents: () => log.splice(0), isQuiet: () => false, onError: (e) => errors.push(e) });

    log.push(ev.start(2)); pump.eventsChanged();
    log.push(ev.edit(2, USERS)); pump.eventsChanged();
    appendFileSync(join(dir, USERS), '\n\ndef delete_user():\n    return 1\n');
    pump.fileChanged(USERS);
    await vi.advanceTimersByTimeAsync(150);
    log.push(ev.end(2)); pump.eventsChanged();
    await vi.advanceTimersByTimeAsync(2000);
    await c.onEvents([]); // drain the controller queue
    pump.dispose();

    expect(errors).toEqual([]);
    expect(c.state.turns).toEqual([expect.objectContaining({ turn: 2, files: 1, boxesChanged: 1 })]);
    expect(c.state.deco?.nodes.backend).toMatchObject({ badge: '~', outside: false });
  });
});
