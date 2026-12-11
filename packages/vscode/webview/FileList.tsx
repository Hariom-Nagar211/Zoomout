import type { FileView as FileViewData, ViewNode } from '@zoomout/core';
import type { FileDeco } from '../src/protocol.js';
import type { Post } from './App.js';

export function FileList({ files, post, strip }: { files: ViewNode[]; post: Post; strip?: boolean }) {
  return (
    <div className={strip ? 'files strip' : 'files grid'}>
      {files.map((f) => (
        <button key={f.id} className="file-box" title={f.id} onClick={() => post({ type: 'open', id: f.id })}>
          {f.label}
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
