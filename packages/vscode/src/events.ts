import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { parseEvents } from '@zoomout/core';
import type { ZoomoutEvent } from '@zoomout/core';

function sizeOf(file: string): number {
  let fd: number | null = null;
  try { fd = openSync(file, 'r'); return fstatSync(fd).size; } catch { return 0; } finally { if (fd !== null) closeSync(fd); }
}

/** Reads the hook's events file incrementally: only complete lines appended since the last call. */
export class EventsReader {
  private offset: number;
  private pending: Buffer = Buffer.alloc(0);

  constructor(private readonly file: string) {
    this.offset = sizeOf(file);
  }

  readNew(): ZoomoutEvent[] {
    let fd: number;
    try { fd = openSync(this.file, 'r'); } catch { return []; }
    try {
      const size = fstatSync(fd).size;
      if (size < this.offset) { this.offset = 0; this.pending = Buffer.alloc(0); }
      if (size === this.offset) return [];
      const buf = Buffer.alloc(size - this.offset);
      let got = 0;
      while (got < buf.length) {
        const n = readSync(fd, buf, got, buf.length - got, this.offset + got);
        if (n === 0) break;
        got += n;
      }
      this.offset += got;
      const all = Buffer.concat([this.pending, buf.subarray(0, got)]);
      const nl = all.lastIndexOf(0x0a);
      if (nl < 0) { this.pending = all; return []; }
      this.pending = all.subarray(nl + 1);
      return parseEvents(all.subarray(0, nl).toString('utf8')).events;
    } catch {
      return [];
    } finally {
      closeSync(fd);
    }
  }
}
