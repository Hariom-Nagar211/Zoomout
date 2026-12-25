import { randomBytes } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import { EVENTS_FILE, setWasmDir, toPosix } from '@zoomout/core';
import { shouldReindex } from './changes.js';
import { Controller } from './controller.js';
import { EventsReader } from './events.js';
import { QuietWindow, resolveGitDir } from './git.js';
import { DEBOUNCE_MS, Pump } from './pump.js';
import type { PanelState, WebviewMessage } from './protocol.js';
import { BASELINE_SCHEME, BaselineProvider, VsCodeHost, readText } from './vscodeHost.js';

function pickRoot(): string | null {
  const folders = vscode.workspace.workspaceFolders ?? [];
  const withMap = folders.find((f) => existsSync(join(f.uri.fsPath, '.codemap')));
  return (withMap ?? folders[0])?.uri.fsPath ?? null;
}

function debounce(fn: () => void): { run(): void; dispose(): void } {
  let timer: NodeJS.Timeout | undefined;
  return {
    run: () => { clearTimeout(timer); timer = setTimeout(fn, DEBOUNCE_MS); },
    dispose: () => clearTimeout(timer),
  };
}

/** globalState key: whether the panel's side panel (Details / Turns) is shown. A layout preference, so it is per user, not per project. */
const SIDE_PANEL_KEY = 'zoomout.sidePanelOpen';

function html(panel: vscode.WebviewPanel, dist: vscode.Uri, sidePanel: boolean): string {
  const nonce = randomBytes(16).toString('base64');
  const w = panel.webview;
  const csp = `default-src 'none'; style-src ${w.cspSource}; script-src 'nonce-${nonce}'; img-src ${w.cspSource} data:; font-src ${w.cspSource};`;
  const css = w.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.css'));
  const js = w.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js'));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${css}">
<title>Zoomout</title>
</head>
<body data-side-panel="${sidePanel ? 'open' : 'closed'}">
<div id="root"></div>
<script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
}

export function activate(context: vscode.ExtensionContext): void {
  const dist = vscode.Uri.joinPath(context.extensionUri, 'dist');
  setWasmDir(join(dist.fsPath, 'wasm'));

  const root = pickRoot();
  const empty = vscode.Uri.from({ scheme: BASELINE_SCHEME, path: '/empty' });
  const host = new VsCodeHost(root ?? '', empty);
  const controller = root !== null ? new Controller(root, host) : null;

  // Baseline text for diffs; never create a store when there is no `.codemap/`.
  context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(
    BASELINE_SCHEME, new BaselineProvider(root)));

  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  status.text = '$(map) Zoomout';
  status.tooltip = 'Zoomout: Open Map';
  status.command = 'zoomout.open';
  status.show();
  context.subscriptions.push(status);

  const open = (): void => {
    if (host.panel) { host.panel.reveal(vscode.ViewColumn.One); return; }
    const panel = vscode.window.createWebviewPanel('zoomout', 'Zoomout', vscode.ViewColumn.One, {
      enableScripts: true,
      localResourceRoots: [dist],
      retainContextWhenHidden: true,
    });
    host.panel = panel;
    panel.webview.html = html(panel, dist, context.globalState.get<boolean>(SIDE_PANEL_KEY, true));
    panel.webview.onDidReceiveMessage((msg: WebviewMessage) => {
      if (msg.type === 'sidePanel') void context.globalState.update(SIDE_PANEL_KEY, msg.open);
      else if (msg.type === 'ready') void panel.webview.postMessage({ type: 'state', state: controller?.state ?? noFolderState() });
      else controller?.handle(msg).catch((e: unknown) => host.showError(`Zoomout: ${e instanceof Error ? e.message : String(e)}`));
    });
    panel.onDidDispose(() => { host.panel = null; });
    // Only now is a project without a saved map read, so projects that never open the panel pay nothing.
    controller?.openPanel().catch((e: unknown) => host.showError(`Zoomout: ${e instanceof Error ? e.message : String(e)}`));
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('zoomout.open', open),
    vscode.commands.registerCommand('zoomout.rebuild', () => { controller?.rebuild().catch((e: unknown) => host.showError(`Zoomout: ${e instanceof Error ? e.message : String(e)}`)); }),
  );

  if (root === null || controller === null) return;
  const fail = (e: unknown): void => host.showError(`Zoomout: ${e instanceof Error ? e.message : String(e)}`);
  controller.start().catch(fail);

  const reader = new EventsReader(join(root, ...EVENTS_FILE.split('/')));
  const quiet = new QuietWindow(2000);
  // The pump orders hook events and debounced file batches on the controller's queue.
  const pump = new Pump({ target: controller, readEvents: () => reader.readNew(), isQuiet: (now) => quiet.isQuiet(now), onError: fail });
  const mapChanged = debounce(() => { controller.onMapChanged().catch(fail); });
  context.subscriptions.push({ dispose: () => { pump.dispose(); mapChanged.dispose(); } });

  const rel = (uri: vscode.Uri): string => toPosix(relative(root, uri.fsPath));
  const onFile = (kind: 'create' | 'change' | 'delete') => (uri: vscode.Uri): void => {
    const path = rel(uri);
    let isDir = false;
    if (kind !== 'delete') { try { isDir = statSync(uri.fsPath).isDirectory(); } catch { /* gone already */ } }
    if (!shouldReindex(path, kind, isDir)) return;
    pump.fileChanged(path);
  };
  const files = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '**/*'));
  context.subscriptions.push(files,
    files.onDidCreate(onFile('create')), files.onDidChange(onFile('change')), files.onDidDelete(onFile('delete')));

  const events = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, EVENTS_FILE));
  const readEvents = (): void => pump.eventsChanged();
  context.subscriptions.push(events, events.onDidChange(readEvents), events.onDidCreate(readEvents));

  const mapFiles = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(root, '.codemap/{boxes/*.json,settings.json,.local/fingerprints.json}'));
  context.subscriptions.push(mapFiles,
    mapFiles.onDidChange(mapChanged.run), mapFiles.onDidCreate(mapChanged.run), mapFiles.onDidDelete(mapChanged.run));

  // Deleting the whole folder can be reported as one event for the folder, not one per box.
  const mapFolder = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, '{.codemap,.codemap/boxes}'), true, true);
  context.subscriptions.push(mapFolder, mapFolder.onDidDelete(mapChanged.run));

  const gitDir = resolveGitDir(root);
  if (gitDir !== null) {
    const headFile = join(gitDir, 'HEAD');
    let lastHead = readText(headFile);
    const onGit = (): void => {
      quiet.mark(Date.now());
      const head = readText(headFile);
      if (head !== lastHead) { lastHead = head; controller.onBranchSwitch().catch(fail); }
    };
    for (const glob of ['HEAD', 'refs/**']) {
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(gitDir), glob));
      context.subscriptions.push(w, w.onDidChange(onGit), w.onDidCreate(onGit), w.onDidDelete(onGit));
    }
  }
}

function noFolderState(): PanelState {
  return {
    status: 'no-folder', preview: false, problems: [], crumbs: [], view: null, deco: null, file: null, fileDeco: null,
    turns: [], selectedTurn: null, outsideCount: 0,
  };
}

export function deactivate(): void {
  // Watchers, the status item, the pump and the debounce timer are all registered on context.subscriptions.
}
