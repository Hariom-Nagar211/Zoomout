import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { MAX_FILE_BYTES } from '@zoomout/core';

/** A file the code index does not hold. `text` is null when it can't be shown in a diff: binary, over 1 MB, or past the total cap. */
export interface OtherFile { hash: string; text: string | null; }

/** Text kept in memory for all other files together. */
export const MAX_OTHER_TEXT_BYTES = 50_000_000;
const BINARY_CHECK_BYTES = 8000;
const BATCH = 32;

async function readOther(root: string, path: string): Promise<OtherFile | null> {
  try {
    const file = join(root, path);
    const st = await stat(file);
    if (!st.isFile()) return null;
    if (st.size > MAX_FILE_BYTES) return { hash: `${st.size}:${st.mtimeMs}`, text: null };
    const bytes = await readFile(file);
    const hash = createHash('sha1').update(bytes).digest('hex');
    return { hash, text: bytes.subarray(0, BINARY_CHECK_BYTES).includes(0) ? null : bytes.toString('utf8') };
  } catch { return null; }
}

/** A copy of `have` with `paths` read again from disk; paths that are gone are left out. */
export async function readOthers(
  root: string, paths: string[], have: ReadonlyMap<string, OtherFile>, cap = MAX_OTHER_TEXT_BYTES,
): Promise<Map<string, OtherFile>> {
  const out = new Map(have);
  for (const p of paths) out.delete(p);
  let held = 0;
  for (const f of out.values()) held += f.text?.length ?? 0;
  for (let i = 0; i < paths.length; i += BATCH) {
    const batch = paths.slice(i, i + BATCH);
    const read = await Promise.all(batch.map((p) => readOther(root, p)));
    batch.forEach((p, k) => {
      const f = read[k];
      if (!f) return;
      const size = f.text?.length ?? 0;
      if (held + size > cap) { out.set(p, { hash: f.hash, text: null }); return; }
      held += size;
      out.set(p, f);
    });
  }
  return out;
}
