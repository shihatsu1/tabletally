import { describe, expect, it } from 'vitest';
import { cardBackSvg, cardFaceSvg } from '../src/web/lib/card-art';

describe('in-house card art', () => {
  it('draws 52 distinct non-empty faces', () => {
    const faces = Array.from({ length: 52 }, (_, card) => cardFaceSvg(card % 13 + 1, Math.floor(card / 13)));
    expect(faces.every(face => face.length > 0)).toBe(true);
    expect(new Set(faces).size).toBe(52);
  });
  it('draws one big symbol plus the corner suit on every number card, whatever the number', () => {
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 1; rank <= 10; rank++) {
        expect(cardFaceSvg(rank, suit).match(/<path\b[^>]*\btransform=/g)?.length).toBe(2);
      }
    }
  });
  it('gives only J, Q and K a face of their own', () => {
    for (let suit = 0; suit < 4; suit++) {
      for (let rank = 1; rank <= 13; rank++) expect(cardFaceSvg(rank, suit).includes('<ellipse')).toBe(rank >= 11);
    }
  });
  it('uses no IDs in any face (many cards share one page)', () => {
    for (let card = 0; card < 52; card++) expect(cardFaceSvg(card % 13 + 1, Math.floor(card / 13))).not.toMatch(/\bid\s*=/);
  });
  it('has no IDs in the shared card back', () => {
    expect(cardBackSvg()).not.toMatch(/\bid\s*=/);
  });
});
