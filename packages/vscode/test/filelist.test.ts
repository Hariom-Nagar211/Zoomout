import { describe, expect, it, vi } from 'vitest';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { View, ViewNode } from '@zoomout/core';
import type { NodeDeco, ViewDecorations, WebviewMessage } from '../src/protocol.js';
import { FileList } from '../webview/FileList.js';
import { selectedNode } from '../webview/select.js';
import { Sidebar } from '../webview/Sidebar.js';

const file = (id: string): ViewNode => ({
  id, kind: 'file', label: id.slice(id.lastIndexOf('/') + 1), description: '', fileCount: 1, testCount: 0, flags: [],
});
const blank: NodeDeco = { badge: null, turns: [], note: '', changesInside: 0, outside: false, outdated: false };
const ITEMS = 'backend/routers/items.py';
const USERS = 'backend/routers/users.py';
const OLD = 'backend/routers/old.py';
const deco: ViewDecorations = {
  nodes: {
    [ITEMS]: { ...blank, badge: '~', turns: [1, 2], note: 'changed list_items()' },
    [USERS]: { ...blank, outside: true },
    [OLD]: { ...blank, badge: '-', turns: [2], note: 'removed' },
  },
  ghosts: [file(OLD)], extras: [],
  addedEdges: [],
  removedEdges: [],
};
const view: View = { boxId: 'api', title: 'api', nodes: [file(ITEMS), file(USERS)], edges: [] };

/** Every element in a rendered tree (function components are not expanded). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  const out: ReactElement<Record<string, unknown>>[] = [];
  const walk = (n: ReactNode): void => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (!isValidElement(n)) return;
    const el = n as ReactElement<Record<string, unknown>>;
    out.push(el);
    walk(el.props.children as ReactNode);
  };
  walk(node);
  return out;
}

describe('FileList', () => {
  const props = { files: view.nodes, ghosts: deco.ghosts, deco, selected: null, onSelect: () => undefined, post: () => undefined };

  it('marks changed files with the badge and turn numbers, and outside edits with the dot', () => {
    const html = renderToStaticMarkup(createElement(FileList, props));
    const box = (id: string): string => html.slice(html.indexOf(`title="${id}`), html.indexOf('</button>', html.indexOf(`title="${id}`)));
    expect(box(ITEMS)).toContain('~ 1, 2');
    expect(box(ITEMS)).toContain('badge bchg');
    expect(box(USERS)).toContain('title="Edited outside AI"');
    expect(box(USERS)).not.toContain('badge');
  });

  it('shows removed files as dashed ghosts with the removal badge', () => {
    const html = renderToStaticMarkup(createElement(FileList, props));
    expect(html).toMatch(/class="file-box ghost[^"]*"[^>]*title="backend\/routers\/old\.py/);
    expect(html).toContain('- 2');
  });

  it('opens a file on click, but only selects a ghost', () => {
    const posted: WebviewMessage[] = [];
    const onSelect = vi.fn();
    const tree = FileList({ ...props, onSelect, post: (m) => posted.push(m) });
    const buttons = elements(tree).filter((e) => e.type === 'button');
    const byTitle = (id: string) => buttons.find((b) => String(b.props.title).startsWith(id))!;
    (byTitle(OLD).props.onClick as () => void)();
    expect(posted).toEqual([]);
    expect(onSelect).toHaveBeenCalledWith(OLD);
    (byTitle(ITEMS).props.onClick as () => void)();
    expect(posted).toEqual([{ type: 'open', id: ITEMS }]);
  });
});

describe('selection', () => {
  it('finds view nodes and ghosts', () => {
    expect(selectedNode(view, deco, ITEMS)).toEqual({ node: view.nodes[0], ghost: false });
    expect(selectedNode(view, deco, OLD)).toEqual({ node: deco.ghosts[0], ghost: true });
    expect(selectedNode(view, deco, 'nope')).toBeNull();
    expect(selectedNode(view, null, null)).toBeNull();
  });

  it('finds nodes shown only while highlighted', () => {
    const css = file('a/page.css');
    expect(selectedNode(view, { ...deco, extras: [css] }, css.id)).toEqual({ node: css, ghost: false });
  });

  it('the sidebar offers no Ask AI or tests for Project files', () => {
    const node: ViewNode = { ...file('project:app'), kind: 'project', label: 'Project files' };
    const html = renderToStaticMarkup(createElement(Sidebar, {
      node, deco: { ...blank, badge: '~' }, turns: [], selectedTurn: null, post: () => undefined,
    }));
    expect(html).toContain('Show diff');
    expect(html).toContain('>Open<');
    expect(html).not.toContain('Ask AI');
    expect(html).not.toContain('Show tests');
  });

  it('the sidebar offers Show diff for a ghost and does not offer Open', () => {
    const html = renderToStaticMarkup(createElement(Sidebar, {
      node: deco.ghosts[0], ghost: true, deco: deco.nodes[OLD], turns: [], selectedTurn: null, post: () => undefined,
    }));
    expect(html).toContain('Show diff');
    expect(html).not.toContain('>Open<');
  });
});
