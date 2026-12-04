<script lang="ts">
  import type { TiMeldView } from '../../../games/tong-its/engine';
  import { cardMinimum, cardRow, stageBasis } from '../../lib/card-layout';
  import Sheet from '../../components/Sheet.svelte';
  import { orientation } from '../../lib/orientation.svelte';
  import { t } from '../../lib/i18n.svelte';
  import PlayingCard from '../../components/PlayingCard.svelte';
  let { melds, blocked, gold, newest, canAdd, layoff, label }: {
    melds: TiMeldView[]; blocked: boolean; gold: readonly number[]; newest: number | null;
    canAdd: (m: TiMeldView) => boolean; layoff: (id: number) => void; label: (m: TiMeldView) => string;
  } = $props();
  let width = $state(0), height = $state(0);
  // When the melds cannot fit at the card floor, the rest collapse into a "+N" chip that opens all of them (no card is shrunk below its floor)
  const MELD_GAP_FOR_FIT = 14;
  const minW = $derived(cardMinimum(orientation.height, 'result', stageBasis(orientation)));
  const extra = (m: TiMeldView): number => canAdd(m) ? Math.max(0, 44 - (minW + (m.size - 1) * minW * .24)) : 0;
  const need = (list: TiMeldView[]): number => list.reduce((n, m) => n + minW + (m.size - 1) * minW * .24 + extra(m), 0) + Math.max(0, list.length - 1) * MELD_GAP_FOR_FIT;
  const shown = $derived.by(() => {
    if (width === 0) return melds;
    for (let k = melds.length; k >= 0; k--) if (need(melds.slice(0, k)) + (k < melds.length ? 52 : 0) <= width) return melds.slice(0, k);
    return [];
  });
  const hiddenCount = $derived(melds.length - shown.length);
  let allOpen = $state(false);
  const count = $derived(shown.reduce((n, m) => n + m.size, 0));
  // each meld keeps a visible gap from the next, so two of them never read as one long run
  const MELD_GAP = 14;
  const row = $derived.by(() => {
    const available = width - (hiddenCount > 0 ? 52 : 0) - Math.max(0, shown.length - 1) * MELD_GAP - shown.reduce((n, m) => n + extra(m), 0);
    const step = minW * .24;
    const maxWidth = shown.length ? (available - Math.max(0, count - shown.length) * step) / shown.length : minW;
    const fitted = cardRow(available, height, count, Math.max(minW, maxWidth), orientation.height, 'result', false, stageBasis(orientation));
    return { width: fitted.width, step };
  });
  const size = $derived(row.width);
</script>
<div class="owner-melds" bind:clientWidth={width} bind:clientHeight={height}>
  {#each shown as m, mi (m.id)}
    {@const start = shown.slice(0, mi).reduce((n, m) => n + m.size, 0)}
    {#snippet cards()}
      {#each Array.from({ length: m.size }, (_, i) => m.cards[i] ?? null) as c, i (c ?? `hidden-${i}`)}
        <span class="meld-card" class:gold={c !== null && gold.includes(c)} style="--cw: {size}px"><PlayingCard card={c} {size} /></span>
      {/each}
      {#if blocked}<span class="blocked" role="img" aria-label={t('tong.play.drawBlocked')}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM2 2l20 20" fill="none" stroke="currentColor" stroke-width="2" /></svg></span>{/if}
    {/snippet}
    {#if canAdd(m)}
      <button type="button" style="left: {start * row.step + mi * (MELD_GAP + size - row.step) + shown.slice(0, mi).reduce((n, item) => n + extra(item), 0)}px; --step: {row.step}px; --size: {size}px; z-index: {mi}" data-animation-meld={m.id} class="meld target" class:newest={newest === m.id} aria-label={label(m)} onclick={() => layoff(m.id)}>{@render cards()}</button>
    {:else}
      <span style="left: {start * row.step + mi * (MELD_GAP + size - row.step) + shown.slice(0, mi).reduce((n, item) => n + extra(item), 0)}px; --step: {row.step}px; --size: {size}px; z-index: {mi}" data-animation-meld={m.id} class="meld" class:newest={newest === m.id} role="group" aria-label={label(m)}>{@render cards()}</span>
    {/if}
  {/each}
  {#each melds.slice(shown.length) as m (m.id)}<span class="meld ghostmeld" data-animation-meld={m.id} aria-hidden="true"></span>{/each}
  {#if hiddenCount > 0}<button type="button" class="more" aria-label={t('tong.play.moreMelds', { n: hiddenCount })} onclick={() => (allOpen = true)}>+{hiddenCount}</button>{/if}
</div>
{#if allOpen}
  <Sheet title={t('tong.play.allMelds')} onclose={() => (allOpen = false)}>
    <div class="all">
      {#each melds as m (m.id)}
        {#if canAdd(m)}
          <button type="button" class="allmeld target" aria-label={label(m)} onclick={() => { allOpen = false; layoff(m.id); }}>{#each Array.from({ length: m.size }, (_, i) => m.cards[i] ?? null) as c, i (c ?? `h${i}`)}<PlayingCard card={c} size={minW + 8} />{/each}</button>
        {:else}
          <span class="allmeld" role="group" aria-label={label(m)}>{#each Array.from({ length: m.size }, (_, i) => m.cards[i] ?? null) as c, i (c ?? `h${i}`)}<PlayingCard card={c} size={minW + 8} />{/each}</span>
        {/if}
      {/each}
    </div>
  </Sheet>
{/if}
<style>
  .owner-melds { width: 100%; height: 100%; min-width: 0; min-height: 0; position: relative; }
  .meld { position: absolute; top: 50%; transform: translateY(-50%); display: inline-flex; padding: 0; border: 0; background: transparent; border-radius: 5px; }
  .ghostmeld { right: 0; width: 44px; height: 44px; opacity: 0; pointer-events: none; }
  .meld-card { position: relative; display: block; }
  .meld-card + .meld-card { margin-left: calc(var(--step) - var(--size)); }
  .gold::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: #e8ae4266; pointer-events: none; }
  .more { position: absolute; right: 0; top: 50%; transform: translateY(-50%); min-width: 44px; min-height: 44px; border-radius: 50%; padding: 0; font: 800 .9rem var(--font-display); color: var(--cream); background: var(--felt-900); border: 2px solid var(--brass); }
  .all { display: flex; flex-wrap: wrap; gap: 10px; }
  .allmeld { display: inline-flex; padding: 0; border: 0; background: none; }
  .allmeld :global(.card + .card) { margin-left: -14px; }
  .blocked { position: relative; align-self: center; margin-left: 4px; color: #fff0c7; background: #472619; border-radius: 50%; padding: 2px; pointer-events: none; }
  .target { min-width: 44px; min-height: 44px; outline: 3px solid #ff8eb6; outline-offset: 2px; cursor: pointer; }
  .newest { animation: meld-flash .65s ease-out 1; }
  @keyframes meld-flash { 50% { filter: brightness(1.6); } }
  @media (prefers-reduced-motion: reduce) { .newest { animation: none; } }
</style>
