import type { RoomView } from '../../shared/protocol';

export function sessionSummary({ players, rounds, totals }: Pick<RoomView, 'players' | 'rounds' | 'totals'>) {
  return players.map(({ id }) => {
    let handsWon = 0;
    let bestHand: number | null = null;
    let worstHand: number | null = null;

    for (const { delta } of rounds) {
      const value = delta[id] ?? 0;
      if (value > 0) handsWon++;
      bestHand = bestHand === null ? value : Math.max(bestHand, value);
      worstHand = worstHand === null ? value : Math.min(worstHand, value);
    }

    return { playerId: id, handsWon, bestHand: bestHand ?? 0, worstHand: worstHand ?? 0, total: totals[id] ?? 0 };
  });
}
