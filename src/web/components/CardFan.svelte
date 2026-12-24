<script lang="ts">
  import PlayingCard from './PlayingCard.svelte';
  import { cardRow, CARD_RATIO, type CardRole, stageBasis } from '../lib/card-layout';
  import { orientation } from '../lib/orientation.svelte';
  import { scrubPreviewRect, scrubTarget } from '../lib/scrub-select';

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
    faceDown?: boolean;
    flip?: boolean;
  }
  let { cards, selected = [], hinted = [], onpick, maxW = 200, cardRole = 'hand', label, groups = [], dimmed = [], aceTag, faceDown = false, flip = false }: Props = $props();

  // Every hand and reveal is a level row. The legacy spread/gaps props are accepted for callers.
  const LIFT = CARD_RATIO * .1376;
  let W = $state(0);
  let H = $state(0);
  const n = $derived(cards.length);
  const layout = $derived.by(() => {
    if (W === 0 || H === 0 || n === 0) return null;
    const p = cardRow(W, H, n, maxW, orientation.height, cardRole, !!onpick, stageBasis(orientation));
    const start = Math.max(0, (W - p.width - (n - 1) * p.step) / 2);
    return cards.map((_, i) => ({ x: start + i * p.step, y: Math.max(onpick ? p.width * LIFT : 0, H - p.width * CARD_RATIO - 2), cw: p.width }));
  });

  // Touch scrub-select: a finger slid along the fan picks the card under it (the strips are narrower than 44 px, so a precise tap is not
  // needed), an enlarged preview floats above, and lifting the finger selects. Keyboard: Left and Right move between the cards.
  let fanEl: HTMLDivElement | undefined = $state();
  let scrubIndex = $state<number | null>(null);
  let startX = 0;
  let startIndex = -1;
  let suppressClick = false;
  const geometry = $derived(layout ? layout.map((p) => ({ left: p.x, width: p.cw })) : []);
  function down(e: PointerEvent) {
    if (!onpick || e.pointerType !== 'touch' || !fanEl) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const slot = target?.closest<HTMLElement>('.slot');
    const index = slot ? [...fanEl.querySelectorAll('.slot')].indexOf(slot) : -1;
    startIndex = index;
    let offset = 0;
    for (let el = target; el && el !== slot && el !== fanEl; el = el.offsetParent as HTMLElement | null) offset += el.offsetLeft;
    startX = e.offsetX + offset + (index >= 0 ? layout?.[index]?.x ?? 0 : 0);
    fanEl.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!onpick || e.pointerType !== 'touch' || !layout || !fanEl) return;
    if (scrubIndex === null) {
      if (Math.abs(e.offsetX - startX) < 12) return;
      scrubIndex = scrubTarget(-1, startX, geometry);
    }
    scrubIndex = scrubTarget(scrubIndex ?? 0, e.offsetX, geometry);
  }
  function up(e: PointerEvent) {
    if (e.pointerType === 'touch' && (scrubIndex !== null || startIndex >= 0)) {
      const c = cards[scrubIndex ?? startIndex];
      if (c !== null && c !== undefined) onpick?.(c);
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 150);
    }
    scrubIndex = null;
  }
  function key(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const buttons = [...(fanEl?.querySelectorAll<HTMLElement>('button.card') ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    buttons[Math.max(0, Math.min(buttons.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))]?.focus();
    e.preventDefault();
  }
  const preview = $derived(scrubIndex !== null && layout && layout[scrubIndex] ? scrubPreviewRect(scrubIndex, geometry, layout[scrubIndex]!.cw * CARD_RATIO, W) : null);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions: the group forwards pointer scrubbing and arrow keys to its card buttons -->
<div class="fan" bind:this={fanEl} bind:clientWidth={W} bind:clientHeight={H} role="group" aria-label={label}
  onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={() => (scrubIndex = null)} onkeydown={key}
  onclickcapture={(e) => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }}>
  {#if layout}
    {#each cards as c, i (c ?? `b${i}`)}
      {@const p = layout[i]!}
      {@const sel = c !== null && selected.includes(c)}
      {@const hint = c !== null && !sel && hinted.includes(c)}
      <span class="slot" class:muted={c !== null && dimmed.includes(c)} style="--tint: {['#e86a9470', '#4aadeb70', '#ac83e570', '#e9ba5370'][Math.max(0, groups.findIndex(g => c !== null && g.includes(c))) % 4]}; width: {p.cw}px; transform: translate({p.x}px, {p.y - (sel ? p.cw * LIFT : hint ? p.cw * LIFT * 0.6 : 0)}px); z-index: {i}">
        <PlayingCard card={faceDown ? null : c} {flip} size={p.cw} selected={sel} {hint} onclick={onpick && c !== null ? () => onpick(c) : undefined} />
        {#if groups.some(g => c !== null && g.includes(c))}<span class="group-tint" aria-hidden="true"></span>{/if}
        {#if aceTag && c !== null && c % 13 === 0}<span class="ace-tag" title={aceTag}><span class="sr-only">{aceTag}</span><span aria-hidden="true">●</span></span>{/if}
      </span>
    {/each}
    {#if preview && scrubIndex !== null && cards[scrubIndex] !== null && cards[scrubIndex] !== undefined}
      <span class="scrub-preview" style="left: {preview.left}px; width: {preview.width}px; bottom: calc(100% + 6px)" aria-hidden="true"><PlayingCard card={cards[scrubIndex] as number} size={preview.width} /></span>
    {/if}
  {/if}
</div>

<style>
  .scrub-preview { position: absolute; z-index: 30; pointer-events: none; filter: drop-shadow(0 6px 10px #000a); }
  .fan { touch-action: pan-y; isolation: isolate; position: relative; width: 100%; height: 100%; min-height: 40px; }
  .group-tint { position: absolute; inset: 0; background: var(--tint); border-radius: 5px; pointer-events: none; }
  .ace-tag { position: absolute; left: 3px; bottom: 5px; width: 18px; height: 18px; border: 2px dashed #1d1608; border-radius: 50%; background: #f4cc68; color: #1d1608; display: grid; place-items: center; pointer-events: none; font-size: 9px; }
  .muted { opacity: .4; }
  /* while the flying copy is on its way, the tint and the tag wait with the hidden card */
  .slot:has(:global(.animation-arriving)) > .group-tint, .slot:has(:global(.animation-arriving)) > .ace-tag { visibility: hidden; }
  .slot { position: absolute; left: 0; top: 0; transform-origin: 50% 50%; transition: transform var(--pace-rearrange) cubic-bezier(.34, 1.56, .64, 1); }
  @media (prefers-reduced-motion: reduce) { .slot { transition: none; } }
</style>
