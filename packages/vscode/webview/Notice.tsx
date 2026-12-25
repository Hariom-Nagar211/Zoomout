import type { PanelState } from '../src/protocol.js';
import type { Post } from './App.js';

export function SetupButtons({ post }: { post: Post }) {
  return (
    <span className="setup-buttons">
      <button onClick={() => post({ type: 'setup' })}>Set up the plugin</button>
      <button onClick={() => post({ type: 'copyMapCommand' })}>Copy /zoomout:map</button>
    </span>
  );
}

/** Above a map drawn from the folders: what it is, and how to get a full one. */
export function PreviewStrip({ post }: { post: Post }) {
  return (
    <div className="preview-strip">
      <span>Basic map, drawn from your folders. To name the parts and track AI changes:</span>
      <SetupButtons post={post} />
    </div>
  );
}

/** What the panel says while there is no map on it. */
export function Notice({ status, post }: { status: Exclude<PanelState['status'], 'ready'>; post: Post }) {
  switch (status) {
    case 'loading':
    case 'empty': return <div className="notice">Reading the code…</div>;
    case 'no-folder': return <div className="notice">Open a folder to see its map.</div>;
    case 'unsupported': return (
      <div className="notice">
        <p>Zoomout reads TypeScript, JavaScript and Python today, and found none here.</p>
        <button onClick={() => post({ type: 'setup' })}>Project page</button>
      </div>
    );
    case 'too-large': return (
      <div className="notice">
        <p>This project is too large for the basic map. Set up the plugin to build a full one.</p>
        <SetupButtons post={post} />
      </div>
    );
    case 'failed': return <div className="notice">Zoomout could not read this project. Run “Zoomout: Rebuild Index” to try again.</div>;
  }
}
