import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';
import type { Host } from './controller.js';
import type { PanelState } from './protocol.js';
import { BaselineStore } from './store.js';

export const BASELINE_SCHEME = 'zoomout-baseline';
const MAX_DIFFS = 10;
const SETUP_URL = 'https://github.com/Hariom-Nagar211/Zoomout#install';
const MAP_COMMAND = '/zoomout:map';

/** Serves saved file contents (by sha1) so a diff can show the text from before a turn. */
export class BaselineProvider implements vscode.TextDocumentContentProvider {
  constructor(private readonly root: string | null) {}

  private store: BaselineStore | null = null;

  provideTextDocumentContent(uri: vscode.Uri): string {
    // uri path: /<sha>/<repo path>
    const sha = uri.path.split('/')[1] ?? '';
    if (this.root === null || !existsSync(join(this.root, '.codemap'))) return '';
    this.store ??= new BaselineStore(this.root);
    return this.store.get(sha) ?? '';
  }
}

export class VsCodeHost implements Host {
  panel: vscode.WebviewPanel | null = null;

  constructor(private readonly root: string, private readonly empty: vscode.Uri) {}

  post(state: PanelState): void {
    void this.panel?.webview.postMessage({ type: 'state', state });
  }

  private uriOf(path: string): vscode.Uri {
    return vscode.Uri.file(join(this.root, ...path.split('/')));
  }

  async openFile(path: string, line?: number): Promise<void> {
    const uri = this.uriOf(path);
    try { if (!statSync(uri.fsPath).isFile()) return; } catch { this.showError(`Zoomout could not find ${path}.`); return; }
    const at = new vscode.Position(Math.max(0, (line ?? 1) - 1), 0);
    await vscode.window.showTextDocument(uri, { selection: new vscode.Range(at, at), preview: true });
  }

  async showChanges(title: string, items: Array<{ path: string; baseline: string | null; exists: boolean }>): Promise<void> {
    if (items.length === 0) {
      void vscode.window.showInformationMessage('Zoomout: no recorded changes to show here.');
      return;
    }
    const triples = items.map((i) => {
      const left = i.baseline === null
        ? this.empty
        : vscode.Uri.from({ scheme: BASELINE_SCHEME, path: `/${i.baseline}/${i.path}` });
      const file = this.uriOf(i.path);
      return [file, left, i.exists ? file : this.empty] as const;
    });
    try {
      await vscode.commands.executeCommand('vscode.changes', title, triples.map((t) => [...t]));
    } catch {
      for (const [file, left, right] of triples.slice(0, MAX_DIFFS)) {
        await vscode.commands.executeCommand('vscode.diff', left, right, `${title}: ${vscode.workspace.asRelativePath(file)}`);
      }
    }
  }

  async copyAndFocusAi(text: string): Promise<void> {
    await vscode.env.clipboard.writeText(text);
    const command = vscode.workspace.getConfiguration('zoomout').get<string>('assistantFocusCommand', '').trim();
    if (command !== '') {
      try { await vscode.commands.executeCommand(command); } catch { /* the command may be missing; the text is already copied */ }
    }
    void vscode.window.showInformationMessage('Copied the box to the clipboard. Paste it into the AI chat.');
  }

  async pickFile(title: string, paths: string[]): Promise<void> {
    if (paths.length === 0) {
      void vscode.window.showInformationMessage(`${title}: none found.`);
      return;
    }
    const picked = await vscode.window.showQuickPick(paths, { title, placeHolder: 'Choose a file to open' });
    if (picked !== undefined) await this.openFile(picked);
  }

  async confirm(message: string): Promise<boolean> {
    return (await vscode.window.showWarningMessage(message, { modal: true }, 'Remove')) === 'Remove';
  }

  openSetup(): void {
    void vscode.env.openExternal(vscode.Uri.parse(SETUP_URL));
  }

  async copyMapCommand(): Promise<void> {
    await vscode.env.clipboard.writeText(MAP_COMMAND);
    this.showInfo(`Copied ${MAP_COMMAND}. Paste it into the AI chat.`);
  }

  showInfo(message: string): void {
    void vscode.window.showInformationMessage(message);
  }

  showError(message: string): void {
    void vscode.window.showErrorMessage(message);
  }
}

export function readText(file: string): string {
  try { return readFileSync(file, 'utf8'); } catch { return ''; }
}
