import { describe, expect, it } from 'vitest';
import { CARD_RATIO, cardMinimum, cardRow, stageBasis } from '../src/web/lib/card-layout';
import { selectHandCard, sortLooseCards } from '../src/web/lib/hand-selection';

describe('readable card sizing', () => {
  it.each([[320, 0.151 * 320, 36, 30], [375, 0.151 * 375, 36 + 28 * (55 / 500), 30 + 22 * (55 / 500)], [820, 0.151 * 820, 0.098 * 820, 0.08 * 820]])('enforces the stage %i minimums in every state', (height, hand, table, result) => {
    for (const [role, minimum] of [['hand', hand], ['table', table], ['result', result]] as const) {
      expect(cardMinimum(height, role)).toBeCloseTo(minimum, 1);
      expect(cardRow(440, 8, 13, 20, height, role).width).toBeGreaterThanOrEqual(minimum);
    }
  });
  it.each([13, 14, 17])('overlaps %i interactive cards without shrinking or hiding their tap strips', count => {
    const row = cardRow(540, 112, count, 200, 320, 'hand', true);
    expect(row.width).toBeGreaterThanOrEqual(48);
    expect(row.step).toBeGreaterThanOrEqual(24);
    expect(row.width + (count - 1) * row.step).toBeLessThanOrEqual(540);
  });
  it('keeps tablet hands large and empty/single rows finite', () => {
    expect(cardRow(900, 220, 13, 200, 820, 'hand').width).toBeGreaterThanOrEqual(123);
  });
  it('sizes a hand card according to the stage share and card ratio on every screen', () => {
    for (const h of [320, 375, 430, 820]) expect((cardMinimum(h, 'hand') * CARD_RATIO) / h).toBeGreaterThanOrEqual(0.151 * CARD_RATIO);
    expect(cardRow(900, 220, 0, 200, 820, 'hand').step).toBe(0);
    expect(cardRow(900, 220, 1, 200, 820, 'hand').step).toBe(0);
  });
});

describe('stage basis', () => {
  it('is the stage height, except in a tall narrow window where it follows the width', () => {
    expect(stageBasis({ width: 844, height: 390 })).toBe(390);
    expect(stageBasis({ width: 1180, height: 820 })).toBeCloseTo(802.4, 1);
    expect(stageBasis({ width: 390, height: 844 })).toBeCloseTo(265.2, 1);
    // 13 cards still fit across a 390 px wide window
    const w = cardMinimum(844, 'hand', stageBasis({ width: 390, height: 844 }));
    expect(w + 12 * 24).toBeLessThanOrEqual(390);
  });
});

describe('in-hand meld selection', () => {
  const groups = [[0, 1, 2], [13, 14, 15]];
  it('selects the whole group, narrows to the tapped card, then deselects it', () => {
    const whole = selectHandCard([], 1, groups);
    expect(whole).toEqual([0, 1, 2]);
    const single = selectHandCard(whole, 1, groups);
    expect(single).toEqual([1]);
    expect(selectHandCard(single, 1, groups)).toEqual([]);
  });
  it('replaces unrelated picks so a meld or single-card action is ready immediately', () => {
    expect(selectHandCard([40, 0], 1, groups)).toEqual([0, 1, 2]);
    expect(selectHandCard([40, 0, 1, 2], 2, groups)).toEqual([2]);
  });
  it('toggles ungrouped cards individually', () => {
    expect(selectHandCard([40], 41, groups)).toEqual([40, 41]);
    expect(selectHandCard([40, 41], 40, groups)).toEqual([41]);
  });
  it('sorts loose cards by A..K with suit ties, or by S H D C with rank inside suits', () => {
    const cards = [51, 14, 26, 0, 13, 2, 1];
    expect(sortLooseCards(cards, 'rank')).toEqual([0, 13, 26, 1, 14, 2, 51]);
    expect(sortLooseCards(cards, 'suit')).toEqual([0, 1, 2, 13, 14, 26, 51]);
    expect(cards).toEqual([51, 14, 26, 0, 13, 2, 1]);
  });
});
