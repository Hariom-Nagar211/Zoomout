import { createRoot } from 'react-dom/client';
import type { HostMessage, PanelState, WebviewMessage } from '../src/protocol.js';
import { App } from './App.js';

declare function acquireVsCodeApi(): { postMessage(msg: WebviewMessage): void };
const vscode = acquireVsCodeApi();
const post = (msg: WebviewMessage): void => vscode.postMessage(msg);

const root = createRoot(document.getElementById('root') as HTMLElement);
const render = (state: PanelState | null): void => root.render(<App state={state} post={post} />);

render(null);
window.addEventListener('message', (event: MessageEvent<HostMessage>) => {
  if (event.data?.type === 'state') render(event.data.state);
});
post({ type: 'ready' });
