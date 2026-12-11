import { describe, expect, it } from 'vitest';
import type { Box } from '@zoomout/core';
import { promptText } from '../src/prompt.js';

const box: Box = {
  id: 'api', parent: 'backend', kind: 'module',
  name: { value: 'API', setBy: 'ai' }, description: { value: 'the HTTP routes', setBy: 'ai' },
  files: [], inferredEdges: [],
};

describe('promptText', () => {
  it('lists a two-file box', () => {
    expect(promptText(box, ['a/b.py', 'a/c.py'])).toBe('Box "API": the HTTP routes\nFiles:\n@a/b.py\n@a/c.py');
  });
  it('caps at 50 files and counts the rest', () => {
    const files = Array.from({ length: 53 }, (_, i) => `f${i}.py`);
    const lines = promptText(box, files).split('\n');
    expect(lines).toHaveLength(2 + 50 + 1);
    expect(lines[51]).toBe('@f49.py');
    expect(lines[52]).toBe('+3 more files');
  });
  it('has no overflow line at exactly 50', () => {
    const files = Array.from({ length: 50 }, (_, i) => `f${i}.py`);
    expect(promptText(box, files).split('\n')).toHaveLength(52);
  });
});
