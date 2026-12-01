export type CardRole = 'hand' | 'table' | 'result';
export const CARD_RATIO = 1.4536;

/** Minimums interpolate between the smallest landscape phone and the owner's tablet. */
export function cardMinimum(stageHeight: number, role: CardRole): number {
  const scale = Math.max(0, Math.min(1, (stageHeight - 320) / 500));
  const [phone, tablet] = { hand: [48, 80], table: [36, 64], result: [30, 52] }[role] as [number, number];
  return phone + (tablet - phone) * scale;
}

/** A straight row uses overlap before reducing card size. Interactive strips never fall below 24px. */
export function cardRow(availableWidth: number, availableHeight: number, count: number, maxWidth: number, stageHeight: number, role: CardRole, interactive = false): { width: number; step: number } {
  const minimum = cardMinimum(stageHeight, role);
  const strip = interactive ? 24 : minimum * .24;
  const width = Math.max(minimum, Math.min(maxWidth, (availableHeight - 4) / (CARD_RATIO + (interactive ? .2 : 0)), availableWidth - Math.max(0, count - 1) * strip));
  return { width, step: count > 1 ? Math.max(strip, Math.min(width * .7, (availableWidth - width) / (count - 1))) : 0 };
}
