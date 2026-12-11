import { useState } from 'react';
import type { ViewNode } from '@zoomout/core';
import type { NodeDeco, TurnSummary } from '../src/protocol.js';
import type { Post } from './App.js';

interface Props {
  node: ViewNode | null; deco: NodeDeco | null;
  turns: TurnSummary[]; selectedTurn: number | null; post: Post;
}

export function Sidebar({ node, deco, turns, selectedTurn, post }: Props) {
  const [tab, setTab] = useState<'details' | 'turns'>('details');
  return (
    <aside className="sidebar">
      <div className="tabs">
        <button className={tab === 'details' ? 'on' : ''} onClick={() => setTab('details')}>Details</button>
        <button className={tab === 'turns' ? 'on' : ''} onClick={() => setTab('turns')}>Turns</button>
      </div>
      {tab === 'details' ? <Details node={node} deco={deco} post={post} /> : (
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

function Details({ node, deco, post }: { node: ViewNode | null; deco: NodeDeco | null; post: Post }) {
  if (!node) return <div className="hint">Select a box to see its details.</div>;
  return (
    <div className="details">
      <h3>{node.label}</h3>
      <p>{node.description}</p>
      {deco?.note && <p className="note">{deco.note}</p>}
      <div className="buttons">
        <button onClick={() => post({ type: 'open', id: node.id })}>Open</button>
        <button onClick={() => post({ type: 'askAi', id: node.id })}>Ask AI</button>
        {deco?.badge && <button onClick={() => post({ type: 'diff', id: node.id })}>Show diff</button>}
        <button onClick={() => post({ type: 'tests', id: node.id })}>Show tests</button>
      </div>
    </div>
  );
}
