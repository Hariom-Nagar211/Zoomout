import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { View, ViewNode } from '@zoomout/core';
import type { PanelState, WebviewMessage } from '../src/protocol.js';
import { App } from '../webview/App.js';
import { CardBody } from '../webview/Card.js';
import { SetupButtons } from '../webview/Notice.js';

const ready: PanelState = {
  status: 'ready', preview: true, problems: [], crumbs: [{ id: 'app', label: 'Shop' }],
  view: { boxId: 'app', nodes: [], edges: [] } as unknown as View, deco: null, file: null, fileDeco: null,
  turns: [], selectedTurn: null, outsideCount: 0,
};
const render = (state: Partial<PanelState>): string => renderToStaticMarkup(createElement(App, {
  state: { ...ready, ...state }, post: () => undefined, sidePanel: true, onToggleSidePanel: () => undefined }));
const none = (status: PanelState['status']): string => render({ status, preview: false, crumbs: [], view: null });
/** The page's text without its tags. */
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const buttons = (html: string): string[] => [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
const SETUP = ['Set up the plugin', 'Copy /zoomout:map'];

describe('first screen', () => {
  it('says the map is a basic one and how to go further', () => {
    const html = render({});
    expect(text(html)).toContain('Basic map, drawn from your folders. To name the parts and track AI changes:');
    expect(buttons(html)).toEqual(expect.arrayContaining([...SETUP, 'Shop', 'Details', 'Hide panel']));
  });

  it('leaves out what a basic map cannot do', () => {
    const html = render({});
    expect(html).not.toContain('Keep');
    expect(html).not.toContain('<select');
    expect(buttons(html)).not.toContain('Turns');
  });

  it('a saved map has those controls and no strip', () => {
    const html = render({ preview: false });
    expect(html).not.toContain('Basic map');
    expect(buttons(html)).not.toEqual(expect.arrayContaining(SETUP));
    expect(buttons(html)).toEqual(expect.arrayContaining(['Keep (0)', 'Turns']));
    expect(html).toContain('<select');
  });

  it('offers no rename on a basic map', () => {
    const node: ViewNode = { id: 'api', kind: 'box', label: 'api', description: 'src/api', fileCount: 3, testCount: 1, flags: [] };
    const card = (readOnly: boolean): string => renderToStaticMarkup(
      createElement(CardBody, { node, deco: null, ghost: false, readOnly, post: () => undefined }));
    expect(card(true)).not.toContain('Rename');
    expect(card(true)).toContain('1 tests');
    expect(card(false)).toContain('Rename');
  });

  it('says why there is no map', () => {
    expect(text(none('no-folder')).trim()).toBe('Open a folder to see its map.');
    expect(text(none('unsupported'))).toContain('Zoomout reads TypeScript, JavaScript and Python today, and found none here.');
    expect(buttons(none('unsupported'))).toEqual(['Project page']);
    expect(text(none('too-large'))).toContain('This project is too large for the basic map. Set up the plugin to build a full one.');
    expect(buttons(none('too-large'))).toEqual(SETUP);
    expect(text(none('failed')).trim()).toBe('Zoomout could not read this project. Run “Zoomout: Rebuild Index” to try again.');
    expect(text(none('empty')).trim()).toBe('Reading the code…');
  });

  it('the buttons ask the extension to act', () => {
    const sent: WebviewMessage[] = [];
    const el = SetupButtons({ post: (m) => sent.push(m) }) as { props: { children: Array<{ props: { onClick: () => void } }> } };
    for (const b of el.props.children) b.props.onClick();
    expect(sent).toEqual([{ type: 'setup' }, { type: 'copyMapCommand' }]);
  });
});
