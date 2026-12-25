import type { FileView, MapProblem, View, ViewEdge, ViewNode } from '@zoomout/core';

export type Badge = '+' | '~' | '-';
export interface NodeDeco { badge: Badge | null; turns: number[]; note: string; changesInside: number; outside: boolean; outdated: boolean; }
export interface ViewDecorations {
  nodes: Record<string, NodeDeco>; ghosts: ViewNode[];
  /** Nodes the view shows only while they are highlighted: tests and other files of the open box, then its "Project files" box. */
  extras: ViewNode[];
  addedEdges: string[]; removedEdges: ViewEdge[];   // addedEdges holds edgeKey(e)
}
/** The "Project files" box of a view: highlighted files that sit in the open box's folders but that no box claims. */
export const projectId = (boxId: string): string => `project:${boxId}`;
export const edgeKey = (e: { from: string; to: string; kind: string }): string => `${e.from}|${e.to}|${e.kind}`;
export interface FileDeco { added: string[]; changed: string[]; removed: string[]; }   // symbol names
export interface TurnSummary { turn: number; prompt: string; message: string; boxesChanged: number; files: number; }
export interface PanelState {
  /** 'empty' until the panel opens in a project without a map; the last four say why there is no map to draw. */
  status: 'loading' | 'empty' | 'ready' | 'no-folder' | 'unsupported' | 'too-large' | 'failed';
  /** The map is drawn from the folders: nothing can be named or tracked, and nothing is saved. */
  preview: boolean;
  problems: MapProblem[];
  crumbs: Array<{ id: string; label: string }>;      // root first; last = current
  view: View | null; deco: ViewDecorations | null;    // set when a box is open
  file: FileView | null; fileDeco: FileDeco | null;   // set when a file is open
  turns: TurnSummary[]; selectedTurn: number | null;
  /** Highlighted files not kept yet, across all turns and edits made outside the AI. */
  filesLeft: number;
}
export type WebviewMessage =
  | { type: 'ready' } | { type: 'open'; id: string } | { type: 'crumb'; id: string }
  | { type: 'rename'; id: string; name: string } | { type: 'remove'; id: string }
  | { type: 'keep'; id?: string } | { type: 'selectTurn'; turn: number | null }
  | { type: 'openSymbol'; path: string; line: number } | { type: 'openFile'; path: string }
  | { type: 'diff'; id: string } | { type: 'askAi'; id: string } | { type: 'tests'; id: string }
  | { type: 'setup' } | { type: 'copyMapCommand' }
  | { type: 'sidePanel'; open: boolean };   // handled by the extension, never by the Controller
export type HostMessage = { type: 'state'; state: PanelState };
