import { useState } from 'react';
import type { ViewNode } from '@zoomout/core';
import type { NodeDeco } from '../src/protocol.js';
import type { Post } from './App.js';
import { Marks } from './Marks.js';
import { MAX_NAME_CHARS } from '../../../core/src/limits.js';

/**
 * The inside of a box card. The card is a fixed 220 x 96 (the size ELK lays out), so every line is
 * one line high: the change note sits above the chips, and the chips are cut with an ellipsis,
 * the Remove button first so it is never the one cut.
 */
export function CardBody({ node, deco, ghost, readOnly = false, post }: {
  node: ViewNode; deco: NodeDeco | null; ghost: boolean;
  /** The box is not saved anywhere, so it cannot be renamed. */
  readOnly?: boolean; post: Post;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(node.label);
  const stop = (e: { stopPropagation(): void }): void => e.stopPropagation();

  const save = (): void => {
    const name = draft.trim().slice(0, MAX_NAME_CHARS);
    setEditing(false);
    if (name !== '' && name !== node.label) post({ type: 'rename', id: node.id, name });
  };

  return (
    <>
      <div className="card-title">
        {editing ? (
          <input autoFocus className="nodrag" value={draft} maxLength={MAX_NAME_CHARS}
            onChange={(e) => setDraft(e.target.value)} onClick={stop} onDoubleClick={stop}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); else if (e.key === 'Escape') setEditing(false); }}
            onBlur={() => setEditing(false)} />
        ) : (
          <>
            <span className="label">{node.label}</span>
            {!ghost && !readOnly && node.kind !== 'project' && (
              <button className="icon" title="Rename" aria-label="Rename"
                onClick={(e) => { stop(e); setDraft(node.label); setEditing(true); }}>✎</button>
            )}
          </>
        )}
        <Marks deco={deco} />
      </div>
      <div className="desc">{node.description}</div>
      <div className="meta">
        {node.fileCount} files
        {node.kind !== 'project' && (
          <> · <button className="link" onClick={(e) => { stop(e); post({ type: 'tests', id: node.id }); }}>{node.testCount} tests</button></>
        )}
      </div>
      {deco?.note && <div className="note-line" title={deco.note}>{deco.note}</div>}
      <div className="chips">
        {node.flags.includes('empty-user-box') && (
          <button className="chip" onClick={(e) => { stop(e); post({ type: 'remove', id: node.id }); }}>Remove this box?</button>
        )}
        {node.flags.includes('needs-regrouping') && <span className="chip">needs regrouping</span>}
        {deco?.outdated && <span className="chip">outdated description</span>}
        {deco && deco.changesInside > 0 && <span className="chip">{deco.changesInside} changes inside</span>}
      </div>
    </>
  );
}
