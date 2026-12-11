import { detectLang, toPosix } from '@zoomout/core';

const IGNORED = new Set(['.git', '.codemap', 'node_modules']);

/** Whether a file-system event could change the code index. `path` is repo-relative or absolute. */
export function shouldReindex(path: string, kind: 'create' | 'change' | 'delete', isDir: boolean): boolean {
  const segs = toPosix(path).split('/').filter(Boolean);
  if (segs.length === 0) return false;
  if (segs.some((s) => IGNORED.has(s))) return false;
  if (detectLang(path) !== null) return true;
  if (isDir) return true;
  return kind === 'delete' && !segs[segs.length - 1].includes('.');
}
