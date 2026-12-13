import { describe, expect, it } from 'vitest';
import { NODE_H, NODE_W, layoutGraph, layoutKey, layoutView } from '../webview/layout.js';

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
  it('routes edges around boxes and keeps labels clear of boxes and of each other', async () => {
    // The top level of Zoomout's own map: two "AI's guess" edges skip the Core Engine row.
    const nodes = ['plugin', 'vscode', 'core', 'files'];
    const routed = [
      { id: 'p-c', from: 'plugin', to: 'core' },
      { id: 'v-c', from: 'vscode', to: 'core' },
      { id: 'p-f', from: 'plugin', to: 'files', label: "AI's guess" },
      { id: 'v-f', from: 'vscode', to: 'files', label: "AI's guess" },
      { id: 'c-f', from: 'core', to: 'files', label: "AI's guess" },
    ];
    const g = await layoutGraph(nodes, routed);
    const box = (id: string) => ({ x: g.nodes[id]!.x, y: g.nodes[id]!.y, w: NODE_W, h: NODE_H });
    type R = { x: number; y: number; w: number; h: number };
    const overlaps = (a: R, b: R) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const inside = (p: { x: number; y: number }, r: R) => p.x > r.x + 1 && p.x < r.x + r.w - 1 && p.y > r.y + 1 && p.y < r.y + r.h - 1;

    const labels: R[] = [];
    for (const e of routed) {
      const route = g.edges[e.id]!;
      expect(route.points.length).toBeGreaterThanOrEqual(2);
      // Sample every segment: no point may fall inside a box other than the edge's own two.
      for (let i = 1; i < route.points.length; i++) {
        const a = route.points[i - 1]!, b = route.points[i]!;
        for (let s = 0; s <= 20; s++) {
          const p = { x: a.x + ((b.x - a.x) * s) / 20, y: a.y + ((b.y - a.y) * s) / 20 };
          for (const n of nodes) if (n !== e.from && n !== e.to) expect(inside(p, box(n)), `${e.id} crosses ${n}`).toBe(false);
        }
      }
      if (e.label) {
        const l = route.label!;
        const r = { x: l.x, y: l.y, w: l.width, h: l.height };
        for (const n of nodes) expect(overlaps(r, box(n)), `label of ${e.id} overlaps ${n}`).toBe(false);
        for (const other of labels) expect(overlaps(r, other), `label of ${e.id} overlaps another label`).toBe(false);
        labels.push(r);
      } else {
        expect(route.label).toBeUndefined();
      }
    }
  });
  it('routes the same way for the same graph in any input order', async () => {
    const routed = edges.map((e, i) => ({ ...e, id: `e${i}`, label: i % 2 ? 'x' : undefined }));
    expect(await layoutGraph([...ids].reverse(), [...routed].reverse())).toEqual(await layoutGraph(ids, routed));
  });
  it('lays out 7 nodes and 6 edges in under 2 s', async () => {
    const t = Date.now();
    await layoutView(ids, edges);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
