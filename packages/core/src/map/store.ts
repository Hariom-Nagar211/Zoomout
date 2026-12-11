import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Box, CodeMap, MapProblem } from '../types.js';

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const boxesDir = (root: string) => join(root, '.codemap', 'boxes');

function assertId(id: string): void {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error(`Invalid box id: ${JSON.stringify(id)}`);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSetBy = (v: unknown) => v === 'user' || v === 'ai';
const isField = (v: unknown) => isObj(v) && typeof v.value === 'string' && isSetBy(v.setBy);

/** Returns an error message, or null when `v` is a well-formed Box. */
function validateBox(v: unknown): string | null {
  if (!isObj(v)) return 'not a JSON object';
  if (typeof v.id !== 'string') return 'missing or invalid "id"';
  if (v.parent !== null && typeof v.parent !== 'string') return 'missing or invalid "parent"';
  if (v.kind !== 'app' && v.kind !== 'area' && v.kind !== 'module') return 'missing or invalid "kind"';
  if (!isField(v.name)) return 'missing or invalid "name"';
  if (!isField(v.description)) return 'missing or invalid "description"';
  if (!Array.isArray(v.files) || !v.files.every(f => isObj(f) && typeof f.pattern === 'string' && isSetBy(f.setBy)))
    return 'missing or invalid "files"';
  if (!Array.isArray(v.inferredEdges) || !v.inferredEdges.every(e => isObj(e) && typeof e.to === 'string' && typeof e.label === 'string' && isSetBy(e.setBy)))
    return 'missing or invalid "inferredEdges"';
  return null;
}

/** The same per-file verdict `loadMap` gives: shape checks, then the root invariant. */
export function parseBox(raw: unknown): { box: Box } | { error: string } {
  const bad = validateBox(raw);
  if (bad) return { error: bad };
  const box = normalise(raw as Record<string, unknown>);
  const isApp = box.id === 'app';
  if (isApp !== (box.parent === null) || isApp !== (box.kind === 'app'))
    return { error: 'Only the root box "app" may have id "app", parent null and kind "app", and it must have all three' };
  return { box };
}

/**
 * Parent-cycle and unknown-parent problems in a set of boxes (shared by `loadMap` and proposal
 * validation). Returns the ids to drop, in order, with a message each; the cascade repeats until stable.
 */
export function findTreeProblems(boxes: Map<string, Box>): Array<{ id: string; message: string }> {
  const live = new Map(boxes);
  const out: Array<{ id: string; message: string }> = [];
  const drop = (id: string, message: string) => { live.delete(id); out.push({ id, message }); };
  const inCycle = new Set<string>();
  for (const start of live.keys()) {
    const seen = new Set<string>();
    let cur: string | null = start;
    while (cur !== null && live.has(cur) && !seen.has(cur)) { seen.add(cur); cur = live.get(cur)!.parent; }
    if (cur === start) for (const id of seen) inCycle.add(id);
  }
  for (const id of inCycle) drop(id, 'Parent cycle');
  for (let changed = true; changed;) {
    changed = false;
    for (const [id, b] of [...live]) {
      if (b.parent !== null && !live.has(b.parent)) {
        drop(id, `Unknown parent "${b.parent}"`);
        changed = true;
      }
    }
  }
  return out;
}

function normalise(v: Record<string, unknown>): Box {
  return serializable(v as unknown as Box);
}

function serializable(b: Box): Box {
  return {
    id: b.id,
    parent: b.parent,
    kind: b.kind,
    name: { value: b.name.value, setBy: b.name.setBy },
    description: { value: b.description.value, setBy: b.description.setBy },
    files: b.files.map(f => ({ pattern: f.pattern, setBy: f.setBy })),
    inferredEdges: b.inferredEdges.map(e => ({ to: e.to, label: e.label, setBy: e.setBy })),
  };
}

export async function loadMap(root: string): Promise<{ map: CodeMap; problems: MapProblem[] }> {
  const problems: MapProblem[] = [];
  const valid = new Map<string, Box>();
  const dir = boxesDir(root);

  let names: string[] = [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    // isFile() is false for symlinks, so nothing outside the directory is followed.
    names = entries.filter(e => e.isFile() && e.name.endsWith('.json')).map(e => e.name).sort();
  } catch {
    problems.push({ file: 'app.json', message: 'No .codemap/boxes directory: root box "app" is missing' });
    return { map: { boxes: {} }, problems };
  }

  for (const name of names) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(join(dir, name), 'utf8'));
    } catch (err) {
      problems.push({ file: name, message: `Invalid JSON: ${(err as Error).message}` });
      continue;
    }
    const res = parseBox(parsed);
    if ('error' in res) { problems.push({ file: name, message: res.error }); continue; }
    const box = res.box;
    if (`${box.id}.json` !== name) {
      problems.push({ file: name, message: `Box id "${box.id}" does not match file name` });
      continue;
    }
    valid.set(box.id, box);
  }

  for (const { id, message } of findTreeProblems(valid)) { valid.delete(id); problems.push({ file: `${id}.json`, message }); }

  if (!valid.has('app')) {
    problems.push({ file: 'app.json', message: 'Root box "app" is missing' });
    return { map: { boxes: {} }, problems };
  }
  const boxes: Record<string, Box> = {};
  for (const id of [...valid.keys()].sort()) boxes[id] = valid.get(id)!;
  return { map: { boxes }, problems };
}

export async function saveBox(root: string, box: Box): Promise<void> {
  assertId(box?.id);
  const dir = boxesDir(root);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${box.id}.json`), JSON.stringify(serializable(box), null, 2) + '\n', 'utf8');
}

export async function deleteBox(root: string, id: string): Promise<void> {
  assertId(id);
  await rm(join(boxesDir(root), `${id}.json`), { force: true });
}
