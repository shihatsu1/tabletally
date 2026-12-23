import { describe, expect, it } from 'vitest';
import { makeCard } from '../src/games/cards';
import { tongItsEngine as E, type TiView } from '../src/games/tong-its/engine';
import { tongIts } from '../src/games/tong-its';

const players = ['A', 'B', 'C'];
const card = makeCard(3, 2);
const other = makeCard(2, 3);

function view(over: Partial<TiView> = {}): TiView {
  return {
    ...E.viewFor(E.start(tongIts.defaultSetup(3), players, 1), 'A'),
    phase: 'play',
    hand: [card, other],
    opened: ['A'],
    counts: { A: 2, B: 5, C: 5 },
    melds: [{ id: 1, owner: 'A', kind: 'set', size: 3, cards: [0, 1, 2].map((suit) => makeCard(suit, 2)), hidden: false }],
    ...over,
  };
}

const sapaw = { t: 'sapaw', meld: 1, card };

describe('Hard Tong-its lay-offs', () => {
  it('preserves a future Draw call only on Hard and only under the call limit', () => {
    expect(E.bot(view(), 'hard', 1)).toMatchObject({ t: 'discard' });
    expect(E.bot(view(), 'normal', 1)).toEqual(sapaw);
    expect(E.bot(view({ counts: { A: 2, B: 1, C: 5 } }), 'hard', 1)).toEqual(sapaw);
  });

  it('keeps laying off onto other players’ melds', () => {
    const melds = view().melds.map((m) => ({ ...m, owner: 'B' }));
    expect(E.bot(view({ melds }), 'hard', 1)).toEqual(sapaw);
  });

  it('lays off a last card or leaves a hand worth zero', () => {
    expect(E.bot(view({ hand: [card] }), 'hard', 1)).toEqual(sapaw);
    const set = [0, 1, 2].map((suit) => makeCard(suit, 7));
    expect(E.bot(view({ hand: [card, ...set] }), 'hard', 1)).toEqual(sapaw);
  });

  it('lays off the taken discard when required', () => {
    expect(E.bot(view({ mustMeld: card }), 'hard', 1)).toEqual(sapaw);
  });
});
