// Records each assistant turn as JSON lines in .codemap/.local/events.jsonl.
// Plain ESM, Node built-ins only. Never throws, always exits 0, and prints
// nothing except the optional Stop block JSON.
import {
  appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keep in sync with core's events.ts (a test asserts they match).
const MAX_PROMPT_CHARS = 2000;
const MAX_MESSAGE_CHARS = 4000;
const MAX_EVENTS_BYTES = 5_000_000;
const WIN = process.platform === 'win32';
// Tools that run shell commands; each call is recorded as a 'bash' event.
const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

function findRoot(start) {
  let dir = resolve(start);
  for (;;) {
    try { if (statSync(join(dir, '.codemap')).isDirectory()) return dir; } catch { /* keep walking */ }
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function readJson(p) {
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; }
}

function sleep(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

function readState(file) {
  const s = readJson(file);
  const sessions = s && typeof s.sessions === 'object' && s.sessions ? s.sessions : {};
  // Boxes the last shell-turn check found outdated, so a box that stays outdated is named only once.
  const outdatedSeen = s && Array.isArray(s.outdatedSeen) ? s.outdatedSeen.filter(x => typeof x === 'string') : [];
  return { turn: s && Number.isInteger(s.turn) ? s.turn : 0, sessions, outdatedSeen };
}

function writeState(file, state) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(state));
    renameSync(tmp, file);
  } catch {
    try { rmSync(tmp, { force: true }); } catch { /* ignore */ }
  }
}

function acquireLock(lock) {
  const deadline = Date.now() + 500;
  for (;;) {
    try { closeSync(openSync(lock, 'wx')); return true; } catch (e) {
      if (!e || e.code !== 'EEXIST') return false;
      try { if (Date.now() - statSync(lock).mtimeMs > 5000) { rmSync(lock, { force: true }); continue; } } catch { /* raced */ }
    }
    if (Date.now() >= deadline) return false;
    sleep(10);
  }
}

// Runs fn(state) under the state lock; fn returns the new state to persist (or null).
// If the lock cannot be taken, fn still runs on a best-effort read.
function withState(localDir, fn) {
  const file = join(localDir, 'state.json');
  const lock = join(localDir, 'state.lock');
  const locked = acquireLock(lock);
  try {
    const next = fn(readState(file));
    if (next) writeState(file, next);
  } finally {
    if (locked) try { rmSync(lock, { force: true }); } catch { /* ignore */ }
  }
}

function append(localDir, event) {
  const file = join(localDir, 'events.jsonl');
  try {
    if (statSync(file).size > MAX_EVENTS_BYTES) renameSync(file, join(localDir, 'events.1.jsonl'));
  } catch { /* no file yet */ }
  appendFileSync(file, JSON.stringify({ v: 1, ...event, at: new Date().toISOString() }) + '\n');
}

// Editors such as VS Code prepend notes like <ide_opened_file>...</ide_opened_file> to the prompt; keep only what the user typed.
function userPrompt(text) {
  return text.replace(/<(ide_[a-z_]+)>[\s\S]*?<\/\1>/g, '').trim();
}

function toRelative(root, p) {
  // On win32, relative() already compares case-insensitively and keeps the casing of the target path.
  const rel = relative(root, resolve(root, p));
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return null;
  const posix = rel.split(sep).join('/');
  const check = WIN ? posix.toLowerCase() : posix;
  if (check === '.codemap' || check.startsWith('.codemap/')) return null;
  return posix;
}

// Only boxes whose description the AI wrote may be refreshed; skip any box file that cannot be read.
function aiDescribed(root, id) {
  const box = readJson(join(root, '.codemap', 'boxes', `${id}.json`));
  return !!box && typeof box === 'object' && !!box.description && box.description.setBy === 'ai';
}

// The files this turn edited with file tools, and whether it ran shell commands (which may change files unseen).
function turnActivity(localDir, session, turn) {
  const paths = new Set();
  let ranShell = false;
  let text = '';
  try { text = readFileSync(join(localDir, 'events.jsonl'), 'utf8'); } catch { return { paths: [], ranShell }; }
  for (const line of text.split('\n')) {
    if (!line) continue;
    try {
      const e = JSON.parse(line);
      if (e.session !== session || e.turn !== turn) continue;
      if (e.type === 'edit' && typeof e.path === 'string') paths.add(e.path);
      if (e.type === 'bash') ranShell = true;
    } catch { /* skip */ }
  }
  return { paths: [...paths], ranShell };
}

function main() {
  const mode = process.argv[2];
  let input;
  try { input = JSON.parse(readFileSync(0, 'utf8')); } catch { return; }
  if (!input || typeof input !== 'object') return;
  const root = findRoot(typeof input.cwd === 'string' && input.cwd ? input.cwd : process.cwd());
  if (!root) return;
  const localDir = join(root, '.codemap', '.local');
  mkdirSync(localDir, { recursive: true });
  const session = String(input.session_id ?? '');

  if (mode === 'prompt') {
    let turn = 0;
    withState(localDir, state => {
      turn = state.turn + 1;
      state.sessions[session] = turn;
      const next = { turn, sessions: state.sessions };
      if (state.outdatedSeen.length > 0) next.outdatedSeen = state.outdatedSeen;
      return next;
    });
    append(localDir, { type: 'turn-start', session, turn, prompt: userPrompt(String(input.prompt ?? '')).slice(0, MAX_PROMPT_CHARS) });
    return;
  }

  const turn = readState(join(localDir, 'state.json')).sessions[session] ?? 0;

  if (mode === 'tool') {
    const name = String(input.tool_name ?? '');
    const ti = input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {};
    if (SHELL_TOOLS.has(name)) {
      const ev = { type: 'bash', session, turn };
      if (typeof input.duration_ms === 'number') ev.durationMs = input.duration_ms;
      append(localDir, ev);
      return;
    }
    const raw = ti.file_path ?? ti.notebook_path;
    if (typeof raw !== 'string' || !raw) return;
    const path = toRelative(root, raw);
    if (!path) return;
    append(localDir, { type: 'edit', session, turn, tool: name, path });
    return;
  }

  if (mode === 'stop') {
    append(localDir, { type: 'turn-end', session, turn, message: String(input.last_assistant_message ?? '').slice(0, MAX_MESSAGE_CHARS) });
    const settings = readJson(join(root, '.codemap', 'settings.json'));
    if (!settings || settings.refreshDescriptionsAfterTurn !== true) return;
    // A follow-up turn started by an earlier block never blocks again; it only updates the outdated list below.
    const followUp = input.stop_hook_active === true;
    const { paths, ranShell } = turnActivity(localDir, session, turn);
    if (paths.length === 0 && !ranShell) return;
    const cli = join(dirname(fileURLToPath(import.meta.url)), 'zoomout.mjs');
    const zoomout = (args) => JSON.parse(execFileSync(process.execPath, [cli, ...args], {
      cwd: root, timeout: 12000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }));
    const found = new Set();
    if (!followUp && paths.length > 0) {
      for (const v of Object.values(zoomout(['owners', '--json', ...paths]))) if (typeof v === 'string') found.add(v);
    }
    if (ranShell) {
      // Shell commands leave no per-file events, so compare file contents instead: name boxes newly outdated.
      let outdated = null;
      try {
        const report = zoomout(['status', '--json']);
        if (Array.isArray(report.outdated)) outdated = report.outdated.filter(x => typeof x === 'string');
      } catch { /* leave the shell side out */ }
      if (outdated) {
        withState(localDir, state => {
          const seen = new Set(state.outdatedSeen);
          if (!followUp) for (const id of outdated) if (!seen.has(id)) found.add(id);
          return { ...state, outdatedSeen: outdated };
        });
      }
    }
    if (followUp) return;
    const ids = [...found].sort().filter(id => aiDescribed(root, id));
    if (ids.length === 0) return;
    process.stdout.write(JSON.stringify({
      decision: 'block',
      reason: `Zoomout: update the one-line descriptions of these map boxes to match the code you just changed: ${ids.join(', ')}. Use the zoomout map skill's refresh steps, change only AI-set descriptions, then stop.`,
    }));
  }
}

try { main(); } catch { /* hooks never fail */ }
process.exitCode = 0;
