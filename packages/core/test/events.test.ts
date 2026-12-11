import { expect, test } from 'vitest';
import { EVENTS_FILE, MAX_MESSAGE_CHARS, MAX_PROMPT_CHARS, parseEvents } from '../src/events.js';

const base = { v: 1, session: 's1', turn: 1, at: '2026-12-11T10:00:00.000Z' };
const valid = [
  { ...base, type: 'turn-start', prompt: 'do it' },
  { ...base, type: 'edit', tool: 'Edit', path: 'src/a.ts' },
  { ...base, type: 'bash', durationMs: 12 },
  { ...base, type: 'turn-end', message: 'done' },
];

test('parseEvents keeps valid lines and counts bad ones', () => {
  const text = [...valid.map((e) => JSON.stringify(e)), '', 'not json', '{"v":2,"type":"edit"}'].join('\n');
  const r = parseEvents(text);
  expect(r.events).toEqual(valid);
  expect(r.bad).toBe(2);
});
test('parseEvents accepts bash without durationMs and rejects wrong field types', () => {
  const lines = [
    JSON.stringify({ ...base, type: 'bash' }),
    JSON.stringify({ ...base, type: 'bash', durationMs: 'x' }),
    JSON.stringify({ ...base, type: 'edit', tool: 'Edit' }),
    JSON.stringify({ ...base, type: 'turn-start', prompt: 5 }),
    JSON.stringify({ ...base, type: 'nope' }),
    JSON.stringify({ ...base, turn: '1', type: 'turn-end', message: 'm' }),
    '[]',
    'null',
  ];
  const r = parseEvents(lines.join('\n'));
  expect(r.events).toHaveLength(1);
  expect(r.bad).toBe(7);
});
test('constants', () => {
  expect(EVENTS_FILE).toBe('.codemap/.local/events.jsonl');
  expect(MAX_PROMPT_CHARS).toBe(2000);
  expect(MAX_MESSAGE_CHARS).toBe(4000);
});
test('parseEvents handles CRLF line endings', () => {
  const text = valid.map((e) => JSON.stringify(e)).join('\r\n') + '\r\n';
  const r = parseEvents(text);
  expect(r.events).toEqual(valid);
  expect(r.bad).toBe(0);
});
