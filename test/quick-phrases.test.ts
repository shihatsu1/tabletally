import { describe, expect, it } from 'vitest';
import { parseClientMessage } from '../src/shared/protocol';

describe('canned quick phrases', () => {
  it('accepts the eight fixed ids without accepting free text', () => {
    for (const phrase of ['lucky', 'yes', 'finally', 'good-game', 'next-time', 'well-played', 'not-my-day', 'you-rock']) {
      expect(parseClientMessage({ t: 'react', phrase })).toEqual({ t: 'react', phrase });
    }
    for (const phrase of ['hello there', '', 'toString', '__proto__', 1, null, ['yes']]) {
      expect(parseClientMessage({ t: 'react', phrase })).toBeNull();
    }
  });
  it('rejects ambiguous reactions with both an emoji and phrase', () => {
    expect(parseClientMessage({ t: 'react', emoji: '👍', phrase: 'yes' })).toBeNull();
  });
});
