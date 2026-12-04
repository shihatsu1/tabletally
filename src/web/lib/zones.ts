/**
 * Zone arithmetic does not model the narrow unrotated two-row strip, top safe-area padding,
 * or result and arrange variants. A fits result does not establish that those layouts fit.
 */
import { CARD_RATIO, cardMinimum, stageBasis } from './card-layout';

export type ZoneGame = 'pusoy-dos' | 'pusoy' | 'tong-its' | 'poker';

export function tongItsHandShare(height: number): number {
  return height <= 340 ? .27 : height < 700 ? .30 : .22;
}

export function handBleed(game: ZoneGame, height: number): number {
  // Tong-its' tall hand (0.27 to 0.30 of the stage height) may run off the bottom edge by up to 22% on every phone; tablets need none
  return game === 'tong-its' && height < 700 ? .22 : 0;
}

export function computeZones({ width, height, bottomInset = 0, game }: { width: number; height: number; bottomInset?: number; game: ZoneGame }) {
  const header = 44;
  const opponents = height <= 340 ? 46 : Math.max(46, Math.min(60, Math.round(.15 * height)));
  const strip = Math.max(48, Math.min(56, Math.round(.13 * height)));
  const cardHeight = Math.round(height * (game === 'tong-its' ? tongItsHandShare(height) : .22));
  const cardWidth = Math.max(48, Math.round(cardHeight / CARD_RATIO));
  const lift = Math.round(cardHeight * .1376);
  const bleed = handBleed(game, height);
  const handZone = Math.round(cardHeight * (1 - bleed)) + lift;
  const rim = height <= 340 ? 6 : 8;
  const zone = height - header - opponents - strip - handZone - 16 - Math.max(4, bottomInset);
  const inner = zone - 2 * rim;
  const need = Math.round(cardMinimum(height, 'table', stageBasis({ width, height })) * CARD_RATIO) + 18;
  return { header, opponents, strip, hand: { cardHeight, cardWidth, bleed, lift, zone: handZone }, table: { zone, inner, need, fits: inner >= need }, rim };
}
