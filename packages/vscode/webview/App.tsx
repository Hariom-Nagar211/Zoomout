import { useEffect, useMemo, useState } from 'react';
import type { PanelState, WebviewMessage } from '../src/protocol.js';
import { FileList, FileView } from './FileList.js';
import { MapCanvas } from './MapCanvas.js';
import { Notice, PreviewStrip } from './Notice.js';
import { selectedNode } from './select.js';
import { Sidebar } from './Sidebar.js';

export type Post = (msg: WebviewMessage) => void;

/** Shows or hides the side panel (Details / Turns). */
export function PanelToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <button onClick={onToggle}>{open ? 'Hide panel' : 'Show panel'}</button>;
}

interface AppProps {
  state: PanelState | null; post: Post;
  /** Whether the side panel is shown; the host remembers the choice. */
  sidePanel: boolean; onToggleSidePanel: () => void;
}

export function App({ state, post, sidePanel, onToggleSidePanel }: AppProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const viewId = state?.view?.boxId ?? null;
  useEffect(() => setSelected(null), [viewId]);

  // Tests and other files, and the "Project files" box, join the view only while they are highlighted.
  const nodes = useMemo(() => [...(state?.view?.nodes ?? []), ...(state?.deco?.extras ?? [])], [state?.view, state?.deco]);
  const graphNodes = useMemo(() => nodes.filter((n) => n.kind !== 'file'), [nodes]);
  const fileNodes = useMemo(() => nodes.filter((n) => n.kind === 'file'), [nodes]);
  // Removed files are listed with the files; the canvas draws only box ghosts.
  const fileGhosts = useMemo(() => (state?.deco?.ghosts ?? []).filter((n) => n.kind === 'file'), [state?.deco]);

  if (!state) return <Notice status="loading" post={post} />;
  if (state.status !== 'ready') return <Notice status={state.status} post={post} />;

  const keepDisabled = state.turns.length === 0 && state.outsideCount === 0;
  const changes = state.turns.length + state.outsideCount;
  const picked = selectedNode(state.view, state.deco, selected);
  const hasFiles = fileNodes.length > 0 || fileGhosts.length > 0;
  const list = (strip: boolean) => (
    <FileList files={fileNodes} ghosts={fileGhosts} deco={state.deco} selected={selected}
      onSelect={setSelected} post={post} strip={strip} />
  );

  return (
    <div className="app">
      {state.problems.length > 0 && (
        <div className="problems">
          Some map files could not be read:
          <ul>{state.problems.map((p) => <li key={p.file}>{p.file}: {p.message}</li>)}</ul>
        </div>
      )}
      {state.preview && <PreviewStrip post={post} />}
      <header className="header">
        <nav className="crumbs">
          {state.crumbs.map((c, i) => (
            <span key={c.id}>
              {i > 0 && <span className="sep"> › </span>}
              <button className="link" onClick={() => post({ type: 'crumb', id: c.id })}>{c.label}</button>
            </span>
          ))}
        </nav>
        {!state.preview && (
          <>
            <select
              value={state.selectedTurn ?? ''}
              onChange={(e) => post({ type: 'selectTurn', turn: e.target.value === '' ? null : Number(e.target.value) })}
            >
              <option value="">All turns</option>
              {state.turns.map((t) => <option key={t.turn} value={t.turn}>Turn {t.turn}</option>)}
            </select>
            <button disabled={keepDisabled} onClick={() => post({ type: 'keep' })}>Keep ({changes})</button>
          </>
        )}
        <PanelToggle open={sidePanel} onToggle={onToggleSidePanel} />
      </header>
      <div className="body">
        <main className="main">
          {state.file ? (
            <FileView file={state.file} deco={state.fileDeco} post={post} />
          ) : state.view && graphNodes.length === 0 && hasFiles ? (
            list(false)
          ) : state.view ? (
            <>
              <MapCanvas view={state.view} deco={state.deco} graphNodes={graphNodes} readOnly={state.preview}
                selected={selected} onSelect={setSelected} post={post} />
              {hasFiles && list(true)}
            </>
          ) : null}
        </main>
        {sidePanel && (
          <Sidebar node={picked?.node ?? null} deco={picked ? state.deco?.nodes[picked.node.id] ?? null : null}
            ghost={picked?.ghost ?? false} readOnly={state.preview} turns={state.turns} selectedTurn={state.selectedTurn} post={post} />
        )}
      </div>
    </div>
  );
}
