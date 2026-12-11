import type { FileView as FileViewData, ViewNode } from '@zoomout/core';
import type { FileDeco, ViewDecorations } from '../src/protocol.js';
import type { Post } from './App.js';
import { Marks } from './Marks.js';

interface ListProps {
  files: ViewNode[]; ghosts: ViewNode[]; deco: ViewDecorations | null;
  selected: string | null; onSelect: (id: string) => void; post: Post; strip?: boolean;
}

/** Files of the open box; removed files show as dashed ghosts that can be selected but not opened. */
export function FileList({ files, ghosts, deco, selected, onSelect, post, strip }: ListProps) {
  const cls = (base: string, id: string): string => `${base}${id === selected ? ' selected' : ''}`;
  return (
    <div className={strip ? 'files strip' : 'files grid'}>
      {files.map((f) => (
        <button key={f.id} className={cls('file-box', f.id)} title={f.id} onClick={() => post({ type: 'open', id: f.id })}>
          <span className="label">{f.label}</span>
          <Marks deco={deco?.nodes[f.id]} />
        </button>
      ))}
      {ghosts.map((f) => (
        <button key={`ghost:${f.id}`} className={cls('file-box ghost', f.id)} title={`${f.id} (removed)`} onClick={() => onSelect(f.id)}>
          <span className="label">{f.label}</span>
          <Marks deco={deco?.nodes[f.id]} />
        </button>
      ))}
    </div>
  );
}

export function FileView({ file, deco, post }: { file: FileViewData; deco: FileDeco | null; post: Post }) {
  const added = new Set(deco?.added ?? []);
  const changed = new Set(deco?.changed ?? []);
  return (
    <div className="file-view">
      <h2>{file.path}</h2>
      <ul className="symbols">
        {file.symbols.map((s) => (
          <li key={`${s.name}:${s.startLine}`}>
            <button className="link" onClick={() => post({ type: 'openSymbol', path: file.path, line: s.startLine })}>
              <span className="kind">{s.kind}</span> {s.name}{' '}
              <span className="lines">lines {s.startLine}-{s.endLine}</span>
            </button>
            {added.has(s.name) && <span className="mark added"> +</span>}
            {changed.has(s.name) && <span className="mark changed"> ~</span>}
          </li>
        ))}
      </ul>
      {file.more > 0 && <div className="more">+{file.more} more</div>}
      {deco && deco.removed.length > 0 && <div className="removed">Removed: {deco.removed.join(', ')}</div>}
    </div>
  );
}
