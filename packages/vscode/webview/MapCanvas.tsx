import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background, BaseEdge, Handle, MarkerType, Position, ReactFlow, getBezierPath,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react';
import type { View, ViewEdge, ViewNode } from '@zoomout/core';
import { edgeKey, type NodeDeco, type ViewDecorations } from '../src/protocol.js';
import type { Post } from './App.js';
import { CardBody } from './Card.js';
import { NODE_H, NODE_W, layoutGraph, layoutKey, type Layout, type Route } from './layout.js';

interface CardData extends Record<string, unknown> { node: ViewNode; deco: NodeDeco | null; ghost: boolean; selected: boolean; readOnly: boolean }
const PostCtx = createContext<Post>(() => undefined);

function NodeCard({ data }: NodeProps<Node<CardData>>) {
  const post = useContext(PostCtx);
  const { node, deco, ghost, selected, readOnly } = data;
  return (
    <div className={`card${selected ? ' selected' : ''}${ghost ? ' ghost' : ''}`} style={{ width: NODE_W, height: NODE_H }}>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <CardBody node={node} deco={deco} ghost={ghost} readOnly={readOnly} post={post} />
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { card: NodeCard };

interface RouteData extends Record<string, unknown> { route?: Route }

/** Draws an edge along the route the layout gave it, with its label where the layout reserved room. */
function RoutedEdge({ data, label, style, markerEnd, sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition }: EdgeProps<Edge<RouteData>>) {
  const route = data?.route;
  if (!route) {
    const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
    return <BaseEdge path={path} label={label} labelX={labelX} labelY={labelY} style={style} markerEnd={markerEnd} />;
  }
  const path = route.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const l = route.label;
  return (
    <BaseEdge path={path} style={style} markerEnd={markerEnd} label={l ? label : undefined}
      labelX={l ? l.x + l.width / 2 : undefined} labelY={l ? l.y + l.height / 2 : undefined} />
  );
}

const edgeTypes = { routed: RoutedEdge };
const edgeId = (e: ViewEdge, removed: boolean): string => `${removed ? 'x:' : ''}${edgeKey(e)}`;
const edgeLabel = (e: ViewEdge): string | undefined => (e.kind === 'inferred' ? "AI's guess" : undefined);

function toEdge(e: ViewEdge, added: Set<string>, removed: boolean, route: Route | undefined): Edge<RouteData> {
  const key = edgeKey(e);
  const color = removed ? 'var(--vscode-gitDecoration-deletedResourceForeground)'
    : added.has(key) ? 'var(--vscode-gitDecoration-addedResourceForeground)'
    : e.kind === 'inferred' ? 'var(--vscode-descriptionForeground)' : 'var(--vscode-foreground)';
  const dashed = removed || added.has(key) || e.kind === 'inferred';
  return {
    id: edgeId(e, removed), type: 'routed', source: e.from, target: e.to, data: { route },
    label: edgeLabel(e),
    style: { stroke: color, strokeDasharray: dashed ? '6 4' : undefined },
    markerEnd: e.kind === 'call' ? { type: MarkerType.ArrowClosed, color } : undefined,
  };
}

interface Props {
  view: View; deco: ViewDecorations | null; graphNodes: ViewNode[];
  selected: string | null; onSelect: (id: string | null) => void; post: Post; readOnly: boolean;
}

export function MapCanvas({ view, deco, graphNodes, selected, onSelect, post, readOnly }: Props) {
  // Removed files are listed with the other files (FileList); only box ghosts are drawn here.
  const ghosts = useMemo(() => (deco?.ghosts ?? []).filter((n) => n.kind !== 'file'), [deco]);
  const removedEdges = deco?.removedEdges ?? [];
  const added = useMemo(() => new Set(deco?.addedEdges ?? []), [deco]);
  const all = useMemo(() => [...graphNodes, ...ghosts], [graphNodes, ghosts]);
  // Each edge is laid out under the id and label it is drawn with, so its route and label room match.
  const layoutEdges = useMemo(() => [
    ...view.edges.map((e) => ({ from: e.from, to: e.to, id: edgeId(e, false), label: edgeLabel(e) })),
    ...removedEdges.map((e) => ({ from: e.from, to: e.to, id: edgeId(e, true), label: edgeLabel(e) })),
  ], [view.edges, removedEdges]);

  const key = layoutKey(all.map((n) => n.id), layoutEdges);
  const [positions, setPositions] = useState<{ key: string; pos: Layout } | null>(null);
  const latest = useRef(key);
  latest.current = key;
  useEffect(() => {
    void layoutGraph(all.map((n) => n.id), layoutEdges).then((pos) => {
      if (latest.current === key) setPositions({ key, pos });
    });
    // Re-run only when the graph shape changes, so a badge or text change never moves a box.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const nodes: Node<CardData>[] = useMemo(() => all.map((n) => ({
    id: n.id, type: 'card', position: positions?.pos.nodes[n.id] ?? { x: 0, y: 0 },
    data: { node: n, deco: deco?.nodes[n.id] ?? null, ghost: ghosts.includes(n), selected: n.id === selected, readOnly },
    draggable: false,
  })), [all, positions, deco, ghosts, selected, readOnly]);
  const edges = useMemo(() => {
    const route = (e: ViewEdge, removed: boolean): Route | undefined => positions?.pos.edges[edgeId(e, removed)];
    return [...view.edges.map((e) => toEdge(e, added, false, route(e, false))),
      ...removedEdges.map((e) => toEdge(e, added, true, route(e, true)))];
  }, [view.edges, removedEdges, added, positions]);

  const hasInferred = view.edges.some((e) => e.kind === 'inferred');
  if (!positions) return <div className="canvas" />;
  return (
    <div className="canvas">
      <PostCtx.Provider value={post}>
        <ReactFlow key={positions.key} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} fitView
          nodesDraggable={false} nodesConnectable={false} proOptions={{ hideAttribution: true }}
          onNodeClick={(_, n) => onSelect(n.id)} onPaneClick={() => onSelect(null)}
          onNodeDoubleClick={(_, n) => post({ type: 'open', id: n.id })}>
          <Background />
        </ReactFlow>
      </PostCtx.Provider>
      {hasInferred && <div className="legend">- - - AI's guess</div>}
    </div>
  );
}
