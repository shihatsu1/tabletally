import { CARD_RATIO } from './card-layout';

/** A flat hand keeps its card height when the row gets narrow, overlapping further instead of shrinking. */
export function flatHand(width: number, height: number, count: number, maxWidth: number): { width: number; step: number } {
  const cw = Math.max(0, Math.min(maxWidth, width, (height - 4) / (CARD_RATIO * 1.1376)));
  return { width: cw, step: count > 1 ? Math.min(cw * .62, Math.max(0, (width - cw - 4) / (count - 1))) : 0 };
}

/** Largest card width whose overlapping melds wrap inside an owner's available felt. */
export function fitMelds(counts: readonly number[], width: number, height: number): number {
  for (let cw = Math.min(110, height / CARD_RATIO); cw > 0; cw -= .5) {
    let rows = 1, used = 0;
    let fits = true;
    for (const n of counts) {
      const w = cw * (1 + (Math.max(1, n) - 1) * .42);
      if (w > width) { fits = false; break; }
      if (used && used + 6 + w > width) { rows++; used = 0; }
      used += (used ? 6 : 0) + w;
    }
    if (fits && rows * cw * CARD_RATIO + (rows - 1) * 6 <= height) return cw;
  }
  return 0;
}

interface PublicMeld { id: number; owner: string; hidden: boolean; cards: readonly number[] }
/** Attribute additions using the actor before a move, never a new meld or a secret being revealed. */
export function foreignLayoffs(before: { turn: string; melds: readonly PublicMeld[] }, after: { melds: readonly PublicMeld[] }): number[] {
  return after.melds.flatMap(m => {
    const old = before.melds.find(p => p.id === m.id);
    return old && !old.hidden && before.turn !== m.owner ? m.cards.filter(c => !old.cards.includes(c)) : [];
  });
}
