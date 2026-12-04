import { describe, expect, it } from 'vitest';
import { reasoned } from '../src/web/lib/reason';

describe('reasoned actions', () => {
  it('exposes a reason only when unavailable', () => {
    expect(reasoned(null)).toEqual({});
    expect(reasoned('Pick cards')).toEqual({ 'aria-disabled': 'true', 'data-reason': 'Pick cards' });
  });
});
