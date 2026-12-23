import { describe, expect, it } from 'vitest';
import type { PublicPlayer, PublicRound } from '../src/shared/protocol';
import { sessionSummary } from '../src/web/lib/session-summary';

const players: PublicPlayer[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, connected: true }));

describe('sessionSummary', () => {
  it('counts positive deltas and takes each extreme while keeping the recorded totals', () => {
    const rounds: PublicRound[] = [
      { a: 20, b: 0, c: -20 },
      { a: -50, b: 50, c: 0 },
      { a: 1_000_000_000_000, b: 0, c: -1_000_000_000_000 },
    ].map((delta, i) => ({ id: String(i), delta, input: null, edited: false }));

    expect(sessionSummary({ players, rounds, totals: { a: 3, b: 4, c: -7 } })).toEqual([
      { playerId: 'a', handsWon: 2, bestHand: 1_000_000_000_000, worstHand: -50, total: 3 },
      { playerId: 'b', handsWon: 1, bestHand: 50, worstHand: 0, total: 4 },
      { playerId: 'c', handsWon: 0, bestHand: 0, worstHand: -1_000_000_000_000, total: -7 },
      { playerId: 'd', handsWon: 0, bestHand: 0, worstHand: 0, total: 0 },
    ]);
  });

  it('reports a loss as the best hand when every hand lost', () => {
    const rounds: PublicRound[] = [-50, -20].map((n, i) => ({ id: String(i), delta: { a: n, b: -n }, input: null, edited: false }));
    const [a, b] = sessionSummary({ players, rounds, totals: { a: -70, b: 70 } });
    expect([a?.bestHand, a?.worstHand, b?.bestHand, b?.worstHand]).toEqual([-20, -50, 50, 20]);
  });

  it('returns zero hand statistics for every player in an empty session', () => {
    expect(sessionSummary({ players, rounds: [], totals: {} })).toEqual(
      players.map(({ id }) => ({ playerId: id, handsWon: 0, bestHand: 0, worstHand: 0, total: 0 })),
    );
  });
});
