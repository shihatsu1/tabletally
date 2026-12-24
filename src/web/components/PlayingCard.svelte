<script lang="ts">
  import { RANK_LABELS, rankOf, suitOf } from '../../games/cards';
  import { CARD_RATIO, cardFaceSvg, cardBackSvg } from '../lib/card-art';
  import { t } from '../lib/i18n.svelte';

  interface Props {
    /** 0..51, or null for a face-down card. */
    card: number | null;
    selected?: boolean;
    /** Lit up as a suggestion (for example the cards the top discard would meld with). */
    hint?: boolean;
    /** Width in px. Height follows the real card ratio. */
    size?: number;
    flip?: boolean;
    onclick?: () => void;
  }
  let { card, selected = false, hint = false, size = 46, flip = false, onclick }: Props = $props();

  // Drop the flip styling as soon as the turn is done: a browser can keep painting the card blank while the finished animation stays on it.
  let turnedFor = $state<number | null>(null);
  const turning = $derived(flip && card !== null && turnedFor !== card);
  const turned = (e: AnimationEvent) => { if (e.target === e.currentTarget) turnedFor = card; };

  const SUIT_KEY = ['spades', 'hearts', 'diamonds', 'clubs'];
  const rank = $derived(card === null ? '' : (RANK_LABELS[rankOf(card) - 1] ?? ''));
  const suit = $derived(card === null ? 0 : suitOf(card));
  const label = $derived(card === null ? t('card.back') : t('card.name', { rank, suit: t(`card.${SUIT_KEY[suit]}`) }));
  const artwork = $derived(card === null ? cardBackSvg() : cardFaceSvg(rankOf(card), suit));
</script>

{#snippet face()}
  <svg viewBox="0 0 100 134" aria-hidden="true">{@html artwork}</svg>
{/snippet}

{#if onclick}
  <button type="button" data-animation-card={card} class="card" class:selected class:hint style="--cw: {size}px; --ratio: {CARD_RATIO}" aria-pressed={selected} aria-label={label} {onclick}>{@render face()}</button>
{:else}
  <span data-animation-card={card} class="card" class:flipping={turning} class:selected class:hint style="--cw: {size}px; --ratio: {CARD_RATIO}" role="img" aria-label={label} onanimationend={turned}>{@render face()}{#if turning}<svg class="flip-back" viewBox="0 0 100 134" aria-hidden="true">{@html cardBackSvg()}</svg>{/if}</span>
{/if}

<style>
  .card {
    /* margin: 0 because the page-wide .card panel style would otherwise push every playing card down 14 px */
    position: relative; display: block; flex: none; overflow: hidden; margin: 0;
    width: var(--cw); height: calc(var(--cw) * var(--ratio)); padding: 0; min-height: 0;
    border-radius: calc(var(--cw) * .08); border: 1px solid #b9b2a0; background: #fff;
    box-shadow: -1px 2px 5px rgba(0,0,0,.4); cursor: default; color: #1d1608;
  }
  .flipping { animation: turn-card var(--pace-flip) ease-in-out; }
  .flip-back { position: absolute; inset: 0; animation: turn-back var(--pace-flip) step-end both; }
  @keyframes turn-card { 50% { transform: scaleX(0); } }
  @keyframes turn-back { 50%, 100% { visibility: hidden; } }
  @media (prefers-reduced-motion: reduce) { .flip-back { display: none; } }
  button.card { cursor: pointer; }
  .hint { border-color: var(--pos); box-shadow: 0 0 0 3px var(--pos); }
  .selected { border-color: var(--brass); box-shadow: 0 0 0 3px var(--brass), 0 6px 14px rgba(0,0,0,.5); }
  svg { display: block; width: 100%; height: 100%; pointer-events: none; }
</style>
