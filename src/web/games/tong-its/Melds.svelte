<script lang="ts">
  import type { TiMeldView } from '../../../games/tong-its/engine';
  import { cardRow, stageBasis } from '../../lib/card-layout';
  import { orientation } from '../../lib/orientation.svelte';
  import { t } from '../../lib/i18n.svelte';
  import PlayingCard from '../../components/PlayingCard.svelte';
  let { melds, blocked, gold, newest, canAdd, layoff, label }: {
    melds: TiMeldView[]; blocked: boolean; gold: readonly number[]; newest: number | null;
    canAdd: (m: TiMeldView) => boolean; layoff: (id: number) => void; label: (m: TiMeldView) => string;
  } = $props();
  let width = $state(0), height = $state(0);
  const count = $derived(melds.reduce((n, m) => n + m.size, 0));
  // each meld keeps a visible gap from the next, so two of them never read as one long run
  const MELD_GAP = 14;
  const row = $derived(cardRow(width - Math.max(0, melds.length - 1) * MELD_GAP, height, count, 110, orientation.height, 'result', false, stageBasis(orientation)));
  const size = $derived(row.width);
</script>
<div class="owner-melds" bind:clientWidth={width} bind:clientHeight={height}>
  {#each melds as m, mi (m.id)}
    {@const start = melds.slice(0, mi).reduce((n, m) => n + m.size, 0)}
    {#snippet cards()}
      {#each Array.from({ length: m.size }, (_, i) => m.cards[i] ?? null) as c, i (c ?? `hidden-${i}`)}
        <span class="meld-card" class:gold={c !== null && gold.includes(c)} style="--cw: {size}px"><PlayingCard card={c} {size} /></span>
      {/each}
      {#if blocked}<span class="blocked" role="img" aria-label={t('tong.play.drawBlocked')}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM2 2l20 20" fill="none" stroke="currentColor" stroke-width="2" /></svg></span>{/if}
    {/snippet}
    {#if canAdd(m)}
      <button type="button" style="left: {start * row.step + mi * MELD_GAP}px; --step: {row.step}px; --size: {size}px; z-index: {mi}" data-animation-meld={m.id} class="meld target" class:newest={newest === m.id} aria-label={label(m)} onclick={() => layoff(m.id)}>{@render cards()}</button>
    {:else}
      <span style="left: {start * row.step + mi * MELD_GAP}px; --step: {row.step}px; --size: {size}px; z-index: {mi}" data-animation-meld={m.id} class="meld" class:newest={newest === m.id} role="group" aria-label={label(m)}>{@render cards()}</span>
    {/if}
  {/each}
</div>
<style>
  .owner-melds { width: 100%; height: 100%; min-width: 0; min-height: 0; position: relative; }
  .meld { position: absolute; top: 50%; transform: translateY(-50%); display: inline-flex; padding: 0; border: 0; background: transparent; border-radius: 5px; }
  .meld-card { position: relative; display: block; }
  .meld-card + .meld-card { margin-left: calc(var(--step) - var(--size)); }
  .gold::after { content: ''; position: absolute; inset: 0; border-radius: 4px; background: #e8ae4266; pointer-events: none; }
  .blocked { position: absolute; right: 0; bottom: 0; color: #fff0c7; background: #472619; border-radius: 50%; padding: 2px; pointer-events: none; }
  .target { min-width: 44px; min-height: 44px; outline: 3px solid #ff8eb6; outline-offset: 2px; cursor: pointer; }
  .newest { animation: meld-flash .65s ease-out 1; }
  @keyframes meld-flash { 50% { filter: brightness(1.6); } }
  @media (prefers-reduced-motion: reduce) { .newest { animation: none; } }
</style>
