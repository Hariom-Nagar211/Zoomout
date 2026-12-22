import { ancestorsOf, diffEdges, diffIndex, toPosix } from '@zoomout/core';
import type { Edge, FileChange, ZoomoutEvent } from '@zoomout/core';
import type { Snapshot } from './model.js';

export interface Owner { chain: string[]; loose: boolean; }   // owning box id first, then ancestors up to the app box; loose = file sits in that area's Unsorted
export interface TurnFileChange extends FileChange { owner: Owner | null; baseline: string | null; parseError: boolean; } // baseline = sha1 of content before the turn; null for added files
export interface TurnEdge extends Edge { fromOwner: Owner | null; toOwner: Owner | null; }
export interface TurnRecord { turn: number; session: string; prompt: string; message: string; startedAt: string; endedAt: string;
  files: TurnFileChange[]; edgesAdded: TurnEdge[]; edgesRemoved: TurnEdge[]; }
export interface Highlights { v: 1; turns: TurnRecord[]; outside: Record<string, Owner | null>; }

export function ownerOf(snap: Snapshot, path: string): Owner | null {
  const id = snap.assignment.byFile[path];
  if (id !== undefined) return { chain: ancestorsOf(snap.map, id), loose: false };
  for (const [area, files] of Object.entries(snap.assignment.unsorted)) {
    if (files.includes(path)) return { chain: ancestorsOf(snap.map, area), loose: true };
  }
  return null;
}

interface TurnState {
  session: string; turn: number; prompt: string; startedAt: string;
  before: Snapshot; claimed: Set<string>; ranShell: boolean; quietPaths: Set<string>; ended: boolean;
}

export class TurnLog {
  private readonly states = new Map<string, TurnState>();

  constructor(private readonly h: Highlights, private readonly saveBaseline: (content: string) => string) {}

  get highlights(): Highlights { return this.h; }

  isTracking(): boolean {
    for (const s of this.states.values()) if (!s.ended) return true;
    return false;
  }

  keep(): void {
    this.h.turns = [];
    this.h.outside = {};
  }

  onEvent(e: ZoomoutEvent, snap: Snapshot): void {
    const cur = this.states.get(e.session);
    switch (e.type) {
      case 'turn-start':
        if (cur && !cur.ended) this.finish(cur, '', e.at, snap);
        this.states.set(e.session, {
          session: e.session, turn: e.turn, prompt: e.prompt, startedAt: e.at,
          before: snap, claimed: new Set(), ranShell: false, quietPaths: new Set(), ended: false,
        });
        return;
      case 'edit':
        if (cur && cur.turn === e.turn) cur.claimed.add(toPosix(e.path));
        return;
      case 'bash':
        if (cur && cur.turn === e.turn) cur.ranShell = true;
        return;
      case 'turn-end':
        if (cur && cur.turn === e.turn) this.finish(cur, e.message, e.at, snap);
        return;
    }
  }

  onFileBatch(changes: FileChange[], before: Snapshot, after: Snapshot, quiet: boolean): void {
    if (quiet) {
      for (const s of this.states.values()) if (!s.ended) for (const c of changes) s.quietPaths.add(c.path);
      return;
    }
    if (this.isTracking()) return;
    for (const c of changes) this.h.outside[c.path] = ownerOf(after, c.path) ?? ownerOf(before, c.path);
  }

  /** Whether another session's AI turn (still running, or already recorded and overlapping this one) owns the path. */
  private claimedElsewhere(s: TurnState, path: string): boolean {
    for (const o of this.states.values()) {
      if (o === s || o.session === s.session) continue;
      if (!o.ended && (o.claimed.has(path) || o.ranShell) && !o.quietPaths.has(path)) return true;
    }
    return this.h.turns.some((t) => t.session !== s.session && t.endedAt >= s.startedAt && t.files.some((f) => f.path === path));
  }

  private finish(s: TurnState, message: string, endedAt: string, snap: Snapshot): void {
    s.ended = true;
    const changes = diffIndex(s.before.index, snap.index);
    const isAi = (p: string): boolean => (s.claimed.has(p) || s.ranShell) && !s.quietPaths.has(p);
    const files: TurnFileChange[] = [];
    const aiPaths = new Set<string>();
    for (const c of changes) {
      if (!isAi(c.path)) {
        if (!s.quietPaths.has(c.path) && !this.claimedElsewhere(s, c.path)) this.h.outside[c.path] = ownerOf(snap, c.path) ?? ownerOf(s.before, c.path);
        continue;
      }
      aiPaths.add(c.path);
      delete this.h.outside[c.path];
      const parseError = snap.index.files[c.path]?.parseError === true;
      files.push({
        ...c,
        symbolsRemoved: parseError ? [] : c.symbolsRemoved,
        symbolsChanged: parseError ? [] : c.symbolsChanged,
        owner: c.status === 'removed' ? ownerOf(s.before, c.path) : ownerOf(snap, c.path),
        baseline: c.status === 'added' ? null : this.saveBaseline(s.before.contents.get(c.path) ?? ''),
        parseError,
      });
    }
    // A turn can end twice; the second end replaces the first, or removes it when no change is left.
    const rest = this.h.turns.filter((t) => !(t.session === s.session && t.turn === s.turn));
    if (files.length === 0) { this.h.turns = rest; return; }
    const d = diffEdges(s.before.index.edges, snap.index.edges);
    const keep = (list: Edge[]): TurnEdge[] => list.filter((x) => aiPaths.has(x.from) || aiPaths.has(x.to)).map((x) => ({
      ...x,
      fromOwner: ownerOf(snap, x.from) ?? ownerOf(s.before, x.from),
      toOwner: ownerOf(snap, x.to) ?? ownerOf(s.before, x.to),
    }));
    const record: TurnRecord = {
      turn: s.turn, session: s.session, prompt: s.prompt, message, startedAt: s.startedAt, endedAt,
      files, edgesAdded: keep(d.added), edgesRemoved: keep(d.removed),
    };
    this.h.turns = [...rest, record].sort((a, b) => a.turn - b.turn);
  }
}
