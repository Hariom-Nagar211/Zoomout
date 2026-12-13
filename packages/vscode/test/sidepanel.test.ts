import { describe, expect, it, vi } from 'vitest';
import { createElement, isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { View } from '@zoomout/core';
import type { PanelState } from '../src/protocol.js';
import { App, PanelToggle } from '../webview/App.js';

const view: View = { boxId: 'app', nodes: [], edges: [] } as unknown as View;
const state: PanelState = {
  status: 'ready', problems: [], crumbs: [{ id: 'app', label: 'Shop' }],
  view, deco: null, file: null, fileDeco: null,
  turns: [], selectedTurn: null, outsideCount: 0,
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

  it('the toggle button calls onToggle', () => {
    const onToggle = vi.fn();
    const el = PanelToggle({ open: true, onToggle }) as ReactElement<{ onClick: () => void }>;
    expect(isValidElement(el)).toBe(true);
    el.props.onClick();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});
