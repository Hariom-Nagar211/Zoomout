import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import {
  assignFiles, boxFingerprints, buildIndex, buildView, deleteBox, detectLang, guardUserFields, isTestFile, loadMap,
  mergeFingerprints, outdatedBoxes, parseProposal, patternMatcher, saveBox, summarize, toPosix, validateProposal,
} from '@zoomout/core';
import type { Box, CodeMap, Fingerprints, ProposalIssue, StructureIndex } from '@zoomout/core';
import { findRoot, gitTopLevel } from './root.js';

export interface CliResult { code: number; out: string; err: string; }

const USAGE = [
  'usage: zoomout <command> [args]',
  '  init                      create the .codemap layout',
  '  summary                   print the code structure and the current map',
  '  export                    write .codemap/.local/proposal.json from the current map',
  '  apply [--by-user]         validate and save .codemap/.local/proposal.json',
  '        [--remove <id>|<from>:<to>[,...]]  with --by-user: let a box or edge the person removed stay removed',
  '  status [--json]           map problems, regrouping needs, unsorted files, outdated boxes',
  '  owners [--json] <path>... print the box that owns each path',
].join('\n');

class Fail extends Error {}

/** Boxes and edges the person asked to remove (apply --by-user --remove). */
interface Removals { boxes: string[]; edges: Array<[string, string]>; }
/** The flags each command accepts; any other flag is a usage error. */
const FLAGS: Record<string, string[]> = {
  init: [], summary: [], export: [], apply: ['--by-user', '--remove'], status: ['--json'], owners: ['--json'],
};
const VALUE_FLAGS = new Set(['--remove']);
const usage = (message: string): Fail => new Fail(`error: ${message}\n${USAGE}`);

/** Strict argument parsing: an unknown flag, a missing flag value or a stray argument fails before anything runs. */
function parseArgs(cmd: string, rest: string[]): { flags: Set<string>; values: Record<string, string[]>; args: string[] } {
  const flags = new Set<string>();
  const values: Record<string, string[]> = {};
  const args: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) {
      if (cmd !== 'owners') throw usage(`"${cmd}" takes no argument "${a}"`);
      args.push(a);
      continue;
    }
    const eq = a.indexOf('=');
    const name = eq < 0 ? a : a.slice(0, eq);
    if (!FLAGS[cmd].includes(name)) throw usage(`unknown flag "${a}" for "${cmd}"`);
    if (VALUE_FLAGS.has(name)) {
      const v = eq < 0 ? rest[++i] : a.slice(eq + 1);
      if (v === undefined || v.startsWith('--')) throw usage(`${name} needs a value`);
      (values[name] ??= []).push(v);
    } else {
      if (eq >= 0) throw usage(`${name} takes no value`);
      flags.add(name);
    }
  }
  return { flags, values, args };
}

/**
 * `--remove` values: repeatable, comma lists allowed. `<from>:<to>` names an edge (`<from>-><to>` is still
 * accepted, but `>` is a shell redirect unless quoted); anything else is a box id.
 */
function parseRemovals(raw: string[]): Removals {
  const out: Removals = { boxes: [], edges: [] };
  for (const item of raw.flatMap(v => v.split(',')).map(v => v.trim())) {
    if (item === '') throw usage('--remove needs a box id or an edge <from>:<to>');
    const sep = item.includes('->') ? '->' : item.includes(':') ? ':' : null;
    if (sep === null) { if (!out.boxes.includes(item)) out.boxes.push(item); continue; }
    const at = item.indexOf(sep);
    const from = item.slice(0, at).trim();
    const to = item.slice(at + sep.length).trim();
    if (!from || !to || to.includes('->') || to.includes(':')) throw usage(`--remove "${item}" is not an edge of the form <from>:<to>`);
    if (!out.edges.some(([f, t]) => f === from && t === to)) out.edges.push([from, to]);
  }
  return out;
}
const hasEdge = (map: CodeMap, from: string, to: string): boolean =>
  (map.boxes[from]?.inferredEdges ?? []).some(e => e.to === to);

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const json = (v: unknown): string => JSON.stringify(v, null, 2) + '\n';
const PROPOSAL_REL = '.codemap/.local/proposal.json';
const local = (root: string, name: string): string => join(root, '.codemap', '.local', name);
/** Every command that writes under .codemap/ calls this first, so .local/ is never committed. */
function ensureGitignore(root: string): void {
  const dir = join(root, '.codemap');
  mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, '.gitignore'))) writeFileSync(join(dir, '.gitignore'), '.local/\n', 'utf8');
}
const writeLocal = (root: string, name: string, text: string): void => {
  ensureGitignore(root);
  mkdirSync(join(root, '.codemap', '.local'), { recursive: true });
  writeFileSync(local(root, name), text, 'utf8');
};
const readJsonFile = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const sortedBoxes = (map: CodeMap): Box[] => Object.values(map.boxes).sort((a, b) => cmp(a.id, b.id));

function init(root: string): string {
  const dir = join(root, '.codemap');
  ensureGitignore(root);
  mkdirSync(join(dir, 'boxes'), { recursive: true });
  if (!existsSync(join(dir, 'settings.json'))) writeFileSync(join(dir, 'settings.json'), json({ refreshDescriptionsAfterTurn: false }), 'utf8');
  return `${root}\n`;
}

async function summary(root: string): Promise<string> {
  const index = await buildIndex(root);
  let out = summarize(index).replace(/\n+$/, '') + '\n';
  const { map } = await loadMap(root);
  const boxes = sortedBoxes(map);
  if (boxes.length > 0) {
    const assignment = assignFiles(map, index);
    const counts = boxFingerprints(map, index, assignment);
    out += '\n## Current map\n';
    for (const b of boxes) {
      const n = Object.keys(counts[b.id] ?? {}).length;
      out += `${b.id} (${b.kind}, parent ${b.parent ?? 'none'}) "${b.name.value}" [name:${b.name.setBy}] — ${n} files\n`;
    }
  }
  return out;
}

async function exportMap(root: string): Promise<string> {
  const { map } = await loadMap(root);
  const boxes = sortedBoxes(map);
  writeLocal(root, 'proposal.json', json({ boxes }));
  return `${PROPOSAL_REL}\n`;
}

const fmtIssue = (i: ProposalIssue): string => `${i.level}${i.boxId ? ` [${i.boxId}]` : ''}: ${i.message}`;

async function apply(root: string, byUser: boolean, remove: Removals): Promise<string> {
  const proposalPath = local(root, 'proposal.json');
  if (!existsSync(proposalPath)) throw new Fail(`error: no proposal at ${PROPOSAL_REL}; run "zoomout export" first`);
  ensureGitignore(root);
  const boxesDir = join(root, '.codemap', 'boxes');
  const hasBoxFiles = existsSync(boxesDir) && readdirSync(boxesDir).some(n => n.endsWith('.json'));
  const current = await loadMap(root);
  if (hasBoxFiles && current.problems.length > 0) {
    throw new Fail(`error: the current map has problems, nothing was saved\n${current.problems.map(p => `  ${p.file}: ${p.message}`).join('\n')}\nFix or delete the affected box file(s) in .codemap/boxes/, then run apply again.`);
  }
  for (const id of remove.boxes) {
    if (!current.map.boxes[id]) throw new Fail(`error: --remove ${id}: there is no box "${id}" in the current map, nothing was saved`);
  }
  for (const [from, to] of remove.edges) {
    if (!hasEdge(current.map, from, to)) throw new Fail(`error: --remove ${from}:${to}: there is no edge ${from} -> ${to} in the current map, nothing was saved`);
  }
  let raw: unknown;
  try { raw = readJsonFile(proposalPath); } catch (e) {
    throw new Fail(`error: proposal.json is not valid JSON: ${(e as Error).message}`);
  }
  const index = await buildIndex(root);
  const parsed = parseProposal(raw);
  const first = validateProposal(parsed.map, index);
  const errors = [...parsed.issues, ...first.issues].filter(i => i.level === 'error');
  if (errors.length > 0) {
    throw new Fail(`error: proposal rejected, nothing was saved\n${[...parsed.issues, ...first.issues].map(fmtIssue).join('\n')}`);
  }
  // --remove only lets a removal stand; the removal itself is made in the proposal.
  for (const id of remove.boxes) {
    if (parsed.map.boxes[id]) throw new Fail(`error: --remove ${id}: the proposal still has box "${id}"; delete it from ${PROPOSAL_REL} too, nothing was saved`);
  }
  for (const [from, to] of remove.edges) {
    if (hasEdge(parsed.map, from, to)) throw new Fail(`error: --remove ${from}:${to}: the proposal still has that edge; delete it from ${PROPOSAL_REL} too, nothing was saved`);
  }

  // --by-user still runs the guard: a user-set value may only change to another user-set value,
  // and a dropped box holding user-set values comes back unless --remove names it.
  const guarded = guardUserFields(current.map, parsed.map, { allowUserChanges: byUser, remove });
  const result = guarded.map;
  const restored = guarded.restored;
  const final = validateProposal(result, index);
  const warnings: string[] = [];
  for (const i of final.issues) if (i.level === 'error') warnings.push(`warning${i.boxId ? ` [${i.boxId}]` : ''}: ${i.message}`);
  for (const i of final.issues) if (i.level === 'warning') warnings.push(fmtIssue(i));

  const boxes = sortedBoxes(result);
  const keep = new Set(boxes.map(b => b.id));
  for (const b of boxes) await saveBox(root, b);
  const dir = join(root, '.codemap', 'boxes');
  const removed: string[] = [];
  for (const name of existsSync(dir) ? readdirSync(dir).sort() : []) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -'.json'.length);
    if (keep.has(id)) continue;
    try { await deleteBox(root, id); removed.push(id); } catch { /* not a box file name */ }
  }
  // Keep each box's earlier fingerprints so outdated markers survive, unless the box is new or its description was rewritten.
  let previous: Fingerprints = {};
  try {
    const raw = readJsonFile(local(root, 'fingerprints.json'));
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) previous = raw as Fingerprints;
  } catch { /* none yet, or unreadable: recompute every box */ }
  const assignment = assignFiles(result, index);
  const fresh = boxFingerprints(result, index, assignment);
  writeLocal(root, 'fingerprints.json', json(mergeFingerprints(previous, fresh, current.map, result)));
  rmSync(proposalPath, { force: true });
  rmSync(local(root, 'snapshot.json'), { force: true });

  const areas = boxes.filter(b => b.kind === 'area').length;
  const modules = boxes.filter(b => b.kind === 'module').length;
  const c = final.coverage;
  let out = `Saved ${boxes.length} boxes (${areas} areas, ${modules} modules). Coverage: ${c.assigned} of ${c.sourceFiles} source files (${c.unsorted} unsorted).\n`;
  for (const r of restored) out += `restored: ${r}\n`;
  const sourcePaths = Object.keys(index.files).filter(p => !index.files[p].isTest).sort();
  for (const id of removed) {
    const userFiles = remove.boxes.includes(id) ? (current.map.boxes[id]?.files ?? []).filter(x => x.setBy === 'user') : [];
    if (userFiles.length === 0) { out += `removed: ${id}\n`; continue; }
    // Where the removed box's user-set files land in the saved map.
    const dest = new Map<string, string>();
    for (const x of userFiles) {
      const m = patternMatcher(x.pattern);
      const hits = sourcePaths.filter(p => p === x.pattern || m(p));
      if (hits.length === 0) dest.set(x.pattern, 'no matching files');
      for (const p of hits) dest.set(p, assignment.byFile[p] ?? 'unsorted');
    }
    out += `removed: ${id} (its user-set files now go to: ${[...dest].map(([p, to]) => `${p} -> ${to}`).join(', ')})\n`;
  }
  for (const [from, to] of remove.edges) out += `removed: edge ${from} -> ${to}\n`;
  for (const w of warnings) out += `${w}\n`;
  return out;
}

async function status(root: string, asJson: boolean): Promise<string> {
  const index = await buildIndex(root);
  const { map, problems } = await loadMap(root);
  const assignment = assignFiles(map, index);

  const needsRegrouping: string[] = [];
  for (const id of Object.keys(map.boxes).sort()) {
    for (const n of buildView(map, index, assignment, id).nodes) {
      if (n.kind === 'box' && n.flags.includes('needs-regrouping') && !needsRegrouping.includes(n.id)) needsRegrouping.push(n.id);
    }
  }
  needsRegrouping.sort();

  const unsorted: Record<string, { count: number; first: string[] }> = {};
  for (const area of Object.keys(assignment.unsorted).sort()) {
    const files = assignment.unsorted[area];
    if (files.length > 0) unsorted[area] = { count: files.length, first: [...files].sort().slice(0, 5) };
  }

  let outdated: string[] = [];
  const fpPath = local(root, 'fingerprints.json');
  if (existsSync(fpPath)) {
    try { outdated = outdatedBoxes(readJsonFile(fpPath) as Fingerprints, boxFingerprints(map, index, assignment)); } catch { outdated = []; }
  }
  const coverage = validateProposal(map, index).coverage;
  const report = { problems, needsRegrouping, unsorted, outdated, coverage };
  if (asJson) return json(report);

  let out = '';
  out += problems.length ? `Map problems:\n${problems.map(p => `  ${p.file}: ${p.message}`).join('\n')}\n` : 'Map problems: none\n';
  out += needsRegrouping.length ? `Needs regrouping: ${needsRegrouping.join(', ')}\n` : 'Needs regrouping: none\n';
  const areas = Object.keys(unsorted);
  if (areas.length) {
    out += 'Unsorted files:\n';
    for (const a of areas) out += `  ${a}: ${unsorted[a].count} (${unsorted[a].first.join(', ')}${unsorted[a].count > 5 ? ', ...' : ''})\n`;
  } else out += 'Unsorted files: none\n';
  out += outdated.length ? `Outdated boxes: ${outdated.join(', ')}\n` : 'Outdated boxes: none\n';
  out += `Coverage: ${coverage.assigned} of ${coverage.sourceFiles} source files (${coverage.unsorted} unsorted).\n`;
  return out;
}

async function owners(root: string, paths: string[], asJson: boolean): Promise<string> {
  const norm = paths.map((p) => {
    const abs = isAbsolute(p) ? p : null;
    const rel = abs ? relative(root, abs) : p;
    return toPosix(rel).replace(/^(\.\/)+/, '');
  });
  const files: StructureIndex['files'] = {};
  for (const p of norm) {
    files[p] = {
      path: p, lang: detectLang(p) ?? 'ts', isTest: isTestFile(p), parseError: false,
      symbols: [], imports: [], routes: [], routers: [], includes: [], httpCalls: [], contentHash: '',
    };
  }
  const { map } = await loadMap(root);
  const byFile = assignFiles(map, { root, files, edges: [] }).byFile;
  const result: Record<string, string | null> = {};
  for (const p of norm) result[p] = byFile[p] ?? null;
  if (asJson) return json(result);
  return Object.entries(result).map(([p, id]) => `${p}\t${id ?? '-'}`).join('\n') + '\n';
}

export async function run(argv: string[], cwd: string): Promise<CliResult> {
  const [cmd, ...rest] = argv;
  try {
    if (!cmd || !Object.hasOwn(FLAGS, cmd)) return { code: 1, out: '', err: USAGE + '\n' };
    const { flags, values, args } = parseArgs(cmd, rest);
    const byUser = flags.has('--by-user');
    const remove = parseRemovals(values['--remove'] ?? []);
    if (!byUser && (remove.boxes.length > 0 || remove.edges.length > 0)) throw usage('--remove needs --by-user');
    const root = cmd === 'init' ? gitTopLevel(resolve(cwd)) : findRoot(resolve(cwd));
    const asJson = flags.has('--json');
    let out: string;
    switch (cmd) {
      case 'init': out = init(root); break;
      case 'summary': out = await summary(root); break;
      case 'export': out = await exportMap(root); break;
      case 'apply': out = await apply(root, byUser, remove); break;
      case 'status': out = await status(root, asJson); break;
      default: out = await owners(root, args, asJson);
    }
    return { code: 0, out, err: '' };
  } catch (e) {
    const msg = e instanceof Fail ? e.message : `error: ${e instanceof Error ? e.message : String(e)}`;
    return { code: 1, out: '', err: msg + '\n' };
  }
}
