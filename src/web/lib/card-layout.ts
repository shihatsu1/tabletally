export type CardRole = 'hand' | 'table' | 'result';
import { CARD_RATIO } from './card-art';
export { CARD_RATIO } from './card-art';

/**
 * Card width as a fraction of the stage height, measured from four commercial card apps (2026-12-03): a hand card is about
 * 0.22 of the screen height tall (0.151 wide at our card shape), table piles and boards about 0.65 of that, melds and
 * result cards about 0.53 of it. Sizing from the height keeps cards the same share of a landscape phone and of a tablet.
 */
export const CARD_SHARE: Readonly<Record<CardRole, number>> = { hand: 0.151, table: 0.098, result: 0.08 };

/**
 * The length the card shares are taken from: the stage height, but never more than about two thirds of its width, so a
 * tall narrow window (an upright desktop window, where the stage is not turned) cannot ask for cards wider than the screen.
 */
export const stageBasis = (stage: { width: number; height: number }): number => Math.min(stage.height, stage.width * 0.68);

/** Minimums: the larger of the old floor (smallest phone to the owner's tablet) and the share of the stage basis. */
export function cardMinimum(stageHeight: number, role: CardRole, basis = stageHeight): number {
  const scale = Math.max(0, Math.min(1, (stageHeight - 320) / 500));
  const [phone, tablet] = { hand: [48, 80], table: [36, 64], result: [30, 52] }[role] as [number, number];
  return Math.max(phone + (tablet - phone) * scale, CARD_SHARE[role] * basis);
}

/** A straight row uses overlap before reducing card size. Interactive strips never fall below 24px. */
export function cardRow(availableWidth: number, availableHeight: number, count: number, maxWidth: number, stageHeight: number, role: CardRole, interactive = false, basis = stageHeight): { width: number; step: number } {
  const minimum = cardMinimum(stageHeight, role, basis);
  const strip = interactive ? 24 : minimum * .24;
  const width = Math.max(minimum, Math.min(maxWidth, (availableHeight - 4) / (CARD_RATIO * (interactive ? 1.1376 : 1)), availableWidth - Math.max(0, count - 1) * strip));
  return { width, step: count > 1 ? Math.max(strip, Math.min(width * .7, (availableWidth - width) / (count - 1))) : 0 };
}
