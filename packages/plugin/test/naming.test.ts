import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../..', import.meta.url));
// Forbidden names are built by concatenation so this file stays clean.
const FORBIDDEN = [new RegExp('cl' + 'aude', 'i'), new RegExp('anth' + 'ropic', 'i')];
// The host-required exceptions, also built by concatenation.
const MANIFEST_DIR = '.cl' + 'aude-plugin';
const ROOT_VAR = '${CL' + 'AUDE_PLUGIN_ROOT}';
const ROOT_VAR_FILES = [/^packages\/plugin\/hooks\/hooks\.json$/, /^packages\/plugin\/skills\/[^/]+\/SKILL\.md$/];

const git = (args: string[]): string =>
  execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const hit = (s: string): boolean => FORBIDDEN.some(re => re.test(s));

describe('naming guard', () => {
  it('tracked file paths and contents never name the vendor or tool', () => {
    const files = git(['ls-files', '-z']).split('\0').filter(Boolean);
    const bad: string[] = [];
    for (const f of files) {
      if (hit(f.split(MANIFEST_DIR).join(''))) bad.push(`${f}: path`);
      if (f.endsWith('.wasm')) continue;
      const buf = readFileSync(join(REPO, f));
      if (buf.includes(0)) continue;
      const allowRoot = ROOT_VAR_FILES.some(re => re.test(f));
      buf.toString('utf8').split(/\r?\n/).forEach((line, i) => {
        const text = allowRoot ? line.split(ROOT_VAR).join('') : line;
        if (hit(text)) bad.push(`${f}:${i + 1}`);
      });
    }
    expect(bad, `forbidden names found:\n${bad.join('\n')}`).toEqual([]);
  });

  it('commit messages never name the vendor or tool', () => {
    const bad = git(['log', '--format=%H%x00%B%x01']).split('\x01').map(s => s.trim()).filter(Boolean)
      .filter(entry => hit(entry.split('\0')[1] ?? '')).map(entry => entry.split('\0')[0]);
    expect(bad, `commits with forbidden names:\n${bad.join('\n')}`).toEqual([]);
  });
});
