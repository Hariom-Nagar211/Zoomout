import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_MESSAGE_CHARS, MAX_PROMPT_CHARS, parseEvents } from '@zoomout/core';

const HOOK = fileURLToPath(new URL('../bin/hook.mjs', import.meta.url));
const CLI = fileURLToPath(new URL('../bin/zoomout.mjs', import.meta.url));
const FIXTURE = fileURLToPath(new URL('../../core/test/fixtures/mini-app', import.meta.url));

let dir: string;
const dirs: string[] = [];
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'zoomout-hook-')));
  dirs.push(dir);
});
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

const mkLocal = (d = dir) => mkdirSync(join(d, '.codemap', '.local'), { recursive: true });
const eventsPath = (d = dir) => join(d, '.codemap', '.local', 'events.jsonl');
const hook = (mode: string, input: unknown, raw?: string) =>
  spawnSync(process.execPath, [HOOK, mode], { input: raw ?? JSON.stringify(input), encoding: 'utf8' });
const lines = (d = dir) => readFileSync(eventsPath(d), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
const base = (over: Record<string, unknown> = {}) => ({ session_id: 'A', cwd: dir, ...over });

describe('hook script', () => {
  it('constants match core', () => {
    const src = readFileSync(HOOK, 'utf8');
    expect(src).toContain(`MAX_PROMPT_CHARS = ${MAX_PROMPT_CHARS}`);
    expect(src).toContain(`MAX_MESSAGE_CHARS = ${MAX_MESSAGE_CHARS}`);
  });

  it('records a full turn that parseEvents accepts, all with turn 1', () => {
    mkLocal();
    const calls: Array<[string, Record<string, unknown>]> = [
      ['prompt', { prompt: 'do it' }],
      ['tool', { tool_name: 'Write', tool_input: { file_path: join(dir, 'src', 'a.ts') } }],
      ['tool', { tool_name: 'Edit', tool_input: { file_path: join(dir, 'src', 'b.ts') } }],
      ['tool', { tool_name: 'Bash', tool_input: { command: 'ls' }, duration_ms: 42 }],
      ['stop', { last_assistant_message: 'done' }],
    ];
    for (const [m, extra] of calls) {
      const r = hook(m, base(extra));
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
    }
    const text = readFileSync(eventsPath(), 'utf8');
    expect(text.endsWith('\n')).toBe(true);
    const { events, bad } = parseEvents(text);
    expect(bad).toBe(0);
    expect(events.map(e => e.type)).toEqual(['turn-start', 'edit', 'edit', 'bash', 'turn-end']);
    expect(events.every(e => e.turn === 1 && e.session === 'A' && e.v === 1)).toBe(true);
    expect(events[1]).toMatchObject({ tool: 'Write', path: 'src/a.ts' });
    expect(events[3]).toMatchObject({ durationMs: 42 });
  });

  it('records a PowerShell command as a shell command', () => {
    mkLocal();
    hook('prompt', base({ prompt: 'go' }));
    hook('tool', base({ tool_name: 'PowerShell', tool_input: { command: 'python -m pytest' }, duration_ms: 7 }));
    const e = lines()[1];
    expect(e).toMatchObject({ type: 'bash', session: 'A', turn: 1, durationMs: 7 });
    expect(parseEvents(readFileSync(eventsPath(), 'utf8')).bad).toBe(0);
  });

  it('notebook_path is used for notebook edits', () => {
    mkLocal();
    hook('tool', base({ tool_name: 'NotebookEdit', tool_input: { notebook_path: join(dir, 'n.ipynb') } }));
    expect(lines()[0]).toMatchObject({ type: 'edit', tool: 'NotebookEdit', path: 'n.ipynb', turn: 0 });
  });

  it('skips paths outside the root and under .codemap', () => {
    mkLocal();
    const outside = join(dir, '..', 'elsewhere', 'x.ts');
    hook('tool', base({ tool_name: 'Write', tool_input: { file_path: outside } }));
    hook('tool', base({ tool_name: 'Write', tool_input: { file_path: join(dir, '.codemap', 'boxes', 'x.json') } }));
    expect(existsSync(eventsPath())).toBe(false);
  });

  it.runIf(process.platform === 'win32')('handles backslash paths with a differently cased drive letter', () => {
    mkLocal();
    const p = join(dir, 'src', 'a.ts');
    const flipped = p[0] === p[0].toUpperCase() ? p[0].toLowerCase() + p.slice(1) : p[0].toUpperCase() + p.slice(1);
    expect(flipped).not.toBe(p);
    hook('tool', base({ tool_name: 'Edit', tool_input: { file_path: flipped.replace(/\//g, '\\') } }));
    expect(lines()[0].path).toBe('src/a.ts');
  });

  it.runIf(process.platform === 'win32')('keeps a path whose lower-case form has a different length', () => {
    mkLocal();
    hook('tool', base({ tool_name: 'Edit', tool_input: { file_path: `${dir}\\src\\\u0130ndex.ts` } }));
    expect(lines()[0].path).toBe('src/\u0130ndex.ts');
  });

  it('does nothing without .codemap', () => {
    const r = hook('prompt', base({ prompt: 'x' }));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(existsSync(join(dir, '.codemap'))).toBe(false);
  });

  it('writes events at the root when cwd is a subfolder', () => {
    mkLocal();
    mkdirSync(join(dir, 'sub', 'deep'), { recursive: true });
    hook('prompt', base({ cwd: join(dir, 'sub', 'deep'), prompt: 'hi' }));
    expect(lines()).toHaveLength(1);
    expect(existsSync(join(dir, 'sub', 'deep', '.codemap'))).toBe(false);
  });

  it('survives garbage and empty stdin', () => {
    mkLocal();
    for (const raw of ['not json', '']) {
      const r = hook('prompt', null, raw);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
    }
    expect(existsSync(eventsPath())).toBe(false);
  });

  it('tracks turns per session', () => {
    mkLocal();
    hook('prompt', base({ session_id: 'A', prompt: 'one' }));
    hook('prompt', base({ session_id: 'B', prompt: 'two' }));
    hook('tool', base({ session_id: 'A', tool_name: 'Write', tool_input: { file_path: join(dir, 'a.ts') } }));
    const ev = lines();
    expect(ev[0].turn).toBe(1);
    expect(ev[1].turn).toBe(2);
    expect(ev[2]).toMatchObject({ type: 'edit', session: 'A', turn: 1 });
    const state = JSON.parse(readFileSync(join(dir, '.codemap', '.local', 'state.json'), 'utf8'));
    expect(state).toEqual({ turn: 2, sessions: { A: 1, B: 2 } });
  });

  it('drops the editor notes VS Code adds to a prompt', () => {
    mkLocal();
    const opened = '<ide_opened_file>The user opened the file d:\\x\\a.py in the IDE. This may or may not be related.</ide_opened_file>';
    const selection = '<ide_selection>The user selected lines 1 to 3:\nfoo()\n</ide_selection>';
    hook('prompt', base({ prompt: `${opened}\n${selection}\nrun the tests` }));
    hook('prompt', base({ prompt: opened }));
    const ev = lines();
    expect(ev[0].prompt).toBe('run the tests');
    expect(ev[1].prompt).toBe('');
  });

  it('truncates prompt and message', () => {
    mkLocal();
    hook('prompt', base({ prompt: 'x'.repeat(3000) }));
    hook('stop', base({ last_assistant_message: 'y'.repeat(5000) }));
    const ev = lines();
    expect(ev[0].prompt).toHaveLength(2000);
    expect(ev[1].message).toHaveLength(4000);
  });

  it('rotates events.jsonl above 5,000,000 bytes', () => {
    mkLocal();
    writeFileSync(eventsPath(), 'a'.repeat(5_000_001));
    writeFileSync(join(dir, '.codemap', '.local', 'events.1.jsonl'), 'old');
    hook('prompt', base({ prompt: 'x' }));
    expect(statSync(join(dir, '.codemap', '.local', 'events.1.jsonl')).size).toBe(5_000_001);
    expect(lines()).toHaveLength(1);
  });

  it('removes a stale lock and still records', () => {
    mkLocal();
    const lock = join(dir, '.codemap', '.local', 'state.lock');
    writeFileSync(lock, '');
    const old = new Date(Date.now() - 60_000);
    utimesSync(lock, old, old);
    hook('prompt', base({ prompt: 'x' }));
    expect(lines()[0].turn).toBe(1);
    expect(existsSync(lock)).toBe(false);
  });

  it('still appends the event when the lock is held', () => {
    mkLocal();
    writeFileSync(join(dir, '.codemap', '.local', 'state.lock'), '');
    hook('prompt', base({ prompt: 'x' }));
    expect(lines()).toHaveLength(1);
  });
});


describe('stop refresh', () => {
  let saveMap: (frontendDescription?: string) => void = () => {};
  const sh = (args: string[], input?: string) => execFileSync(process.execPath, [CLI, ...args], { cwd: dir, input, stdio: ['pipe', 'pipe', 'ignore'] });
  const setup = (refresh: boolean) => {
    cpSync(FIXTURE, dir, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' });
    sh(['export']);
    const f = (v: string) => ({ value: v, setBy: 'ai' });
    const box = (id: string, parent: string | null, kind: string, pats: string[]) => ({
      id, parent, kind, name: f(id), description: f(`the ${id}`), files: pats.map(p => ({ pattern: p, setBy: 'ai' })), inferredEdges: [],
    });
    mkdirSync(join(dir, '.codemap', '.local'), { recursive: true });
    saveMap = (frontendDescription = 'the frontend') => {
      const frontend = box('frontend', 'app', 'area', ['frontend/**']);
      frontend.description = f(frontendDescription);
      writeFileSync(join(dir, '.codemap', '.local', 'proposal.json'), JSON.stringify({ boxes: [
        box('app', null, 'app', []), frontend, box('backend', 'app', 'area', ['backend/**']),
        box('api', 'backend', 'module', ['backend/routers/**']), box('data', 'backend', 'module', ['backend/services/**', 'backend/core/db.py']),
      ] }));
      sh(['apply']);
    };
    saveMap();
    writeFileSync(join(dir, '.codemap', 'settings.json'), JSON.stringify({ refreshDescriptionsAfterTurn: refresh }));
  };
  const turn = (...files: string[][]) => {
    hook('prompt', base({ prompt: 'go' }));
    for (const parts of files.length ? files : [['backend', 'routers', 'items.py']]) {
      hook('tool', base({ tool_name: 'Edit', tool_input: { file_path: join(dir, ...parts) } }));
    }
  };
  const userDescription = (id: string) => {
    const p = join(dir, '.codemap', 'boxes', `${id}.json`);
    const b = JSON.parse(readFileSync(p, 'utf8'));
    b.description = { value: 'my words', setBy: 'user' };
    writeFileSync(p, JSON.stringify(b, null, 2));
  };

  it('setting off prints nothing', () => {
    setup(false); turn();
    const r = hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
    expect(r.stdout).toBe('');
    expect(r.status).toBe(0);
  });

  it('setting on with edits blocks naming the box', () => {
    setup(true); turn();
    const r = hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({
      decision: 'block',
      reason: 'Zoomout: update the one-line descriptions of these map boxes to match the code you just changed: api. Use the zoomout map skill\'s refresh steps, change only AI-set descriptions, then stop.',
    });
  });

  it('stop_hook_active true prints nothing', () => {
    setup(true); turn();
    const r = hook('stop', base({ stop_hook_active: true, last_assistant_message: 'ok' }));
    expect(r.stdout).toBe('');
  });

  it('names only boxes whose description is AI-set', () => {
    setup(true);
    userDescription('api');
    turn(['backend', 'routers', 'items.py'], ['backend', 'services', 'items.py']);
    const r = hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).reason).toContain('you just changed: data. Use');
  });

  it('prints nothing when every touched box has a user-set description', () => {
    setup(true);
    userDescription('api');
    turn();
    const r = hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  const shellTurn = (...files: string[][]) => {
    hook('prompt', base({ prompt: 'go' }));
    hook('tool', base({ tool_name: 'Bash', tool_input: { command: 'python fix.py' }, duration_ms: 5 }));
    for (const parts of files) appendFileSync(join(dir, ...parts), '\n// changed by a script\n');
  };
  const stop = () => hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
  const reasonFor = (ids: string) =>
    `Zoomout: update the one-line descriptions of these map boxes to match the code you just changed: ${ids}. Use the zoomout map skill's refresh steps, change only AI-set descriptions, then stop.`;

  it('a turn that changed files through a shell command names the outdated box', () => {
    setup(true);
    shellTurn(['frontend', 'lib', 'format.ts'], ['frontend', 'lib', 'api.ts']);
    const r = stop();
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ decision: 'block', reason: reasonFor('frontend') });
  });

  it('names a box that is still outdated only once', () => {
    setup(true);
    shellTurn(['frontend', 'lib', 'format.ts'], ['frontend', 'lib', 'api.ts']);
    expect(JSON.parse(stop().stdout).reason).toBe(reasonFor('frontend'));
    shellTurn();
    expect(stop().stdout).toBe('');
  });

  it('a PowerShell turn that changed files names the outdated box', () => {
    setup(true);
    hook('prompt', base({ prompt: 'go' }));
    hook('tool', base({ tool_name: 'PowerShell', tool_input: { command: 'python fix.py' } }));
    for (const f of ['format.ts', 'api.ts']) appendFileSync(join(dir, 'frontend', 'lib', f), '\n// changed\n');
    expect(JSON.parse(stop().stdout).reason).toBe(reasonFor('frontend'));
  });

  it('names a refreshed box again the next time it goes outdated', () => {
    setup(true);
    shellTurn(['frontend', 'lib', 'format.ts'], ['frontend', 'lib', 'api.ts']);
    expect(JSON.parse(stop().stdout).reason).toBe(reasonFor('frontend'));
    // The follow-up turn the block starts: the AI rewrites the description through apply.
    hook('tool', base({ tool_name: 'Bash', tool_input: { command: 'zoomout apply' } }));
    saveMap('the new frontend');
    expect(hook('stop', base({ stop_hook_active: true, last_assistant_message: 'ok' })).stdout).toBe('');
    shellTurn(['frontend', 'app', 'page.tsx'], ['frontend', 'components', 'ItemCard.tsx']);
    // app's own baseline was never refreshed, so 4 changed files now make it outdated too.
    expect(JSON.parse(stop().stdout).reason).toBe(reasonFor('app, frontend'));
  });

  it('a shell turn that left every box current prints nothing', () => {
    setup(true);
    shellTurn();
    expect(stop().stdout).toBe('');
  });

  it('names boxes from edits and shell changes together', () => {
    setup(true);
    turn();
    hook('tool', base({ tool_name: 'Bash', tool_input: { command: 'python fix.py' } }));
    for (const f of ['format.ts', 'api.ts']) appendFileSync(join(dir, 'frontend', 'lib', f), '\n// changed\n');
    expect(JSON.parse(stop().stdout).reason).toBe(reasonFor('api, frontend'));
  });

  it('no edits in the turn prints nothing', () => {
    setup(true);
    hook('prompt', base({ prompt: 'go' }));
    const r = hook('stop', base({ stop_hook_active: false, last_assistant_message: 'ok' }));
    expect(r.stdout).toBe('');
  });
});
