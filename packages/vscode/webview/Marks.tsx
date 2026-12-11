import type { NodeDeco } from '../src/protocol.js';

/** The change badge (with its turn numbers) and the "Edited outside AI" dot of a box or file. */
export function Marks({ deco }: { deco: NodeDeco | null | undefined }) {
  if (!deco) return null;
  return (
    <>
      {deco.badge && <span className={`badge b${deco.badge === '+' ? 'add' : deco.badge === '-' ? 'del' : 'chg'}`}>
        {deco.badge}{deco.turns.length > 0 ? ` ${deco.turns.join(', ')}` : ''}</span>}
      {deco.outside && <span className="dot" title="Edited outside AI" />}
    </>
  );
}
