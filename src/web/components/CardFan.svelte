<script lang="ts">
  import PlayingCard from './PlayingCard.svelte';
  import { cardRow, CARD_RATIO, type CardRole, stageBasis } from '../lib/card-layout';
  import { orientation } from '../lib/orientation.svelte';

  interface Props {
    /** Cards to show; null entries are face-down. */
    cards: readonly (number | null)[];
    selected?: readonly number[];
    /** Cards to light up as a suggestion; they also rise a little. */
    hinted?: readonly number[];
    onpick?: (card: number) => void;
    /** Widest a card may be, in px. */
    maxW?: number;
    /** Legacy prop: rows are always straight. */
    spread?: number;
    cardRole?: CardRole;
    /** Legacy prop: groups are now distinguished by tint rather than extra gaps. */
    gaps?: readonly number[];
    label?: string;
    groups?: readonly (readonly number[])[];
    dimmed?: readonly number[];
    aceTag?: string;
  }
  let { cards, selected = [], hinted = [], onpick, maxW = 200, cardRole = 'hand', label, groups = [], dimmed = [], aceTag }: Props = $props();

  // Every hand and reveal is a level row. The legacy spread/gaps props are accepted for callers.
  const LIFT = .2;
  let W = $state(0);
  let H = $state(0);
  const n = $derived(cards.length);
  const layout = $derived.by(() => {
    if (W === 0 || H === 0 || n === 0) return null;
    const p = cardRow(W, H, n, maxW, orientation.height, cardRole, !!onpick, stageBasis(orientation));
    const start = Math.max(0, (W - p.width - (n - 1) * p.step) / 2);
    return cards.map((_, i) => ({ x: start + i * p.step, y: Math.max(onpick ? p.width * LIFT : 0, H - p.width * CARD_RATIO - 2), cw: p.width }));
  });
</script>

<div class="fan" bind:clientWidth={W} bind:clientHeight={H} role="group" aria-label={label}>
  {#if layout}
    {#each cards as c, i (c ?? `b${i}`)}
      {@const p = layout[i]!}
      {@const sel = c !== null && selected.includes(c)}
      {@const hint = c !== null && !sel && hinted.includes(c)}
      <span class="slot" class:muted={c !== null && dimmed.includes(c)} style="--tint: {['#e86a9470', '#4aadeb70', '#ac83e570', '#e9ba5370'][Math.max(0, groups.findIndex(g => c !== null && g.includes(c))) % 4]}; width: {p.cw}px; transform: translate({p.x}px, {p.y - (sel ? p.cw * LIFT : hint ? p.cw * LIFT * 0.6 : 0)}px); z-index: {i}">
        <PlayingCard card={c} size={p.cw} selected={sel} {hint} onclick={onpick && c !== null ? () => onpick(c) : undefined} />
        {#if groups.some(g => c !== null && g.includes(c))}<span class="group-tint" aria-hidden="true"></span>{/if}
        {#if aceTag && c !== null && c % 13 === 0}<span class="ace-tag" title={aceTag}><span class="sr-only">{aceTag}</span><span aria-hidden="true">●</span></span>{/if}
      </span>
    {/each}
  {/if}
</div>

<style>
  .fan { isolation: isolate; position: relative; width: 100%; height: 100%; min-height: 40px; }
  .group-tint { position: absolute; inset: 0; background: var(--tint); border-radius: 5px; pointer-events: none; }
  .ace-tag { position: absolute; left: 3px; bottom: 5px; width: 18px; height: 18px; border: 2px dashed #1d1608; border-radius: 50%; background: #f4cc68; color: #1d1608; display: grid; place-items: center; pointer-events: none; font-size: 9px; }
  .muted { opacity: .4; }
  /* while the flying copy is on its way, the tint and the tag wait with the hidden card */
  .slot:has(:global(.animation-arriving)) > .group-tint, .slot:has(:global(.animation-arriving)) > .ace-tag { visibility: hidden; }
  .slot { position: absolute; left: 0; top: 0; transform-origin: 50% 50%; transition: transform .18s cubic-bezier(.34, 1.56, .64, 1); }
  @media (prefers-reduced-motion: reduce) { .slot { transition: none; } }
</style>
