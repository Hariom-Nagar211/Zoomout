import { describe, expect, it } from 'vitest';
import { layoutKey, layoutView } from '../webview/layout.js';

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const edges = [
  { from: 'a', to: 'b' }, { from: 'a', to: 'c' }, { from: 'b', to: 'd' },
  { from: 'c', to: 'd' }, { from: 'd', to: 'e' }, { from: 'd', to: 'f' },
];

describe('layout', () => {
  it('gives identical positions for the same input', async () => {
    expect(await layoutView(ids, edges)).toEqual(await layoutView(ids, edges));
  });
  it('gives identical positions regardless of input order', async () => {
    expect(await layoutView([...ids].reverse(), [...edges].reverse())).toEqual(await layoutView(ids, edges));
  });
  it('layoutKey ignores order', () => {
    expect(layoutKey([...ids].reverse(), [...edges].reverse())).toBe(layoutKey(ids, edges));
    expect(layoutKey(ids, edges)).not.toBe(layoutKey(ids.slice(1), edges));
  });
  it('never overlaps 220 x 96 boxes', async () => {
    const pos = await layoutView(ids, edges);
    const list = ids.map((i) => pos[i]!);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!, b = list[j]!;
        const apart = Math.abs(a.x - b.x) >= 220 || Math.abs(a.y - b.y) >= 96;
        expect(apart).toBe(true);
      }
    }
  });
  it('lays out 7 nodes and 6 edges in under 2 s', async () => {
    const t = Date.now();
    await layoutView(ids, edges);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
