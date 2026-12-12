import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (f: string): string => readFileSync(fileURLToPath(new URL(`../${f}`, import.meta.url)), 'utf8');
const pkg = JSON.parse(read('package.json'));

describe('extension manifest', () => {
  it('declares the engine and entry point', () => {
    expect(pkg.engines.vscode).toBe('^1.94.0');
    expect(pkg.main).toBe('./dist/extension.cjs');
  });

  it('contributes both commands', () => {
    const cmds = pkg.contributes.commands.map((c: { command: string; title: string }) => [c.command, c.title]);
    expect(cmds).toContainEqual(['zoomout.open', 'Zoomout: Open Map']);
    expect(cmds).toContainEqual(['zoomout.rebuild', 'Zoomout: Rebuild Index']);
  });

  it('activates only where a map exists', () => {
    expect(pkg.activationEvents).toEqual(['workspaceContains:.codemap/boxes']);
  });

  it('leaves the assistant focus command empty by default', () => {
    const setting = pkg.contributes.configuration.properties['zoomout.assistantFocusCommand'];
    expect(setting.type).toBe('string');
    expect(setting.default).toBe('');
  });

  it('packages only the built files', () => {
    const lines = read('.vscodeignore').split(/\r?\n/).map((l) => l.trim());
    for (const dir of ['src/', 'webview/', 'test/']) expect(lines).toContain(dir);
    expect(lines).toContain('!LICENSE');
    expect(lines).toContain('!media/icon.png');
    expect(pkg.license).toBe('MIT');
  });

  it('has the listing fields the Marketplace shows', () => {
    expect(pkg.icon).toBe('media/icon.png');
    expect(read(pkg.icon).length).toBeGreaterThan(0);
    expect(pkg.description.length).toBeGreaterThan(0);
    expect(pkg.categories.length).toBeGreaterThan(0);
    expect(pkg.repository.url).toMatch(/^https:\/\/github\.com\//);
    expect(pkg.scripts.package).toBe('npm run build && vsce package --no-dependencies -o zoomout.vsix');
  });
});
