import type { Snippet } from 'svelte';

/**
 * The header's centre slot. During a hand it shows the turn banner (registered by the table); between hands it shows
 * the hand-over actions (registered by PlayTable). One thing at a time, so feedback never lands on the table itself.
 * PlayScreen creates one and provides it with setContext('tt-banner', ...).
 */
export interface BannerSlot {
  plaque: Snippet | null;
  handover: Snippet | null;
  /** The "Last hand" button, shown in the header when there is a previous hand to look at. */
  lastHand: Snippet | null;
}

export function createBannerSlot(): BannerSlot {
  const slot = $state<BannerSlot>({ plaque: null, handover: null, lastHand: null });
  return slot;
}
