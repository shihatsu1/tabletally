import type { Snippet } from 'svelte';

/**
 * The header's centre slot. During a hand it shows the turn banner (registered by the table); between hands it shows
 * the hand-over actions (registered by PlayTable). One thing at a time, so feedback never lands on the table itself.
 * PlayScreen creates one and provides it with setContext('tt-banner', ...).
 */
export interface BannerSlot {
  notice: { text: string; kind: 'info' | 'error'; action?: { label: string; onclick: () => void } } | null;
  plaque: Snippet | null;
  handover: Snippet | null;
  /** The "Last hand" button, shown in the header when there is a previous hand to look at. */
  lastHand: Snippet | null;
}

export function createBannerSlot(): BannerSlot {
  const slot = $state<BannerSlot>({ notice: null, plaque: null, handover: null, lastHand: null });
  return slot;
}

const timers = new WeakMap<BannerSlot, ReturnType<typeof setTimeout>>();
export function clearNotice(slot: BannerSlot): void {
  clearTimeout(timers.get(slot));
  timers.delete(slot);
  slot.notice = null;
}

export function showNotice(slot: BannerSlot | undefined, text: string, kind: 'info' | 'error' = 'info', ms = 3000, action?: { label: string; onclick: () => void }): void {
  if (!slot) return;
  clearTimeout(timers.get(slot));
  slot.notice = { text, kind, action };
  timers.set(slot, setTimeout(() => { slot.notice = null; timers.delete(slot); }, ms));
}
