import type { Box } from '@zoomout/core';

const MAX_FILES = 50;

/** The text copied for the AI: the box, then the files it covers as `@path` lines. */
export function promptText(box: Box, files: string[]): string {
  const lines = [`Box "${box.name.value}": ${box.description.value}`, 'Files:'];
  for (const f of files.slice(0, MAX_FILES)) lines.push(`@${f}`);
  if (files.length > MAX_FILES) lines.push(`+${files.length - MAX_FILES} more files`);
  return lines.join('\n');
}
