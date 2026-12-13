import type { FileView, MapProblem, View, ViewEdge, ViewNode } from '@zoomout/core';

export type Badge = '+' | '~' | '-';
export interface NodeDeco { badge: Badge | null; turns: number[]; note: string; changesInside: number; outside: boolean; outdated: boolean; }
export interface ViewDecorations { nodes: Record<string, NodeDeco>; ghosts: ViewNode[]; addedEdges: string[]; removedEdges: ViewEdge[]; } // addedEdges holds edgeKey(e)
export const edgeKey = (e: { from: string; to: string; kind: string }): string => `${e.from}|${e.to}|${e.kind}`;
export interface FileDeco { added: string[]; changed: string[]; removed: string[]; }   // symbol names
export interface TurnSummary { turn: number; prompt: string; message: string; boxesChanged: number; files: number; }
export interface PanelState {
  status: 'loading' | 'empty' | 'ready';
  problems: MapProblem[];
  crumbs: Array<{ id: string; label: string }>;      // root first; last = current
  view: View | null; deco: ViewDecorations | null;    // set when a box is open
  file: FileView | null; fileDeco: FileDeco | null;   // set when a file is open
  turns: TurnSummary[]; selectedTurn: number | null; outsideCount: number;
}
export type WebviewMessage =
  | { type: 'ready' } | { type: 'open'; id: string } | { type: 'crumb'; id: string }
  | { type: 'rename'; id: string; name: string } | { type: 'remove'; id: string }
  | { type: 'keep' } | { type: 'selectTurn'; turn: number | null }
  | { type: 'openSymbol'; path: string; line: number } | { type: 'openFile'; path: string }
  | { type: 'diff'; id: string } | { type: 'askAi'; id: string } | { type: 'tests'; id: string }
  | { type: 'sidePanel'; open: boolean };   // handled by the extension, never by the Controller
export type HostMessage = { type: 'state'; state: PanelState };
