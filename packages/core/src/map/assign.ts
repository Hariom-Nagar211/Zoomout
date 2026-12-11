import picomatch from 'picomatch';
import type { Box, CodeMap, FileAssignment, StructureIndex } from '../types.js';

/** Number of boxes between `id` and the root (root = 0). Cycle-safe. */
export function depthOf(map: CodeMap, id: string): number {
  let d = 0;
  const seen = new Set<string>();
  let cur = map.boxes[id];
  while (cur && cur.parent !== null && !seen.has(cur.id)) {
    seen.add(cur.id);
    d++;
    cur = map.boxes[cur.parent];
  }
  return d;
}

/** `id` followed by its ancestors, nearest first. Cycle-safe. */
export function ancestorsOf(map: CodeMap, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let cur: Box | undefined = map.boxes[id];
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out.push(cur.id);
    cur = cur.parent === null ? undefined : map.boxes[cur.parent];
  }
  return out;
}

/** The matcher used for file patterns everywhere (dot files included; a broken pattern matches nothing). */
export function patternMatcher(pattern: string): (p: string) => boolean {
  try { return picomatch(pattern, { dot: true, posixSlashes: true }); } catch { return () => false; }
}

interface Candidate { boxId: string; exact: boolean; depth: number; user: boolean; }

function dirSegments(p: string): string[] {
  const parts = p.split('/');
  parts.pop();
  return parts;
}

function sharedPrefix(a: string[], b: string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

function better(a: Candidate, b: Candidate): boolean {
  if (a.exact !== b.exact) return a.exact;
  if (a.depth !== b.depth) return a.depth > b.depth;
  if (a.user !== b.user) return a.user;
  return a.boxId < b.boxId;
}

export function assignFiles(map: CodeMap, index: StructureIndex): FileAssignment {
  const boxIds = Object.keys(map.boxes).sort();
  const matchers = new Map<string, (p: string) => boolean>();
  const matcherFor = (pattern: string): ((p: string) => boolean) => {
    let m = matchers.get(pattern);
    if (!m) {
      m = patternMatcher(pattern);
      matchers.set(pattern, m);
    }
    return m;
  };
  const depths = new Map(boxIds.map((id) => [id, depthOf(map, id)]));

  const paths = Object.keys(index.files).filter((p) => !index.files[p].isTest).sort();
  const byFile: Record<string, string> = {};
  const loose: string[] = [];

  for (const p of paths) {
    // Per box, user-set patterns and AI patterns are ranked separately: a box's AI
    // patterns never lend their exactness to its user-set match.
    const userCands: Candidate[] = [];
    const aiCands: Candidate[] = [];
    for (const id of boxIds) {
      const mine = { exact: false, matched: false };
      const theirs = { exact: false, matched: false };
      for (const a of map.boxes[id].files) {
        const isExact = a.pattern === p;
        if (!isExact && !matcherFor(a.pattern)(p)) continue;
        const t = a.setBy === 'user' ? mine : theirs;
        t.matched = true;
        if (isExact) t.exact = true;
      }
      const depth = depths.get(id)!;
      if (mine.matched) userCands.push({ boxId: id, exact: mine.exact, depth, user: true });
      if (theirs.matched) aiCands.push({ boxId: id, exact: theirs.exact, depth, user: false });
    }
    const pickBest = (list: Candidate[]): Candidate | null => {
      let b: Candidate | null = null;
      for (const c of list) if (!b || better(c, b)) b = c;
      return b;
    };
    // A user-set match beats every AI-only match, except an AI box inside that user box
    // (AI may create sub-modules inside a user group).
    let best: Candidate | null;
    const userBest = pickBest(userCands);
    if (userBest) {
      const within = (c: Candidate): boolean => c.boxId !== userBest.boxId && ancestorsOf(map, c.boxId).includes(userBest.boxId);
      best = pickBest([userBest, ...userCands.filter(within), ...aiCands.filter(within)]);
    } else best = pickBest(aiCands);
    if (best) byFile[p] = best.boxId; else loose.push(p);
  }

  const unsorted: Record<string, string[]> = {};
  if (loose.length) {
    const areas = boxIds.filter((id) => map.boxes[id].kind === 'area');
    const areaDirs = new Map<string, string[][]>(areas.map((a) => [a, []]));
    for (const [file, winner] of Object.entries(byFile)) {
      for (const anc of ancestorsOf(map, winner)) {
        if (areaDirs.has(anc)) areaDirs.get(anc)!.push(dirSegments(file));
      }
    }
    for (const p of loose) {
      let target = 'app';
      if (areas.length) {
        const dir = dirSegments(p);
        let bestScore = 0; // no shared leading directory means no evidence: stays unsorted at the app
        for (const a of areas) { // areas are sorted by id, so strict > keeps the smallest id on ties
          let score = 0;
          for (const d of areaDirs.get(a)!) score = Math.max(score, sharedPrefix(dir, d));
          if (score > bestScore) { bestScore = score; target = a; }
        }
      }
      (unsorted[target] ??= []).push(p);
    }
  }
  return { byFile, unsorted };
}
