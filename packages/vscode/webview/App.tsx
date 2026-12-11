import { useEffect, useMemo, useState } from 'react';
import type { PanelState, WebviewMessage } from '../src/protocol.js';
import { FileList, FileView } from './FileList.js';
import { MapCanvas } from './MapCanvas.js';
import { Sidebar } from './Sidebar.js';

export type Post = (msg: WebviewMessage) => void;

export function App({ state, post }: { state: PanelState | null; post: Post }) {
  const [selected, setSelected] = useState<string | null>(null);
  const viewId = state?.view?.boxId ?? null;
  useEffect(() => setSelected(null), [viewId]);

  const nodes = state?.view?.nodes ?? [];
  const graphNodes = useMemo(() => nodes.filter((n) => n.kind !== 'file'), [nodes]);
  const fileNodes = useMemo(() => nodes.filter((n) => n.kind === 'file'), [nodes]);

  if (!state || state.status === 'loading') return <div className="notice">Reading the code…</div>;
  if (state.status === 'empty') return <div className="notice">Run `/zoomout:map` in AI to build it.</div>;

  const keepDisabled = state.turns.length === 0 && state.outsideCount === 0;
  const changes = state.turns.length + state.outsideCount;
  const selectedNode = nodes.find((n) => n.id === selected) ?? null;

  return (
    <div className="app">
      {state.problems.length > 0 && (
        <div className="problems">
          Some map files could not be read:
          <ul>{state.problems.map((p) => <li key={p.file}>{p.file}: {p.message}</li>)}</ul>
        </div>
      )}
      <header className="header">
        <nav className="crumbs">
          {state.crumbs.map((c, i) => (
            <span key={c.id}>
              {i > 0 && <span className="sep"> › </span>}
              <button className="link" onClick={() => post({ type: 'crumb', id: c.id })}>{c.label}</button>
            </span>
          ))}
        </nav>
        <select
          value={state.selectedTurn ?? ''}
          onChange={(e) => post({ type: 'selectTurn', turn: e.target.value === '' ? null : Number(e.target.value) })}
        >
          <option value="">All turns</option>
          {state.turns.map((t) => <option key={t.turn} value={t.turn}>Turn {t.turn}</option>)}
        </select>
        <button disabled={keepDisabled} onClick={() => post({ type: 'keep' })}>Keep ({changes})</button>
      </header>
      <div className="body">
        <main className="main">
          {state.file ? (
            <FileView file={state.file} deco={state.fileDeco} post={post} />
          ) : state.view && graphNodes.length === 0 && fileNodes.length > 0 ? (
            <FileList files={fileNodes} post={post} />
          ) : state.view ? (
            <>
              <MapCanvas view={state.view} deco={state.deco} graphNodes={graphNodes}
                selected={selected} onSelect={setSelected} post={post} />
              {fileNodes.length > 0 && <FileList files={fileNodes} post={post} strip />}
            </>
          ) : null}
        </main>
        <Sidebar node={selectedNode} deco={selectedNode ? state.deco?.nodes[selectedNode.id] ?? null : null}
          turns={state.turns} selectedTurn={state.selectedTurn} post={post} />
      </div>
    </div>
  );
}
