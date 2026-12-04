import { describe, expect, it } from 'vitest';
import { formatCompact } from '../src/web/lib/format';

describe('formatCompact', () => {
  it.each([[0, '0'], [-1234, '-1,234'], [9999, '9,999'], [10000, '10k'], [99999, '100k'], [100000, '100k'], [123456, '123k'], [999499, '999k'], [999500, '1M'], [999999, '1M'], [1234567, '1.2M'], [10000000, '10M'], [-10000000, '-10M'], [1e9, '1B'], [1e12, '1T']] as const)('formats %i as %s', (n, expected) => {
    expect(formatCompact(n)).toBe(expected);
  });
  it('uses at most five characters for abbreviated integers', () => {
    for (let n = 0; n <= 1e12; n = Math.floor(n * 1.001) + 1) {
      expect(formatCompact(n).length).toBeLessThanOrEqual(5);
      expect(formatCompact(-n).slice(1).length).toBeLessThanOrEqual(5);
    }
  });
});
