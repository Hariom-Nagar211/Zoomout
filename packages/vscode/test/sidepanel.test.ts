import { describe, expect, it, vi } from 'vitest';
import { createElement, isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { View, ViewNode } from '@zoomout/core';
import type { NodeDeco, PanelState } from '../src/protocol.js';
import { App, PanelToggle } from '../webview/App.js';
import { Sidebar } from '../webview/Sidebar.js';

const view: View = { boxId: 'app', nodes: [], edges: [] } as unknown as View;
const state: PanelState = {
  status: 'ready', preview: false, problems: [], crumbs: [{ id: 'app', label: 'Shop' }],
  view, deco: null, file: null, fileDeco: null,
  turns: [], selectedTurn: null, filesLeft: 0,
};
const render = (sidePanel: boolean): string => renderToStaticMarkup(
  createElement(App, { state, post: () => undefined, sidePanel, onToggleSidePanel: () => undefined }));

describe('side panel', () => {
  it('shows the side panel and a Hide panel button when open', () => {
    const html = render(true);
    expect(html).toContain('class="sidebar"');
    expect(html).toContain('Hide panel');
    expect(html).not.toContain('Show panel');
  });

  it('leaves the side panel out and offers Show panel when closed', () => {
    const html = render(false);
    expect(html).not.toContain('class="sidebar"');
    expect(html).toContain('Show panel');
    expect(html).not.toContain('Hide panel');
  });

  it('lists highlighted other files next to the code files', () => {
    const css: ViewNode = { id: 'a/page.css', kind: 'file', label: 'page.css', description: '', fileCount: 1, testCount: 0, flags: [] };
    const deco = { nodes: {}, ghosts: [], extras: [css], addedEdges: [], removedEdges: [] };
    const html = renderToStaticMarkup(createElement(App, {
      state: { ...state, deco }, post: () => undefined, sidePanel: false, onToggleSidePanel: () => undefined }));
    expect(html).toContain('title="a/page.css"');
  });

  it('the toggle button calls onToggle', () => {
    const onToggle = vi.fn();
    const el = PanelToggle({ open: true, onToggle }) as ReactElement<{ onClick: () => void }>;
    expect(isValidElement(el)).toBe(true);
    el.props.onClick();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe('keeping changes', () => {
  const box: ViewNode = { id: 'api', kind: 'box', label: 'API', description: '', fileCount: 2, testCount: 0, flags: [] };
  const lit = (d: Partial<NodeDeco>): NodeDeco =>
    ({ badge: null, turns: [], note: '', changesInside: 0, outside: false, outdated: false, ...d });
  const sidebar = (deco: NodeDeco | null, extra: { ghost?: boolean; selectedTurn?: number } = {}): string => renderToStaticMarkup(
    createElement(Sidebar, { node: box, deco, turns: [], selectedTurn: null, post: () => undefined, ...extra }));

  it('offers Keep for a changed box, and for one only edited by hand', () => {
    expect(sidebar(lit({ badge: '~' }))).toContain('>Keep</button>');
    const byHand = sidebar(lit({ outside: true }));
    expect(byHand).toContain('>Keep</button>');
    expect(byHand).not.toContain('Show diff');
  });

  it('offers Keep on a removed file', () => {
    expect(sidebar(lit({ badge: '-' }), { ghost: true })).toContain('>Keep</button>');
  });

  it('offers no Keep for an unchanged box or while one turn is selected', () => {
    expect(sidebar(null)).not.toContain('>Keep</button>');
    expect(sidebar(lit({ outdated: true }))).not.toContain('>Keep</button>');
    const oneTurn = sidebar(lit({ badge: '~' }), { selectedTurn: 1 });
    expect(oneTurn).toContain('Show diff');
    expect(oneTurn).not.toContain('>Keep</button>');
  });

  it('counts the files left on Keep all', () => {
    const header = (filesLeft: number): string => renderToStaticMarkup(createElement(App, {
      state: { ...state, filesLeft }, post: () => undefined, sidePanel: false, onToggleSidePanel: () => undefined }));
    expect(header(5)).toContain('<button>Keep all (5 files)</button>');
    expect(header(1)).toContain('<button>Keep all (1 file)</button>');
    expect(header(0)).toContain('<button disabled="">Keep all</button>');
  });
});
