export const EVENTS_FILE = '.codemap/.local/events.jsonl';
export const MAX_PROMPT_CHARS = 2000;
export const MAX_MESSAGE_CHARS = 4000;

export type ZoomoutEvent =
  | { v: 1; type: 'turn-start'; session: string; turn: number; at: string; prompt: string }
  | { v: 1; type: 'edit'; session: string; turn: number; at: string; tool: string; path: string }
  | { v: 1; type: 'bash'; session: string; turn: number; at: string; durationMs?: number }
  | { v: 1; type: 'turn-end'; session: string; turn: number; at: string; message: string };

const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function isEvent(o: unknown): o is ZoomoutEvent {
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return false;
  const e = o as Record<string, unknown>;
  if (e.v !== 1 || !isStr(e.session) || !isNum(e.turn) || !isStr(e.at)) return false;
  switch (e.type) {
    case 'turn-start': return isStr(e.prompt);
    case 'edit': return isStr(e.tool) && isStr(e.path);
    case 'bash': return e.durationMs === undefined || isNum(e.durationMs);
    case 'turn-end': return isStr(e.message);
    default: return false;
  }
}

export function parseEvents(text: string): { events: ZoomoutEvent[]; bad: number } {
  const events: ZoomoutEvent[] = [];
  let bad = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    try {
      const o: unknown = JSON.parse(line);
      if (isEvent(o)) events.push(o);
      else bad++;
    } catch {
      bad++;
    }
  }
  return { events, bad };
}
