import ElkModule from 'elkjs/lib/elk.bundled.js';
import type { ELK as ElkApi, ELKConstructorArguments } from 'elkjs/lib/elk-api.js';

export const NODE_W = 220;
export const NODE_H = 96;

interface E { from: string; to: string }
export type Positions = Record<string, { x: number; y: number }>;

const sortedIds = (ids: string[]): string[] => [...ids].sort();
const sortedEdges = (edges: E[]): E[] =>
  [...edges].sort((a, b) => `${a.from}|${a.to}`.localeCompare(`${b.from}|${b.to}`));

/** Identical for the same graph shape, whatever the input order; text/badge changes never alter it. */
export function layoutKey(nodeIds: string[], edges: E[]): string {
  return JSON.stringify([sortedIds(nodeIds), sortedEdges(edges).map((e) => `${e.from}|${e.to}`)]);
}

// The package types describe an ES default export, but at runtime the CJS bundle may arrive as either shape.
type ElkCtor = new (args?: ELKConstructorArguments) => ElkApi;
const mod = ElkModule as unknown as ElkCtor | { default: ElkCtor };
const ELK: ElkCtor = 'default' in mod ? mod.default : mod;
const elk = new ELK();

export async function layoutView(nodeIds: string[], edges: E[]): Promise<Positions> {
  const ids = sortedIds(nodeIds);
  const known = new Set(ids);
  const es = sortedEdges(edges).filter((e) => known.has(e.from) && known.has(e.to) && e.from !== e.to);
  const result = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.spacing.nodeNode': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children: ids.map((id) => ({ id, width: NODE_W, height: NODE_H })),
    edges: es.map((e, i) => ({ id: `e${i}`, sources: [e.from], targets: [e.to] })),
  });
  const out: Positions = {};
  for (const c of result.children ?? []) out[c.id] = { x: c.x ?? 0, y: c.y ?? 0 };
  return out;
}
