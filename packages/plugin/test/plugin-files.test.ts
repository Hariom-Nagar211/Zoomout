import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseProposal } from '@zoomout/core';

const PKG = fileURLToPath(new URL('..', import.meta.url));
const REPO = resolve(PKG, '..', '..');
const MANIFEST_DIR = '.cl' + 'aude-plugin';
const CLI_COMMANDS = ['init', 'summary', 'export', 'apply', 'status', 'owners'];
const CLI_FLAGS: Record<string, string[]> = { apply: ['--by-user', '--remove'], status: ['--json'], owners: ['--json'] };
const readJson = (p: string): any => JSON.parse(readFileSync(p, 'utf8'));

describe('plugin manifest', () => {
  it('plugin.json has the required fields', () => {
    const m = readJson(join(PKG, MANIFEST_DIR, 'plugin.json'));
    expect(m.name).toBe('zoomout');
    expect(m.version).toBe('0.1.0');
    expect(typeof m.description).toBe('string');
    expect(m.author).toEqual({ name: 'Hariom Nagar' });
    expect(m.repository).toBe('https://github.com/Hariom-Nagar211/Zoomout');
  });

  it('marketplace.json lists the plugin at a folder holding a manifest', () => {
    const m = readJson(join(REPO, MANIFEST_DIR, 'marketplace.json'));
    expect(m.name).toBe('zoomout');
    expect(m.owner.name).toBe('Hariom-Nagar211');
    expect(m.plugins).toHaveLength(1);
    expect(m.plugins[0].name).toBe('zoomout');
    expect(existsSync(join(resolve(REPO, m.plugins[0].source), MANIFEST_DIR, 'plugin.json'))).toBe(true);
  });
});

describe('hooks', () => {
  const hooks = readJson(join(PKG, 'hooks', 'hooks.json'));
  const modeFor: Record<string, string> = { UserPromptSubmit: 'prompt', PostToolUse: 'tool', Stop: 'stop' };

  it('has a description and exactly the three events', () => {
    expect(typeof hooks.description).toBe('string');
    expect(Object.keys(hooks.hooks).sort()).toEqual(['PostToolUse', 'Stop', 'UserPromptSubmit']);
  });

  it('each command runs bin/hook.mjs with the mode matching its event', () => {
    for (const [event, groups] of Object.entries<any[]>(hooks.hooks)) {
      expect(groups.length).toBeGreaterThan(0);
      for (const g of groups) for (const h of g.hooks) {
        expect(h.type).toBe('command');
        expect(h.command).toContain('bin/hook.mjs');
        expect(h.command.trim().split(/\s+/).pop()).toBe(modeFor[event]);
        expect(h.timeout).toBe(event === 'Stop' ? 30 : 10);
      }
    }
  });

  it('only PostToolUse has a matcher', () => {
    expect(hooks.hooks.PostToolUse[0].matcher).toBe('Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell');
    expect(hooks.hooks.UserPromptSubmit[0].matcher).toBeUndefined();
    expect(hooks.hooks.Stop[0].matcher).toBeUndefined();
  });
});

describe('skills', () => {
  const skillsDir = join(PKG, 'skills');
  it('ships map and regroup', () => {
    expect(readdirSync(skillsDir).sort()).toEqual(['map', 'regroup']);
  });

  for (const name of ['map', 'regroup']) {
    const text = (): string => readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8');
    it(`${name}: frontmatter has name and description`, () => {
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text());
      expect(fm).not.toBeNull();
      expect(fm![1]).toMatch(new RegExp(`^name: ${name}$`, 'm'));
      expect(fm![1]).toMatch(/^description: .+/m);
    });
    it(`${name}: only names real CLI commands and stays short`, () => {
      const t = text();
      const used = [...t.matchAll(/zoomout\.mjs"?\s+([A-Za-z-]+)/g)].map(m => m[1]);
      expect(used.length).toBeGreaterThan(0);
      for (const c of used) expect(CLI_COMMANDS).toContain(c);
      expect(t.split('\n').length).toBeLessThan(120);
      expect(t.toLowerCase()).not.toContain('snapshot');
    });
    it(`${name}: only passes flags the CLI accepts for that command`, () => {
      for (const m of text().matchAll(/zoomout\.mjs"?\s+([A-Za-z-]+)([^`\n]*)/g)) {
        for (const flag of m[2].match(/--[A-Za-z-]+/g) ?? []) expect(CLI_FLAGS[m[1]] ?? []).toContain(flag);
      }
    });
  }

  it('no command in a skill has an unquoted ">" (a shell redirect)', () => {
    for (const name of ['map', 'regroup']) {
      const lines = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8').split('\n');
      for (const [i, line] of lines.entries()) {
        for (const m of line.matchAll(/`([^`]+)`/g)) {
          const span = m[1];
          if (!span.includes('zoomout.mjs') && !span.trimStart().startsWith('--')) continue;
          // <placeholder> stands for a value the assistant fills in; quoted text is safe from the shell.
          const bare = span.replace(/"[^"]*"|'[^']*'/g, '').replace(/<[A-Za-z][A-Za-z0-9-]*>/g, '');
          expect(bare, `${name}/SKILL.md:${i + 1}: ${span}`).not.toMatch(/->|>/);
        }
      }
    }
  });

  it('regroup: removes boxes and edges only with --remove, and relays restored/removed lines', () => {
    const t = readFileSync(join(skillsDir, 'regroup', 'SKILL.md'), 'utf8');
    expect(t).toMatch(/zoomout\.mjs" apply --by-user --remove <old-id>/);
    expect(t).toContain('--remove <from>:<to>');
    expect(t).not.toContain('->');
    expect(t).toMatch(/setBy: "user"[^\n]*target box|target box[^\n]*setBy: "user"/);
    expect(t).toMatch(/Never pass `--remove` for a box or (an )?(edge|arrow) the user did not ask to remove/);
    expect(t).toMatch(/every `restored:` and `removed:` line[^\n]*word for word/);
  });

  it('map: reads proposal.json before writing it', () => {
    const t = readFileSync(join(skillsDir, 'map', 'SKILL.md'), 'utf8');
    expect(t).toMatch(/Read `\.codemap\/\.local\/proposal\.json`[^\n]*then write the full map to it/);
  });

  it('map: the example proposal in the skill is valid', () => {
    const t = readFileSync(join(skillsDir, 'map', 'SKILL.md'), 'utf8');
    const m = /```json\r?\n([\s\S]*?)\r?\n```/.exec(t);
    expect(m).not.toBeNull();
    const { map, issues } = parseProposal(JSON.parse(m![1]));
    expect(issues.filter(i => i.level === 'error')).toEqual([]);
    for (const b of Object.values(map.boxes)) {
      for (const e of b.inferredEdges) {
        expect(Object.keys(map.boxes)).toContain(e.to);
        expect(e.to).not.toBe(b.id);
      }
    }
    expect(Object.values(map.boxes).some(b => b.inferredEdges.length > 0)).toBe(true);
    expect(Object.keys(map.boxes).sort()).toEqual(['app', 'backend', 'database', 'order-api']);
  });
});
