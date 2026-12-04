import { describe, expect, it } from 'vitest';
import { computeZones, type ZoneGame } from '../src/web/lib/zones';

const games: ZoneGame[] = ['pusoy-dos', 'pusoy', 'tong-its', 'poker'];
const sizes = [[568, 320, 0], [667, 375, 0], [740, 340, 0], [844, 390, 21], [932, 430, 21], [667, 375, 0], [844, 390, 21], [1180, 820, 0], [1180, 820, 0], [1280, 800, 0]];

describe('zone budgets', () => {
  it('fits the smallest Tong-its stage with the stated budget', () => {
    expect(computeZones({ width: 568, height: 320, game: 'tong-its' }).table).toMatchObject({ zone: 258, inner: 246, need: 70, fits: true });
  });
  it('retains the Tong-its bleed on a notched phone', () => {
    const result = computeZones({ width: 844, height: 390, bottomInset: 21, game: 'tong-its' });
    expect(result.hand.bleed).toBe(.22);
    expect(result.table.fits).toBe(true);
    expect(computeZones({ width: 844, height: 390, bottomInset: 21, game: 'pusoy-dos' }).hand.bleed).toBe(0);
  });
  it.each(sizes)('checks all game budgets for %ix%i', (width, height, bottomInset) => {
    for (const game of games) {
      const result = computeZones({ width, height, bottomInset, game });
      expect(result.hand.zone).toBe(Math.round(result.hand.cardHeight * (1 - result.hand.bleed)) + result.hand.lift);
      expect(result.hand.bleed).toBeLessThanOrEqual(.22);
      expect(result.table.zone).toBeGreaterThanOrEqual(0);
      expect(result.table.fits).toBe(true);
    }
  });
});
