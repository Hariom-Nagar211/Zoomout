import { createRoot } from 'react-dom/client';
import type { HostMessage, PanelState, WebviewMessage } from '../src/protocol.js';
import { App } from './App.js';

declare function acquireVsCodeApi(): { postMessage(msg: WebviewMessage): void };
const vscode = acquireVsCodeApi();
const post = (msg: WebviewMessage): void => vscode.postMessage(msg);

const root = createRoot(document.getElementById('root') as HTMLElement);
// The host writes the saved choice into the page, so a reload keeps the side panel as the user left it.
let sidePanel = document.body.dataset.sidePanel !== 'closed';
let last: PanelState | null = null;
const toggleSidePanel = (): void => {
  sidePanel = !sidePanel;
  post({ type: 'sidePanel', open: sidePanel });
  render(last);
};
const render = (state: PanelState | null): void => {
  last = state;
  root.render(<App state={state} post={post} sidePanel={sidePanel} onToggleSidePanel={toggleSidePanel} />);
};

render(null);
window.addEventListener('message', (event: MessageEvent<HostMessage>) => {
  if (event.data?.type === 'state') render(event.data.state);
});
post({ type: 'ready' });
