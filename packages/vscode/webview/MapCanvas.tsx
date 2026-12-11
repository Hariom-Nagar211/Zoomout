import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background, Handle, MarkerType, Position, ReactFlow,
  type Edge, type Node, type NodeProps,
} from '@xyflow/react';
import type { View, ViewEdge, ViewNode } from '@zoomout/core';
import { edgeKey, type NodeDeco, type ViewDecorations } from '../src/protocol.js';
import type { Post } from './App.js';
import { NODE_H, NODE_W, layoutKey, layoutView, type Positions } from './layout.js';

interface CardData extends Record<string, unknown> { node: ViewNode; deco: NodeDeco | null; ghost: boolean; selected: boolean }
const PostCtx = createContext<Post>(() => undefined);

function NodeCard({ data }: NodeProps<Node<CardData>>) {
  const post = useContext(PostCtx);
  const { node, deco, ghost, selected } = data;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.label);
  const stop = (e: { stopPropagation(): void }): void => e.stopPropagation();

  const save = (): void => {
    const name = draft.trim().slice(0, 40);
    setEditing(false);
    if (name !== '' && name !== node.label) post({ type: 'rename', id: node.id, name });
  };

  return (
    <div className={`card${selected ? ' selected' : ''}${ghost ? ' ghost' : ''}`} style={{ width: NODE_W, height: NODE_H }}>
      <Handle type="target" position={Position.Top} isConnectable={false} />
      <div className="card-title">
        {editing ? (
          <input autoFocus className="nodrag" value={draft} maxLength={40}
            onChange={(e) => setDraft(e.target.value)} onClick={stop} onDoubleClick={stop}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') setEditing(false); }}
            onBlur={() => setEditing(false)} />
        ) : (
          <>
            <span className="label">{node.label}</span>
            {!ghost && (
              <button className="icon" title="Rename" aria-label="Rename"
                onClick={(e) => { stop(e); setDraft(node.label); setEditing(true); }}>✎</button>
            )}
          </>
        )}
        {deco?.badge && <span className={`badge b${deco.badge === '+' ? 'add' : deco.badge === '-' ? 'del' : 'chg'}`}>
          {deco.badge}{deco.turns.length > 0 ? ` ${deco.turns.join(', ')}` : ''}</span>}
        {deco?.outside && <span className="dot" title="Edited outside AI" />}
      </div>
      <div className="desc">{node.description}</div>
      <div className="meta">
        {node.fileCount} files ·{' '}
        <button className="link" onClick={(e) => { stop(e); post({ type: 'tests', id: node.id }); }}>{node.testCount} tests</button>
      </div>
      <div className="chips">
        {node.flags.includes('needs-regrouping') && <span className="chip">needs regrouping</span>}
        {deco?.outdated && <span className="chip">outdated description</span>}
        {node.flags.includes('empty-user-box') && (
          <button className="chip" onClick={(e) => { stop(e); post({ type: 'remove', id: node.id }); }}>Remove this box?</button>
        )}
        {deco && deco.changesInside > 0 && <span className="chip">{deco.changesInside} changes inside</span>}
      </div>
      {deco?.note && <div className="note-line">{deco.note}</div>}
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { card: NodeCard };

function toEdge(e: ViewEdge, added: Set<string>, removed: boolean): Edge {
  const key = edgeKey(e);
  const color = removed ? 'var(--vscode-gitDecoration-deletedResourceForeground)'
    : added.has(key) ? 'var(--vscode-gitDecoration-addedResourceForeground)'
    : e.kind === 'inferred' ? 'var(--vscode-descriptionForeground)' : 'var(--vscode-foreground)';
  const dashed = removed || added.has(key) || e.kind === 'inferred';
  return {
    id: `${removed ? 'x:' : ''}${key}`, source: e.from, target: e.to,
    label: e.kind === 'inferred' ? "AI's guess" : undefined,
    style: { stroke: color, strokeDasharray: dashed ? '6 4' : undefined },
    markerEnd: e.kind === 'call' ? { type: MarkerType.ArrowClosed, color } : undefined,
  };
}

interface Props {
  view: View; deco: ViewDecorations | null; graphNodes: ViewNode[];
  selected: string | null; onSelect: (id: string | null) => void; post: Post;
}

export function MapCanvas({ view, deco, graphNodes, selected, onSelect, post }: Props) {
  const ghosts = deco?.ghosts ?? [];
  const removedEdges = deco?.removedEdges ?? [];
  const added = useMemo(() => new Set(deco?.addedEdges ?? []), [deco]);
  const all = useMemo(() => [...graphNodes, ...ghosts], [graphNodes, ghosts]);
  const allEdges = useMemo(() => [...view.edges, ...removedEdges], [view.edges, removedEdges]);

  const key = layoutKey(all.map((n) => n.id), allEdges);
  const [positions, setPositions] = useState<{ key: string; pos: Positions } | null>(null);
  const latest = useRef(key);
  latest.current = key;
  useEffect(() => {
    void layoutView(all.map((n) => n.id), allEdges).then((pos) => {
      if (latest.current === key) setPositions({ key, pos });
    });
    // Re-run only when the graph shape changes, so a badge or text change never moves a box.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const nodes: Node<CardData>[] = useMemo(() => all.map((n) => ({
    id: n.id, type: 'card', position: positions?.pos[n.id] ?? { x: 0, y: 0 },
    data: { node: n, deco: deco?.nodes[n.id] ?? null, ghost: ghosts.includes(n), selected: n.id === selected },
    draggable: false,
  })), [all, positions, deco, ghosts, selected]);
  const edges = useMemo(
    () => [...view.edges.map((e) => toEdge(e, added, false)), ...removedEdges.map((e) => toEdge(e, added, true))],
    [view.edges, removedEdges, added]);

  const hasInferred = view.edges.some((e) => e.kind === 'inferred');
  if (!positions) return <div className="canvas" />;
  return (
    <div className="canvas">
      <PostCtx.Provider value={post}>
        <ReactFlow key={positions.key} nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView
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
