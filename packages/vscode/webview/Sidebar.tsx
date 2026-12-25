import { useState } from 'react';
import type { ViewNode } from '@zoomout/core';
import type { NodeDeco, TurnSummary } from '../src/protocol.js';
import type { Post } from './App.js';

interface Props {
  node: ViewNode | null; deco: NodeDeco | null;
  /** The node is a removed file: it can show its diff but cannot be opened. */
  ghost?: boolean;
  /** A basic map records no turns. */
  readOnly?: boolean;
  turns: TurnSummary[]; selectedTurn: number | null; post: Post;
}

export function Sidebar({ node, deco, ghost = false, readOnly = false, turns, selectedTurn, post }: Props) {
  const [picked, setTab] = useState<'details' | 'turns'>('details');
  const tab = readOnly ? 'details' : picked;
  return (
    <aside className="sidebar">
      <div className="tabs">
        <button className={tab === 'details' ? 'on' : ''} onClick={() => setTab('details')}>Details</button>
        {!readOnly && <button className={tab === 'turns' ? 'on' : ''} onClick={() => setTab('turns')}>Turns</button>}
      </div>
      {tab === 'details' ? <Details node={node} deco={deco} ghost={ghost} canKeep={selectedTurn === null} post={post} /> : (
        <ul className="turn-list">
          {turns.map((t) => (
            <li key={t.turn}>
              <button className={t.turn === selectedTurn ? 'turn-row on' : 'turn-row'}
                onClick={() => post({ type: 'selectTurn', turn: t.turn })}>
                Turn {t.turn} · {t.prompt.slice(0, 80)} · {t.boxesChanged} boxes changed
              </button>
              {t.turn === selectedTurn && t.message !== '' && <div className="turn-message">{t.message}</div>}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

function Details({ node, deco, ghost, canKeep, post }: {
  node: ViewNode | null; deco: NodeDeco | null; ghost: boolean;
  /** Off while one turn is shown: Keep covers every turn, so it would accept changes that are not on screen. */
  canKeep: boolean; post: Post;
}) {
  if (!node) return <div className="hint">Select a box to see its details.</div>;
  const code = !ghost && node.kind !== 'project';
  return (
    <div className="details">
      <h3>{node.label}{ghost ? ' (removed)' : ''}</h3>
      <p>{node.description}</p>
      {deco?.note && <p className="note">{deco.note}</p>}
      <div className="buttons">
        {!ghost && <button onClick={() => post({ type: 'open', id: node.id })}>Open</button>}
        {code && <button onClick={() => post({ type: 'askAi', id: node.id })}>Ask AI</button>}
        {deco?.badge && <button onClick={() => post({ type: 'diff', id: node.id })}>Show diff</button>}
        {canKeep && (deco?.badge || deco?.outside) && <button onClick={() => post({ type: 'keep', id: node.id })}>Keep</button>}
        {code && <button onClick={() => post({ type: 'tests', id: node.id })}>Show tests</button>}
      </div>
    </div>
  );
}
