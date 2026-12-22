import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ViewNode } from '@zoomout/core';
import type { NodeDeco } from '../src/protocol.js';
import { CardBody } from '../webview/Card.js';
import { NODE_H, NODE_W } from '../webview/layout.js';

const blank: NodeDeco = { badge: null, turns: [], note: '', changesInside: 0, outside: false, outdated: false };

describe('card', () => {
  const box: ViewNode = { id: 'api', kind: 'box', label: 'api', description: 'routes', fileCount: 3, testCount: 1, flags: [] };
  const busy: NodeDeco = { ...blank, badge: '~', turns: [3], note: 'added delete_user(), now uses data', changesInside: 4, outdated: true };

  it('puts the change note above the chips', () => {
    const html = renderToStaticMarkup(createElement(CardBody, { node: box, deco: busy, ghost: false, post: () => undefined }));
    expect(html).toContain('added delete_user(), now uses data');
    expect(html.indexOf('class="note-line"')).toBeGreaterThan(-1);
    expect(html.indexOf('class="note-line"')).toBeLessThan(html.indexOf('class="chips"'));
  });

  it('offers no rename or tests on the Project files box', () => {
    const project: ViewNode = { ...box, id: 'project:app', kind: 'project', label: 'Project files', testCount: 0 };
    const html = renderToStaticMarkup(createElement(CardBody, { node: project, deco: busy, ghost: false, post: () => undefined }));
    expect(html).toContain('Project files');
    expect(html).toContain('3 files');
    expect(html).not.toContain('Rename');
    expect(html).not.toContain('tests');
    expect(renderToStaticMarkup(createElement(CardBody, { node: box, deco: busy, ghost: false, post: () => undefined }))).toContain('Rename');
  });

  it('puts the Remove button first among the chips', () => {
    const empty: ViewNode = { ...box, fileCount: 0, flags: ['empty-user-box'] };
    const html = renderToStaticMarkup(createElement(CardBody, { node: empty, deco: busy, ghost: false, post: () => undefined }));
    const chips = html.slice(html.indexOf('class="chips"'));
    expect(chips.indexOf('Remove this box?')).toBeGreaterThan(-1);
    expect(chips.indexOf('Remove this box?')).toBeLessThan(chips.indexOf('outdated description'));
  });

  it('keeps chips on one line with an ellipsis, inside the fixed 220 x 96 card', () => {
    const css = readFileSync(new URL('../webview/styles.css', import.meta.url), 'utf8');
    const rule = (sel: string): string => {
      const m = css.match(new RegExp(`(^|\\n)${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`));
      return m?.[2] ?? '';
    };
    const chips = rule('.chips');
    expect(chips).toMatch(/white-space:\s*nowrap/);
    expect(chips).toMatch(/overflow:\s*hidden/);
    expect(chips).toMatch(/text-overflow:\s*ellipsis/);
    expect(chips).not.toMatch(/flex-wrap:\s*wrap/);
    expect(rule('.card')).toMatch(/overflow:\s*hidden/);
    expect([NODE_W, NODE_H]).toEqual([220, 96]);
  });
});
