import ElkModule from 'elkjs/lib/elk.bundled.js';
import type { ELK as ElkApi, ELKConstructorArguments, ElkNode } from 'elkjs/lib/elk-api.js';

export const NODE_W = 220;
export const NODE_H = 96;

/** Edge label size reserved in the layout; fits "AI's guess" at the canvas's label font size. */
export const LABEL_W = 64;
export const LABEL_H = 16;

/** `id` names the edge in the result; `label` makes the layout reserve room for a label. */
interface E { from: string; to: string; id?: string; label?: string }
export type Positions = Record<string, { x: number; y: number }>;
export interface Point { x: number; y: number }
/** An edge's path from the source box's border to the target's, and where its label goes (top-left corner). */
export interface Route { points: Point[]; label?: { x: number; y: number; width: number; height: number } }
export interface Layout { nodes: Positions; edges: Record<string, Route> }

const sortedIds = (ids: string[]): string[] => [...ids].sort();
const edgeName = (e: E): string => e.id ?? `${e.from}|${e.to}`;
const sortedEdges = (edges: E[]): E[] => [...edges].sort((a, b) => edgeName(a).localeCompare(edgeName(b)));

/** Identical for the same graph shape, whatever the input order; text/badge changes never alter it. */
export function layoutKey(nodeIds: string[], edges: E[]): string {
  return JSON.stringify([sortedIds(nodeIds), sortedEdges(edges).map((e) => `${edgeName(e)}|${e.label ? 1 : 0}`)]);
}

// The package types describe an ES default export, but at runtime the CJS bundle may arrive as either shape.
type ElkCtor = new (args?: ELKConstructorArguments) => ElkApi;
const mod = ElkModule as unknown as ElkCtor | { default: ElkCtor };
const ELK: ElkCtor = 'default' in mod ? mod.default : mod;
const elk = new ELK();

/**
 * Box positions plus a route for every edge. ELK routes each edge around the boxes it passes and
 * places its label in reserved space, so lines never run through another box and labels never overlap.
 * Edges to unknown boxes and self-loops get no route.
 */
export async function layoutGraph(nodeIds: string[], edges: E[]): Promise<Layout> {
  const ids = sortedIds(nodeIds);
  const known = new Set(ids);
  const es = sortedEdges(edges).filter((e) => known.has(e.from) && known.has(e.to) && e.from !== e.to);
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
    children: ids.map((id) => ({ id, width: NODE_W, height: NODE_H })),
    edges: es.map((e, i) => ({
      id: `e${i}`, sources: [e.from], targets: [e.to],
      labels: e.label ? [{ id: `l${i}`, text: e.label, width: LABEL_W, height: LABEL_H }] : [],
    })),
  };
  const result = await elk.layout(graph);
  const nodes: Positions = {};
  for (const c of result.children ?? []) nodes[c.id] = { x: c.x ?? 0, y: c.y ?? 0 };
  const routes: Record<string, Route> = {};
  for (const r of result.edges ?? []) {
    const e = es[Number(r.id.slice(1))];
    const s = r.sections?.[0];
    if (!e || !s) continue;
    const route: Route = { points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => ({ x: p.x, y: p.y })) };
    const l = r.labels?.[0];
    if (e.label && l) route.label = { x: l.x ?? 0, y: l.y ?? 0, width: l.width ?? LABEL_W, height: l.height ?? LABEL_H };
    routes[edgeName(e)] = route;
  }
  return { nodes, edges: routes };
}

export async function layoutView(nodeIds: string[], edges: E[]): Promise<Positions> {
  return (await layoutGraph(nodeIds, edges)).nodes;
}
