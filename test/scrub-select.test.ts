import { describe, expect, it } from 'vitest';
import { cardAt, scrubPreviewRect, scrubTarget } from '../src/web/lib/scrub-select';

const cards = Array.from({ length: 13 }, (_, i) => ({ left: 10 + i * 24, width: 60 }));
describe('scrub selection', () => {
  it('uses exposed strips with clamped edges', () => {
    expect(cardAt(-100, cards)).toBe(0);
    expect(cardAt(33.99, cards)).toBe(0);
    expect(cardAt(34, cards)).toBe(1);
    expect(cardAt(1000, cards)).toBe(12);
    expect(cardAt(0, [])).toBe(-1);
    for (let i = 0; i < cards.length; i++) expect(cardAt(cards[i]!.left, cards)).toBe(i);
  });
  it('requires movement beyond hysteresis in either direction', () => {
    expect(scrubTarget(0, 40, cards)).toBe(0);
    expect(scrubTarget(0, 40.01, cards)).toBe(1);
    expect(scrubTarget(1, 28, cards)).toBe(1);
    expect(scrubTarget(1, 27.99, cards)).toBe(0);
    expect(scrubTarget(0, cards[8]!.left + 1, cards)).toBe(8);
  });
  it('keeps previews inside the container', () => {
    for (const index of [0, 12]) {
      const rect = scrubPreviewRect(index, cards, 90, 370);
      expect(rect.width).toBe(96);
      expect(rect.height).toBe(144);
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.left + rect.width).toBeLessThanOrEqual(370);
    }
  });
});
