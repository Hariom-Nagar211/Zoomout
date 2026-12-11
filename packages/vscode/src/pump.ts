import type { ZoomoutEvent } from '@zoomout/core';

/** File batches wait this long after the last change. */
export const DEBOUNCE_MS = 300;
/** A pending batch is flushed at the latest this long after its first path, even under a stream of writes. */
export const MAX_WAIT_MS = 2000;
/** A turn-end waits this long for late watcher notices of the turn's last edits. */
export const HOLD_MS = 300;

/** The two calls the pump makes; each one enqueues on the Controller's serial queue as soon as it is called. */
export interface PumpTarget {
  onEvents(events: ZoomoutEvent[]): Promise<void>;
  onFiles(paths: string[], quiet: boolean): Promise<void>;
}

export interface PumpTimers {
  now(): number;
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimers: PumpTimers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface PumpOptions {
  target: PumpTarget;
  /** Returns the events appended since the last call. */
  readEvents: () => ZoomoutEvent[];
  /** Whether a file batch flushed at `now` falls in the git quiet window. */
  isQuiet: (now: number) => boolean;
  onError: (e: unknown) => void;
  timers?: PumpTimers;
}

/**
 * Orders hook events and debounced file batches into the Controller's queue:
 * - a pending batch goes before a turn-start (edits made before the prompt are not the turn's);
 * - a turn-end, and everything after it, waits HOLD_MS, then the pending batch goes first;
 * - otherwise events go as they arrive, and a debounced flush reads new events before its files.
 * Every call is enqueued synchronously, so nothing else interleaves and a rejected call never
 * stops the ones after it.
 */
export class Pump {
  private readonly t: PumpTimers;
  private pending = new Set<string>();
  private firstPendingAt = 0;
  private flushTimer: unknown = null;
  private held: ZoomoutEvent[] | null = null;
  private holdTimer: unknown = null;
  private disposed = false;

  constructor(private readonly o: PumpOptions) {
    this.t = o.timers ?? realTimers;
  }

  /** A watched source file changed (repo-relative POSIX path). */
  fileChanged(path: string): void {
    if (this.disposed) return;
    if (this.pending.size === 0) this.firstPendingAt = this.t.now();
    this.pending.add(path);
    if (this.held !== null) return; // the hold's release flushes the batch
    this.clearFlushTimer();
    const delay = Math.max(0, Math.min(DEBOUNCE_MS, this.firstPendingAt + MAX_WAIT_MS - this.t.now()));
    this.flushTimer = this.t.set(() => { this.flushTimer = null; this.flush(); }, delay);
  }

  /** The events file changed. */
  eventsChanged(): void {
    if (this.disposed) return;
    this.route(this.read());
  }

  dispose(): void {
    this.disposed = true;
    this.clearFlushTimer();
    if (this.holdTimer !== null) { this.t.clear(this.holdTimer); this.holdTimer = null; }
    this.held = null;
    this.pending.clear();
  }

  private read(): ZoomoutEvent[] {
    try { return this.o.readEvents(); } catch (e) { this.o.onError(e); return []; }
  }

  private flush(): void {
    if (this.disposed || this.held !== null) return;
    const events = this.read();
    if (events.some((e) => e.type === 'turn-start' || e.type === 'turn-end')) { this.route(events); return; }
    this.sendEvents(events);
    this.sendFiles();
  }

  private route(events: ZoomoutEvent[]): void {
    if (events.length === 0) return;
    if (this.held !== null) { this.held.push(...events); return; }
    const end = events.findIndex((e) => e.type === 'turn-end');
    const before = end < 0 ? events : events.slice(0, end);
    if (before.some((e) => e.type === 'turn-start')) this.sendFiles();
    this.sendEvents(before);
    if (end < 0) return;
    this.held = events.slice(end);
    this.clearFlushTimer();
    this.holdTimer = this.t.set(() => this.release(), HOLD_MS);
  }

  private release(): void {
    this.holdTimer = null;
    const held = this.held ?? [];
    this.held = null;
    if (this.disposed) return;
    this.sendFiles();
    this.sendEvents(held.slice(0, 1));
    this.route(held.slice(1)); // a later turn-start or turn-end gets its own ordering
  }

  private sendEvents(events: ZoomoutEvent[]): void {
    if (events.length > 0) this.o.target.onEvents(events).catch(this.o.onError);
  }

  private sendFiles(): void {
    this.clearFlushTimer();
    if (this.pending.size === 0) return;
    const paths = [...this.pending].sort();
    this.pending.clear();
    this.o.target.onFiles(paths, this.o.isQuiet(this.t.now())).catch(this.o.onError);
  }

  private clearFlushTimer(): void {
    if (this.flushTimer !== null) { this.t.clear(this.flushTimer); this.flushTimer = null; }
  }
}
