import { describe, expect, it } from 'vitest';
import { dealMovements, movements, payoutMovements, fightReplies } from '../src/web/lib/action-animations';

describe('visible action movements', () => {
  it('shows a stock draw to the acting player without exposing their card', () => {
    const before = { you: 'a', players: ['a', 'b'], turn: 'b', stockCount: 20, discards: [1], counts: { a: 12, b: 12 }, hand: [2], melds: [], done: false };
    const after = { ...before, stockCount: 19, counts: { a: 12, b: 13 } };
    expect(movements('tong-its', before, after)).toContainEqual({ from: 'stock', to: 'seat:b', card: null });
  });
  it('animates public discards and melds', () => {
    const before = { you: 'a', players: ['a', 'b'], turn: 'b', stockCount: 20, discards: [1], counts: { a: 12, b: 13 }, hand: [2], melds: [], done: false };
    const after = { ...before, turn: 'a', discards: [1, 9], counts: { a: 12, b: 12 } };
    expect(movements('tong-its', before, after)).toContainEqual({ from: 'seat:b', to: 'discard', card: 9 });
  });
  it('shows a poker bet even when the betting street advances', () => {
    const before = { you: 'a', players: ['a'], board: [], seat: { a: { bet: 5, stack: 90, folded: false } }, pot: 10, done: false };
    const after = { ...before, board: [3, 4, 5], seat: { a: { bet: 0, stack: 85, folded: false } }, pot: 15 };
    expect(movements('poker', before, after)).toContainEqual({ from: 'seat:a', to: 'pot', coin: 5 });
  });
  it('identifies poker checks, calls, raises and folds from public transitions', () => {
    const before = { you: 'a', players: ['a', 'b'], toAct: 'a', board: [], seat: { a: { bet: 5, stack: 95, folded: false }, b: { bet: 10, stack: 90, folded: false } }, done: false };
    const after = (seat: object) => ({ ...before, toAct: 'b', seat: { ...before.seat, a: seat } });
    expect(movements('poker', before, after({ bet: 10, stack: 90, folded: false }))).toContainEqual({ from: 'seat:a', to: 'seat:a', action: 'call' });
    expect(movements('poker', before, after({ bet: 20, stack: 80, folded: false }))).toContainEqual({ from: 'seat:a', to: 'seat:a', action: 'raise' });
    expect(movements('poker', before, after({ bet: 5, stack: 95, folded: true }))).toContainEqual({ from: 'seat:a', to: 'seat:a', action: 'fold' });
    const check = { ...before, seat: { ...before.seat, a: { bet: 10, stack: 90, folded: false } } };
    expect(movements('poker', check, { ...check, toAct: 'b' })).toContainEqual({ from: 'seat:a', to: 'seat:a', action: 'check' });
  });
  it('animates poker board cards and split payouts', () => {
    const before = { you: 'a', players: ['a', 'b'], board: [], seat: {}, pot: 20, done: false };
    const after = { ...before, board: [3, 4, 5], done: true, wins: [{ id: 'a', amount: 10 }, { id: 'b', amount: 10 }] };
    const out = movements('poker', before, after);
    expect(out.filter(x => x.to === 'board')).toHaveLength(3);
    expect(out).toContainEqual({ from: 'pot', to: 'seat:a', coin: 10 });
    expect(out).toContainEqual({ from: 'pot', to: 'seat:b', coin: 10 });
  });
  it('turns up each shown poker hand in its own seat and never a folded one', () => {
    const before = { you: 'a', players: ['a', 'b', 'c'], board: [1, 2, 3, 4, 5], seat: { a: {}, b: {}, c: {} }, pot: 20, done: false };
    const after = { ...before, done: true, wins: [], seat: { a: { shown: [10, 11] }, b: { shown: [20, 21] }, c: { shown: null } } };
    const out = movements('poker', before, after).filter(x => x.to.startsWith('reveal:'));
    expect(out).toEqual([
      { from: 'seat:a', to: 'reveal:a', card: 10 }, { from: 'seat:a', to: 'reveal:a', card: 11 },
      { from: 'seat:b', to: 'reveal:b', card: 20 }, { from: 'seat:b', to: 'reveal:b', card: 21 },
    ]);
  });
  it('sends a cleared Pusoy Dos trick to the player who led it', () => {
    const before = { you: 'a', players: ['a', 'b', 'c'], lead: { by: 'b', cards: [5, 6] }, passed: ['a', 'c'], done: false };
    const after = { ...before, lead: null, passed: [] };
    expect(movements('pusoy-dos', before, after)).toEqual([
      { from: 'played', to: 'seat:b', card: 5 },
      { from: 'played', to: 'seat:b', card: 6 },
    ]);
    expect(movements('pusoy-dos', { ...before, lead: { by: 'a', cards: [7] } }, after)).toEqual([{ from: 'played', to: 'hand', card: 7 }]);
  });
});

it('targets a lay-off to the actual meld instead of another owner’s cards', () => {
  const before = { you: 'a', players: ['a', 'b'], turn: 'a', hand: [3], stockCount: 20, discards: [], melds: [{ id: 'm1', owner: 'b', cards: [0, 1, 2] }], done: false };
  const after = { ...before, hand: [], melds: [{ id: 'm1', owner: 'b', cards: [0, 1, 2, 3] }] };
  expect(movements('tong-its', before, after)).toContainEqual({ from: 'hand', to: 'meld:m1', card: 3 });
});
it('a taken discard moves directly into its mandatory meld, never briefly into a seat', () => {
  const before = { you: 'a', players: ['a', 'b'], turn: 'b', hand: [8], stockCount: 20, discards: [2], melds: [], done: false };
  const after = { ...before, discards: [], melds: [{ id: 'new', owner: 'b', cards: [0, 1, 2] }] };
  const result = movements('tong-its', before, after);
  expect(result.filter(m => m.card === 2)).toEqual([{ from: 'discard', to: 'meld:new', card: 2 }]);
});

it('deals every public count without inventing opponents’ faces, with your Pusoy cards included', () => {
  const out = dealMovements({ players: ['a', 'b'], you: 'a', hand: [0, 1, 2], counts: { a: 3, b: 3 } });
  expect(out).toHaveLength(6);
  expect(out.filter(m => m.to === 'hand').map(m => m.card)).toEqual([0, 1, 2]);
  expect(out.filter(m => m.to === 'seat:b').every(m => m.card === null)).toBe(true);
  expect(dealMovements({ players: ['a', 'b'], you: 'a', cards: [4, 5] }).filter(m => m.to === 'hand').map(m => m.card)).toEqual([4, 5]);
});

it('moves coins from every losing seat and conserves split winnings', () => {
  expect(payoutMovements({ a: -7, b: -3, c: 6, d: 4 })).toEqual([
    { from: 'seat:a', to: 'seat:c', coin: 6 },
    { from: 'seat:a', to: 'seat:d', coin: 1 },
    { from: 'seat:b', to: 'seat:d', coin: 3 },
  ]);
  expect(payoutMovements({ a: 0, b: 0 })).toEqual([]);
});

it('recovers a terminal fight answer only when the public outcome identifies it', () => {
  const before = { toAct: 'c', fight: { caller: 'a', replies: { b: 'fold' } } };
  expect(fightReplies(before, { done: true, end: { winner: 'a', ending: 'normal' } })).toEqual({ b: 'fold', c: 'fold' });
  expect(fightReplies(before, { done: true, end: { winner: 'c', ending: 'challenge' } })).toEqual({ b: 'fold', c: 'challenge' });
  const challenged = { ...before, fight: { caller: 'a', replies: { b: 'challenge' } } };
  expect(fightReplies(challenged, { done: true, end: { winner: 'a', ending: 'challenge' } })).toEqual({ b: 'challenge' });
  const concealedChallenge = { ...before, fight: { caller: 'a', replies: {} } };
  expect(fightReplies(concealedChallenge, { done: true, end: { winner: 'b', ending: 'challenge', folded: ['c'] } })).toEqual({ c: 'fold' });
});
