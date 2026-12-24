<script lang="ts">
  import PlayingCard from './PlayingCard.svelte';
  import { cardRow, CARD_RATIO, type CardRole, stageBasis } from '../lib/card-layout';
  import { orientation } from '../lib/orientation.svelte';

  interface Props {
    /** Rows from the back of the hand to the front: in Pusoy the top 3, then the middle 5, then the bottom 5. */
    rows: readonly (readonly number[])[];
    /** A label for each row, shown beside it (for example "Top · pair of Ks"). */
    labels?: readonly string[];
    selected?: number | null;
    onpick?: (card: number) => void;
    /** Rows to outline as a problem. */
    bad?: boolean;
    label?: string;
    maxW?: number;
    cardRole?: CardRole;
  }
  let { rows, labels = [], selected = null, onpick, bad = false, label, maxW = Infinity, cardRole = 'hand' }: Props = $props();

  /**
   * Several rows held in one hand, each row in front of the one above it, the way Pusoy players hold their
   * three hands: every card overlaps its neighbour so its corner shows, and every row covers the lower part of
   * the row behind it. Cards are as large as the box allows; the screen never scrolls.
   */
  let W = $state(0);
  let H = $state(0);
  const widest = $derived(Math.max(1, ...rows.map(r => r.length)));
  const layout = $derived.by(() => {
    if (!W || !H || !rows.length) return null;
    const labelWidth = labels.length ? Math.min(110, W * .22) : 0;
    const room = W - labelWidth - 4;
    const rowHeight = H / (1 + (rows.length - 1) * .32);
    const p = cardRow(room, rowHeight, widest, maxW, orientation.height, cardRole, !!onpick, stageBasis(orientation));
    const ch = p.width * CARD_RATIO;
    const vstep = rows.length > 1 ? Math.max(onpick ? 44 : 12, (H - ch - 4) / (rows.length - 1)) : 0;
    const used = p.width + (widest - 1) * p.step;
    return { offset: Math.max(0, (room - used) / 2), cw: p.width, step: p.step, vstep, top0: 2, labelX: used + 4 };
  });
</script>

<div class="held" class:bad bind:clientWidth={W} bind:clientHeight={H} role="group" aria-label={label}>
  {#if layout}
    {#each rows as row, ri (ri)}
      {@const y = layout.top0 + ri * layout.vstep}
      {#each row as c, i (c)}
        <span class="slot" data-held-card={c} style="left: {layout.offset + i * layout.step}px; top: {y}px; z-index: {ri * 20 + i}">
          <PlayingCard card={c} size={layout.cw} selected={selected === c} onclick={onpick ? () => onpick(c) : undefined} />
        </span>
      {/each}
      {#if labels[ri]}<span class="lab" class:foul={labels[ri]?.startsWith('✗')} class:fine={labels[ri]?.startsWith('✓')} style="left: {W - Math.min(110, W * .22)}px; top: {y + 2}px">{labels[ri]}</span>{/if}
    {/each}
  {/if}
</div>

<style>
  /* isolation keeps the cards' z-index inside this box, so pop-ups and menus stay above the hand */
  .held { isolation: isolate; position: relative; width: 100%; height: 100%; min-height: 0; border-radius: 12px; }
  .lab.foul { color: #ffb79e; font-weight: 700; }
  .lab.fine { color: var(--pos, #6fd49a); }
  .held.bad { outline: 2px solid color-mix(in srgb, #ff9a78 75%, transparent); outline-offset: 3px; }
  .slot { position: absolute; transition: left var(--pace-rearrange) ease, top var(--pace-rearrange) ease; }
  .lab { position: absolute; z-index: 100; width: min(110px, 22%); overflow-wrap: anywhere; padding: 2px; border-radius: 4px; background: var(--felt-900); font-size: .74rem; line-height: 1.25; color: var(--accent); }
  @media (prefers-reduced-motion: reduce) { .slot { transition: none; } }
</style>
