import { toPosix } from '@zoomout/core';

const IGNORED = new Set(['.git', '.codemap', 'node_modules']);

/** Whether a file-system event could change the map. `path` is repo-relative or absolute. */
export function shouldReindex(path: string, kind: 'create' | 'change' | 'delete', isDir: boolean): boolean {
  const segs = toPosix(path).split('/').filter(Boolean);
  if (segs.length === 0) return false;
  if (segs.some((s) => IGNORED.has(s))) return false;
  // Windows reports a folder as changed whenever something in it changes; that file has its own event.
  return !(isDir && kind === 'change');
}
