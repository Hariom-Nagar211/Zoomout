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

/** Gives the box whose patterns win a path, or null when none match. */
function boxPicker(map: CodeMap): (path: string) => string | null {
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

  return (p) => {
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
    return best?.boxId ?? null;
  };
}

/**
 * Gives the area whose assigned files share the most leading folders with a path, or 'app' when none
 * share any. `tied` means another area shares just as many, so the smallest id was picked.
 */
function areaFinder(map: CodeMap, byFile: Record<string, string>): (path: string) => { area: string; tied: boolean } {
  const areas = Object.keys(map.boxes).sort().filter((id) => map.boxes[id].kind === 'area');
  const folders = new Map<string, Set<string>>(areas.map((a) => [a, new Set()]));
  for (const [file, winner] of Object.entries(byFile)) {
    for (const anc of ancestorsOf(map, winner)) folders.get(anc)?.add(dirSegments(file).join('/'));
  }
  const areaDirs = new Map([...folders].map(([a, dirs]) => [a, [...dirs].map((d) => (d === '' ? [] : d.split('/')))]));
  return (p) => {
    let area = 'app';
    let tied = false;
    const dir = dirSegments(p);
    let bestScore = 0; // no shared leading directory means no evidence: stays at the app
    for (const a of areas) { // areas are sorted by id, so strict > keeps the smallest id on ties
      let score = 0;
      for (const d of areaDirs.get(a)!) score = Math.max(score, sharedPrefix(dir, d));
      if (score > bestScore) { bestScore = score; area = a; tied = false; } else if (score > 0 && score === bestScore) tied = true;
    }
    return { area, tied };
  };
}

export function assignFiles(map: CodeMap, index: StructureIndex): FileAssignment {
  const pick = boxPicker(map);
  const paths = Object.keys(index.files).filter((p) => !index.files[p].isTest).sort();
  const byFile: Record<string, string> = {};
  const loose: string[] = [];
  for (const p of paths) {
    const box = pick(p);
    if (box !== null) byFile[p] = box; else loose.push(p);
  }
  const unsorted: Record<string, string[]> = {};
  if (loose.length) {
    const areaOf = areaFinder(map, byFile);
    for (const p of loose) (unsorted[areaOf(p).area] ??= []).push(p);
  }
  return { byFile, unsorted };
}

interface Placer { map: CodeMap; pick: (path: string) => string | null; areaOf: (path: string) => { area: string; tied: boolean }; }
/** A turn can place thousands of files, so the matchers and folder lists are built once per assignment. */
const placers = new WeakMap<FileAssignment, Placer>();

function placerFor(map: CodeMap, assignment: FileAssignment): Placer {
  const known = placers.get(assignment);
  if (known?.map === map) return known;
  const fresh = { map, pick: boxPicker(map), areaOf: areaFinder(map, assignment.byFile) };
  placers.set(assignment, fresh);
  return fresh;
}

/**
 * Where a path outside the code index belongs: the box whose patterns match, else (`loose`) the area
 * sharing the most leading folders, else the app. Unlike `assignFiles`, a tie between areas goes to
 * the app: lighting up one of them would show a guess as a fact.
 */
export function placeFile(map: CodeMap, assignment: FileAssignment, path: string): { box: string; loose: boolean } | null {
  const placer = placerFor(map, assignment);
  const box = placer.pick(path);
  if (box !== null) return { box, loose: false };
  if (!map.boxes.app) return null;
  const { area, tied } = placer.areaOf(path);
  return { box: tied ? 'app' : area, loose: true };
}
