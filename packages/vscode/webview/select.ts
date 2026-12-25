import type { View, ViewNode } from '@zoomout/core';
import type { ViewDecorations } from '../src/protocol.js';

/** The selected node of the open view, a removed file's ghost included. */
export function selectedNode(
  view: View | null, deco: ViewDecorations | null, id: string | null,
): { node: ViewNode; ghost: boolean } | null {
  if (id === null) return null;
  const node = view?.nodes.find((n) => n.id === id) ?? deco?.extras.find((n) => n.id === id);
  if (node) return { node, ghost: false };
  const ghost = deco?.ghosts.find((n) => n.id === id);
  return ghost ? { node: ghost, ghost: true } : null;
}
