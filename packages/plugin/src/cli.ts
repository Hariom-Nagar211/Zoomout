import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import {
  assignFiles, boxFingerprints, buildIndex, buildView, deleteBox, detectLang, guardUserFields, isTestFile, loadMap,
  mergeFingerprints, outdatedBoxes, parseProposal, saveBox, summarize, toPosix, validateProposal,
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
  '  status [--json]           map problems, regrouping needs, unsorted files, outdated boxes',
  '  owners [--json] <path>... print the box that owns each path',
].join('\n');

class Fail extends Error {}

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

async function apply(root: string, byUser: boolean): Promise<string> {
  const proposalPath = local(root, 'proposal.json');
  if (!existsSync(proposalPath)) throw new Fail(`error: no proposal at ${PROPOSAL_REL}; run "zoomout export" first`);
  ensureGitignore(root);
  const boxesDir = join(root, '.codemap', 'boxes');
  const hasBoxFiles = existsSync(boxesDir) && readdirSync(boxesDir).some(n => n.endsWith('.json'));
  const current = await loadMap(root);
  if (hasBoxFiles && current.problems.length > 0) {
    throw new Fail(`error: the current map has problems, nothing was saved\n${current.problems.map(p => `  ${p.file}: ${p.message}`).join('\n')}\nFix or delete the affected box file(s) in .codemap/boxes/, then run apply again.`);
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

  // --by-user still runs the guard: a user-set value may only change to another user-set value.
  const guarded = guardUserFields(current.map, parsed.map, { allowUserChanges: byUser });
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
  const fresh = boxFingerprints(result, index, assignFiles(result, index));
  writeLocal(root, 'fingerprints.json', json(mergeFingerprints(previous, fresh, current.map, result)));
  rmSync(proposalPath, { force: true });
  rmSync(local(root, 'snapshot.json'), { force: true });

  const areas = boxes.filter(b => b.kind === 'area').length;
  const modules = boxes.filter(b => b.kind === 'module').length;
  const c = final.coverage;
  let out = `Saved ${boxes.length} boxes (${areas} areas, ${modules} modules). Coverage: ${c.assigned} of ${c.sourceFiles} source files (${c.unsorted} unsorted).\n`;
  for (const r of restored) out += `restored: ${r}\n`;
  for (const id of removed) out += `removed: ${id}\n`;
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
    const flags = rest.filter(a => a.startsWith('--'));
    const args = rest.filter(a => !a.startsWith('--'));
    const known = ['init', 'summary', 'export', 'apply', 'status', 'owners'];
    if (!cmd || !known.includes(cmd)) return { code: 1, out: '', err: USAGE + '\n' };
    const root = cmd === 'init' ? gitTopLevel(resolve(cwd)) : findRoot(resolve(cwd));
    const asJson = flags.includes('--json');
    let out: string;
    switch (cmd) {
      case 'init': out = init(root); break;
      case 'summary': out = await summary(root); break;
      case 'export': out = await exportMap(root); break;
      case 'apply': out = await apply(root, flags.includes('--by-user')); break;
      case 'status': out = await status(root, asJson); break;
      default: out = await owners(root, args, asJson);
    }
    return { code: 0, out, err: '' };
  } catch (e) {
    const msg = e instanceof Fail ? e.message : `error: ${e instanceof Error ? e.message : String(e)}`;
    return { code: 1, out: '', err: msg + '\n' };
  }
}
