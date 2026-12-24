<script lang="ts">
  import type { TiMeldView } from '../../../games/tong-its/engine';
  import { CARD_RATIO, cardMinimum, cardRow, stageBasis } from '../../lib/card-layout';
  import { orientation } from '../../lib/orientation.svelte';
  import { t } from '../../lib/i18n.svelte';
  import PlayingCard from '../../components/PlayingCard.svelte';
  let { melds, blocked, gold, newest, canAdd, layoff, label, compact = false }: {
    melds: TiMeldView[]; compact?: boolean; blocked: boolean; gold: readonly number[]; newest: number | null;
    canAdd: (m: TiMeldView) => boolean; layoff: (id: number) => void; label: (m: TiMeldView) => string;
  } = $props();
  let width = $state(0), height = $state(0);
  // Every meld is always shown. When they do not fit in one row at the card floor they wrap onto more rows that
  // overlap vertically like a stacked hand (the index corner stays visible); no card is shrunk below its floor.
  const gap = $derived(compact ? 6 : 14);
  const minW = $derived(cardMinimum(orientation.height, 'result', stageBasis(orientation)));
  /** The visible strip of each overlapped card is the same at every card size, so a bigger card never needs more room than the fit assumed. */
  const strip = $derived(minW * (compact ? .32 : .34));
  const extra = (m: TiMeldView, w: number): number => canAdd(m) ? Math.max(0, 44 - (w + (m.size - 1) * strip)) : 0;
  const span = (m: TiMeldView, w: number): number => w + (m.size - 1) * strip + extra(m, w);
  const rows = $derived.by(() => {
    const out: TiMeldView[][] = [[]];
    if (width === 0) { out[0] = [...melds]; return out; }
    let used = 0;
    for (const m of melds) {
      const need = span(m, minW);
      const cur = out[out.length - 1]!;
      if (cur.length > 0 && used + gap + need > width) { out.push([m]); used = need; }
      else { used += (cur.length > 0 ? gap : 0) + need; cur.push(m); }
    }
    return out;
  });
  const single = $derived(rows.length === 1);
  const count = $derived(melds.reduce((n, m) => n + m.size, 0));
  // one row: the cards may grow to use the height (as before); several rows: the floor size
  const size = $derived.by(() => {
    if (!single) return minW;
    const available = width - Math.max(0, melds.length - 1) * gap - melds.reduce((n, m) => n + extra(m, minW), 0);
    const step = strip;
    const widthToFit = melds.length ? (available - Math.max(0, count - melds.length) * step) / melds.length : minW;
    const maxWidth = compact ? Math.min(widthToFit, minW * 1.3) : widthToFit;
    return cardRow(available, height, count, Math.max(minW, maxWidth), orientation.height, 'result', false, stageBasis(orientation)).width;
  });
  const step = $derived(strip);
  const cardH = $derived(size * CARD_RATIO);
  const pitch = $derived(rows.length > 1 ? Math.max(cardH * .34, Math.min(cardH + 4, (height - cardH) / (rows.length - 1))) : 0);
  const top0 = $derived(Math.max(0, (height - cardH - (rows.length - 1) * pitch) / 2));
  /** More rows than the area is tall even at the closest overlap: the area scrolls, so every meld and layoff target stays reachable. */
  const needsScroll = $derived(rows.length > 1 && top0 + cardH + (rows.length - 1) * pitch > height + 1);
  const placed = $derived.by(() => {
    const list: { m: TiMeldView; left: number; top: number; z: number }[] = [];
    let z = 0;
    rows.forEach((row, ri) => {
      let x = 0;
      for (const m of row) {
        list.push({ m, left: x, top: top0 + ri * pitch, z: z++ });
        x += span(m, size) + gap;
      }
    });
    return list;
  });
</script>
<!-- svelte-ignore a11y_no_noninteractive_tabindex: a scrolling meld area must be reachable by keyboard -->
<div class="owner-melds" class:scroll={needsScroll} tabindex={needsScroll ? 0 : undefined} bind:clientWidth={width} bind:clientHeight={height}>
  {#each placed as { m, left, top, z } (m.id)}
    {#snippet cards()}
      {#each Array.from({ length: m.size }, (_, i) => m.cards[i] ?? null) as c, i (c ?? `hidden-${i}`)}
        <span class="meld-card" class:gold={c !== null && gold.includes(c)} style="--cw: {size}px"><PlayingCard card={c} {size} /></span>
      {/each}
      {#if blocked}<span class="blocked" role="img" aria-label={t('tong.play.drawBlocked')}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM2 2l20 20" fill="none" stroke="currentColor" stroke-width="2" /></svg></span>{/if}
    {/snippet}
    {#if canAdd(m)}
      <button type="button" style="left: {left}px; top: {top}px; --step: {step}px; --size: {size}px; z-index: {z}" data-animation-meld={m.id} class="meld target" class:newest={newest === m.id} aria-label={label(m)} onclick={() => layoff(m.id)}>{@render cards()}</button>
    {:else}
      <span style="left: {left}px; top: {top}px; --step: {step}px; --size: {size}px; z-index: {z}" data-animation-meld={m.id} class="meld" class:newest={newest === m.id} role="group" aria-label={label(m)}>{@render cards()}</span>
    {/if}
  {/each}
</div>
<style>
  .owner-melds.scroll { overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }
  .owner-melds { width: 100%; height: 100%; min-width: 0; min-height: 0; position: relative; }
  .meld { position: absolute; display: inline-flex; padding: 0; border: 0; background: transparent; border-radius: 5px; }
  .meld-card { position: relative; display: block; }
  .meld-card + .meld-card { margin-left: calc(var(--step) - var(--size)); }
  .gold::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: #e8ae4266; pointer-events: none; }
  .blocked { position: absolute; right: 1px; top: 1px; z-index: 2; color: #fff0c7; background: #472619; border-radius: 50%; padding: 2px; pointer-events: none; }
  .target { min-width: 44px; min-height: 44px; outline: 3px solid #ff8eb6; outline-offset: 2px; cursor: pointer; }
  .newest { animation: meld-flash .65s ease-out 1; }
  @keyframes meld-flash { 50% { filter: brightness(1.6); } }
  @media (prefers-reduced-motion: reduce) { .newest { animation: none; } }
</style>
