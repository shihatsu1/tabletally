export interface ScrubCard { left: number; width: number }

/** Cards are ordered left to right; an empty hand has no target (-1). */
export function cardAt(x: number, cards: readonly ScrubCard[]): number {
  for (let i = cards.length - 1; i > 0; i--) {
    if (x >= cards[i]!.left) return i;
  }
  return cards.length ? 0 : -1;
}

export function scrubTarget(prevIndex: number, x: number, cards: readonly ScrubCard[], hysteresisPx = 6): number {
  if (!cards.length) return -1;
  const previous = Math.max(0, Math.min(cards.length - 1, prevIndex));
  const target = cardAt(x, cards);
  if (target > previous && x <= cards[previous + 1]!.left + hysteresisPx) return previous;
  if (target < previous && x >= cards[previous]!.left - hysteresisPx) return previous;
  return target;
}

/** Preview dimensions retain the card's aspect ratio. Container must accommodate the preview. */
export function scrubPreviewRect(index: number, cards: readonly ScrubCard[], cardHeight: number, containerWidth: number): { left: number; width: number; height: number } {
  const card = cards[index];
  if (!card) throw new RangeError('Card index is out of range');
  const stripEnd = index + 1 < cards.length ? cards[index + 1]!.left : card.left + card.width;
  const width = Math.min(containerWidth, card.width * 1.6);
  const left = Math.max(0, Math.min(containerWidth - width, (card.left + stripEnd - width) / 2));
  return { left, width, height: cardHeight * width / card.width };
}
