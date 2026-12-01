/** Selecting a suggestion lifts the group; another tap narrows it for discard/sapaw. */
export function selectHandCard(picked: readonly number[], card: number, groups: readonly (readonly number[])[]): number[] {
  const group = groups.find(cards => cards.includes(card));
  if (group?.every(c => picked.includes(c))) return [card];
  if (picked.includes(card)) return picked.filter(c => c !== card);
  return group ? [...group] : [...picked, card];
}

/** Card ids are suit-major, S H D C, with ranks A..K inside each suit. */
export function sortLooseCards(cards: readonly number[], order: 'rank' | 'suit'): number[] {
  return [...cards].sort(order === 'suit' ? (a, b) => a - b : (a, b) => a % 13 - b % 13 || a - b);
}
