import { ancestorsOf, diffEdges, placeFile, toPosix } from '@zoomout/core';
import type { Edge, FileChange, ZoomoutEvent } from '@zoomout/core';
import { diffSnapshots, hashOf, withFilesFrom } from './model.js';
import type { Snapshot } from './model.js';

/**
 * The box a file belongs to: its id first, then its ancestors up to the app box. `loose` means no box
 * claims the file: code then sits in that area's Unsorted, and anything else (`project`) in its Project files.
 */
export interface Owner { chain: string[]; loose: boolean; project?: true; }
export interface TurnFileChange extends FileChange {
  owner: Owner | null; kind: 'code' | 'test' | 'other'; parseError: boolean;
  /** sha1 of the content before the turn; null for added files and when `noDiff` is set. */
  baseline: string | null;
  /** No text was kept for one side (binary or very large), so a diff would mislead. */
  noDiff?: true;
}
export interface TurnEdge extends Edge { fromOwner: Owner | null; toOwner: Owner | null; }
export interface TurnRecord { turn: number; session: string; prompt: string; message: string; startedAt: string; endedAt: string;
  files: TurnFileChange[]; edgesAdded: TurnEdge[]; edgesRemoved: TurnEdge[]; }
export interface Highlights { v: 1; turns: TurnRecord[]; outside: Record<string, Owner | null>; }

/** The box a code file is assigned to; null for tests and files outside the index. Edges use this, so tests draw no arrows. */
export function codeOwnerOf(snap: Snapshot, path: string): Owner | null {
  const id = snap.assignment.byFile[path];
  if (id !== undefined) return { chain: ancestorsOf(snap.map, id), loose: false };
  for (const [area, files] of Object.entries(snap.assignment.unsorted)) {
    if (files.includes(path)) return { chain: ancestorsOf(snap.map, area), loose: true };
  }
  return null;
}

/** How many leading folders two paths share. */
function sharedFolders(a: string, b: string): number {
  const x = a.split('/').slice(0, -1);
  const y = b.split('/').slice(0, -1);
  let n = 0;
  while (n < x.length && n < y.length && x[n] === y[n]) n++;
  return n;
}

/** The box holding most of the files a test imports; ties go to the closest folder, then the smaller id. */
function testedOwnerOf(snap: Snapshot, path: string): Owner | null {
  const found = new Map<string, { owner: Owner; files: number; near: number }>();
  for (const e of snap.index.edges) {
    if (e.kind !== 'import' || e.from !== path) continue;
    const owner = codeOwnerOf(snap, e.to);
    if (!owner) continue;
    const key = `${owner.chain[0]}|${owner.loose}`;
    const cur = found.get(key) ?? { owner, files: 0, near: 0 };
    cur.files++;
    cur.near = Math.max(cur.near, sharedFolders(path, e.to));
    found.set(key, cur);
  }
  const best = [...found.entries()].sort(([ka, a], [kb, b]) => b.files - a.files || b.near - a.near || (ka < kb ? -1 : 1))[0];
  return best?.[1].owner ?? null;
}

/** The box any known file belongs to, whatever its kind; null for a path the snapshot does not hold. */
export function ownerOf(snap: Snapshot, path: string): Owner | null {
  const file = snap.index.files[path];
  if (file && !file.isTest) return codeOwnerOf(snap, path);
  if (!file && !snap.others.has(path)) return null;
  const tested = file ? testedOwnerOf(snap, path) : null;
  if (tested) return tested;
  const at = placeFile(snap.map, snap.assignment, path);
  if (!at) return null;
  const chain = ancestorsOf(snap.map, at.box);
  return at.loose ? { chain, loose: true, project: true } : { chain, loose: false };
}


interface TurnState {
  session: string; turn: number; prompt: string; startedAt: string;
  before: Snapshot; claimed: Set<string>; ranShell: boolean; quietPaths: Set<string>; ended: boolean;
  /** Files the person kept while this turn ran, with their content hash then (undefined for a deleted file). */
  kept: Map<string, string | undefined>;
}

export class TurnLog {
  private readonly states = new Map<string, TurnState>();

  constructor(private readonly h: Highlights, private readonly saveBaseline: (content: string) => string) {}

  get highlights(): Highlights { return this.h; }

  isTracking(): boolean {
    for (const s of this.states.values()) if (!s.ended) return true;
    return false;
  }

  /**
   * Clears the picked files from every turn and from the outside edits; without `picked`, all of them.
   * They light up again only when they differ from `snap`.
   */
  keep(snap: Snapshot, picked: (owner: Owner | null, path: string) => boolean = () => true): void {
    const kept = new Set<string>();
    for (const t of this.h.turns) for (const f of t.files) if (picked(f.owner, f.path)) kept.add(f.path);
    for (const [p, owner] of Object.entries(this.h.outside)) if (picked(owner, p)) kept.add(p);
    if (kept.size === 0) return;
    this.h.turns = this.h.turns.map((t) => {
      const changed = new Set(t.files.map((f) => f.path));
      // An arrow belongs to the file that imports or calls, unless the turn left that file alone.
      const stays = (e: Edge): boolean => !kept.has(changed.has(e.from) ? e.from : e.to);
      return {
        ...t, files: t.files.filter((f) => !kept.has(f.path)),
        edgesAdded: t.edgesAdded.filter(stays), edgesRemoved: t.edgesRemoved.filter(stays),
      };
    }).filter((t) => t.files.length > 0);
    for (const p of kept) delete this.h.outside[p];
    for (const s of this.states.values()) {
      // An ended turn can end again, and then compares against what was kept. A running turn may have
      // changes nobody has seen yet, so its own start stays the point to compare against.
      if (s.ended) s.before = withFilesFrom(s.before, snap, kept);
      else for (const p of kept) s.kept.set(p, hashOf(snap.index, snap.others, p));
    }
  }

  onEvent(e: ZoomoutEvent, snap: Snapshot): void {
    const cur = this.states.get(e.session);
    switch (e.type) {
      case 'turn-start':
        if (cur && !cur.ended) this.finish(cur, '', e.at, snap);
        this.states.set(e.session, {
          session: e.session, turn: e.turn, prompt: e.prompt, startedAt: e.at,
          before: snap, claimed: new Set(), ranShell: false, quietPaths: new Set(), ended: false, kept: new Map(),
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
    for (const c of changes) this.h.outside[c.path] = this.ownerAcross(before, after, c.path);
  }

  /**
   * The owner of a file that changed: where it is now, else where it was. A test goes to the box it
   * tested before the change, so dropping its imports can't hide it; a test that imports nothing
   * stays with the box its pending highlights already use.
   */
  private ownerAcross(before: Snapshot, after: Snapshot, path: string): Owner | null {
    if (after.index.files[path]?.isTest) {
      const tested = testedOwnerOf(before, path) ?? testedOwnerOf(after, path) ?? this.recordedOwner(path);
      if (tested) return tested;
    }
    return ownerOf(after, path) ?? ownerOf(before, path);
  }

  private recordedOwner(path: string): Owner | null {
    const last = this.h.turns.flatMap((t) => t.files).filter((f) => f.path === path && f.owner).pop();
    return last?.owner ?? this.h.outside[path] ?? null;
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
    const changes = diffSnapshots(s.before, snap);
    const isAi = (p: string): boolean => (s.claimed.has(p) || s.ranShell) && !s.quietPaths.has(p);
    const files: TurnFileChange[] = [];
    const aiPaths = new Set<string>();
    for (const c of changes) {
      if (!isAi(c.path)) {
        if (s.kept.has(c.path) && s.kept.get(c.path) === hashOf(snap.index, snap.others, c.path)) continue;
        if (!s.quietPaths.has(c.path) && !this.claimedElsewhere(s, c.path)) this.h.outside[c.path] = this.ownerAcross(s.before, snap, c.path);
        continue;
      }
      aiPaths.add(c.path);
      const owner = this.ownerAcross(s.before, snap, c.path); // may read the outside entry dropped next
      delete this.h.outside[c.path];
      const was = s.before.index.files[c.path];
      const now = snap.index.files[c.path];
      const parseError = now?.parseError === true;
      const oldText = s.before.contents.get(c.path) ?? (was ? '' : s.before.others.get(c.path)?.text ?? null);
      const noDiff = (c.status !== 'added' && oldText === null) || snap.others.get(c.path)?.text === null;
      files.push({
        ...c,
        symbolsRemoved: parseError ? [] : c.symbolsRemoved,
        symbolsChanged: parseError ? [] : c.symbolsChanged,
        owner,
        kind: !was && !now ? 'other' : (now ?? was).isTest ? 'test' : 'code',
        baseline: c.status === 'added' || noDiff || oldText === null ? null : this.saveBaseline(oldText),
        parseError,
        ...(noDiff ? { noDiff: true as const } : {}),
      });
    }
    // A turn can end twice; the second end replaces the first, or removes it when no change is left.
    const rest = this.h.turns.filter((t) => !(t.session === s.session && t.turn === s.turn));
    if (files.length === 0) { this.h.turns = rest; return; }
    const d = diffEdges(s.before.index.edges, snap.index.edges);
    const keep = (list: Edge[]): TurnEdge[] => list.filter((x) => aiPaths.has(x.from) || aiPaths.has(x.to)).map((x) => ({
      ...x,
      fromOwner: codeOwnerOf(snap, x.from) ?? codeOwnerOf(s.before, x.from),
      toOwner: codeOwnerOf(snap, x.to) ?? codeOwnerOf(s.before, x.to),
    }));
    const record: TurnRecord = {
      turn: s.turn, session: s.session, prompt: s.prompt, message, startedAt: s.startedAt, endedAt,
      files, edgesAdded: keep(d.added), edgesRemoved: keep(d.removed),
    };
    this.h.turns = [...rest, record].sort((a, b) => a.turn - b.turn);
  }
}
