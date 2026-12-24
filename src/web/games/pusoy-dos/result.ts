import type { PdView } from '../../../games/pusoy-dos/engine';
import type { PlayEnvelope } from '../../../shared/protocol';

/** Placement keeps going after the winner goes out, so check recent public plays too. */
export function winnerLead(play: PlayEnvelope | null): PdView['lead'] {
  const view = play?.view as PdView | undefined;
  const winner = view?.out[0];
  if (!winner) return null;
  if (view.lead?.by === winner) return view.lead;
  for (const move of (play?.transitions ?? []).slice().reverse()) {
    const after = move.after as PdView;
    if (after.out[0] === winner && after.lead?.by === winner) return after.lead;
  }
  return null;
}
