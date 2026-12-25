import { describe, expect, it } from 'vitest';
import { shouldReindex } from '../src/changes.js';

describe('shouldReindex', () => {
  it('accepts source files', () => {
    expect(shouldReindex('src/a.ts', 'change', false)).toBe(true);
    expect(shouldReindex('a.py', 'delete', false)).toBe(true);
  });
  it('accepts files in any language', () => {
    expect(shouldReindex('style.css', 'change', false)).toBe(true);
    expect(shouldReindex('package.json', 'delete', false)).toBe(true);
  });
  it('a changed folder is ignored', () => {
    expect(shouldReindex('src', 'change', true)).toBe(false);
  });
  it('rejects ignored folders', () => {
    expect(shouldReindex('.git/HEAD', 'change', false)).toBe(false);
    expect(shouldReindex('.codemap/boxes/x.json', 'change', false)).toBe(false);
    expect(shouldReindex('node_modules/x/y.js', 'change', false)).toBe(false);
  });
  it('accepts directories', () => {
    expect(shouldReindex('newdir', 'create', true)).toBe(true);
  });
  it('accepts a delete with no extension (maybe a folder)', () => {
    expect(shouldReindex('old-folder', 'delete', false)).toBe(true);
  });
});
