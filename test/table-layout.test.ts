import { describe, expect, it } from 'vitest';
import { CARD_RATIO } from '../src/web/lib/card-layout';
import { fitMelds, flatHand, foreignLayoffs } from '../src/web/lib/table-layout';

describe('straight overlapping hands', () => {
  it.each([[540, 116], [640, 135], [810, 140], [1120, 246]])('keeps full height at %i by %i', (w, h) => {
    const p = flatHand(w, h, 13, 200);
    expect(p.width * CARD_RATIO).toBeGreaterThan(h * .84);
    expect(p.width + p.step * 12).toBeLessThanOrEqual(w);
    expect(p.width).toBeGreaterThanOrEqual(44);
  });
  it('handles an empty hand and a single card without division by zero', () => {
    expect(flatHand(600, 120, 0, 180).step).toBe(0);
    expect(flatHand(600, 120, 1, 180).step).toBe(0);
  });
});

describe('melds fit the space by their owner', () => {
  it('allows large readable melds on a tablet', () => {
    expect(fitMelds([3, 4], 350, 180)).toBeGreaterThan(65);
  });
  it('fits even a long run and multiple wrapped melds', () => {
    const sizes = [13, 4, 3];
    const cw = fitMelds(sizes, 150, 100);
    let rows = 1, used = 0;
    for (const n of sizes) {
      const width = cw * (1 + (n - 1) * .42);
      expect(width).toBeLessThanOrEqual(150);
      if (used && used + 6 + width > 150) { rows++; used = 0; }
      used += (used ? 6 : 0) + width;
    }
    expect(rows * cw * CARD_RATIO + (rows - 1) * 6).toBeLessThanOrEqual(100);
  });
});

describe('sapaw attribution from public transitions', () => {
  it('marks only a card added by another player, including when the turn advances', () => {
    const before = { turn: 'b', melds: [{ id: 1, owner: 'a', hidden: false, cards: [2, 3, 4] }] };
    const after = { melds: [{ ...before.melds[0]!, cards: [1, 2, 3, 4] }] };
    expect(foreignLayoffs(before, after)).toEqual([1]);
    expect(foreignLayoffs({ ...before, turn: 'a' }, after)).toEqual([]);
  });
  it('does not mistake a new meld or a revealed secret for sapaw', () => {
    const meld = { id: 1, owner: 'a', hidden: false, cards: [2, 3, 4] };
    expect(foreignLayoffs({ turn: 'b', melds: [] }, { melds: [meld] })).toEqual([]);
    expect(foreignLayoffs({ turn: 'b', melds: [{ ...meld, hidden: true, cards: [] }] }, { melds: [meld] })).toEqual([]);
  });
});
