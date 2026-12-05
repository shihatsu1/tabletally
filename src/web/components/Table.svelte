<script lang="ts">
  import { getContext, type Snippet } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { session } from '../lib/session.svelte';
  import { seatPlacement } from '../lib/seat-placement';
  import SeatAvatar from './SeatAvatar.svelte';
  import { showNotice, type BannerSlot } from '../lib/banner.svelte';

  /** Shared table: landscape play overlays seats, controls and hand on the felt;
   * results, large text and narrow upright stages retain the flow layout.
   * Animation targets remain on each game's own elements.
   */
  interface Props {
    room: RoomView;
    /** The turn banner: rendered in the header centre, never over the table. */
    plaque?: Snippet;
    centre?: Snippet;
    children?: Snippet;
    actions?: Snippet;
    tools?: Snippet;
    hand?: Snippet;
    /** Result screens: the opponents row and the hand go away, the felt takes their room. The strip keeps the result total and phrases. */
    finished?: boolean;
    /** Result strip content (the total chip and the quick phrases). */
    after?: Snippet;
    /** A decision is open (a raise amount, a meld choice, a fight answer): the strip gives the whole row to it. */
    decision?: boolean;
    hideTools?: boolean;
    /** Pusoy arrange: no opponents row, no hand zone; the held rows live in the felt. */
    expandedHand?: boolean;
    /** Legacy props, ignored (the zones size themselves). */
    straightHand?: boolean;
    handRow?: number;
  }
  let { room, plaque, centre, children, actions, tools, hand, finished = false, after, expandedHand = false, decision = false, hideTools = decision }: Props = $props();
  const youId = $derived(session.you?.playerId ?? null);
  const banner = getContext<BannerSlot | undefined>('tt-banner');
  const inSheet = getContext<boolean | undefined>('tt-in-sheet') === true;
  const afterCtx = getContext<{ snippet: Snippet | null } | undefined>('tt-after');
  const afterSnippet = $derived(after ?? afterCtx?.snippet ?? null);
  // Tong-its is played counter-clockwise: the player after me sits on my right
  const counterClockwise = $derived(room.gameId === 'tong-its');
  const placements = $derived(seatPlacement(room.players.map(p => p.id), youId, counterClockwise));
  /** Left to right as drawn: turn order, or its reverse when play runs counter-clockwise. */
  const opponents = $derived(counterClockwise ? placements.filter(p => p.edge !== 'mine').reverse() : placements.filter(p => p.edge !== 'mine'));
  /** Pusoy's result shows three rows per player and needs the whole height, so its opponents row goes; my own tile (with my Score) stays in the strip. Every other result keeps all the tiles and their rising +/- deltas. */
  const bare = $derived(finished && room.gameId === 'pusoy');

  $effect(() => {
    if (!banner || inSheet) return;
    const mine = plaque ?? null;
    banner.plaque = mine;
    return () => { if (banner.plaque === mine) banner.plaque = null; };
  });
  function explain(event: MouseEvent | KeyboardEvent) {
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
    const button = (event.target as Element).closest<HTMLButtonElement>('button[aria-disabled="true"]');
    if (!button || !event.currentTarget || !(event.currentTarget as Element).contains(button)) return;
    if (event instanceof KeyboardEvent) event.preventDefault();
    if (button.dataset.reason) showNotice(banner, button.dataset.reason, 'info', 2500);
  }
</script>

<div class="table" data-game={room.gameId} class:finished class:bare class:arrange={expandedHand} style="--opponents: {opponents.length}">
    <div class="opps" class:ghost={bare || expandedHand} class:one={opponents.length === 1} class:two={opponents.length === 2} class:few={opponents.length <= 3} aria-label={bare || expandedHand ? undefined : room.name} aria-hidden={bare || expandedHand ? "true" : undefined} inert={bare || expandedHand}>
      {#each opponents as p, i (p.id)}<div class="cell" data-edge={p.edge} style="--seat-x: {opponents.length === 1 ? 50 : i * 100 / (opponents.length - 1)}%"><SeatAvatar {room} {youId} playerId={p.id} tableBadge={!finished} /></div>{/each}
    </div>

  <div class="felt">
    <div class="table-art" aria-hidden="true"></div>
    <img class="emblem" src={`/art/emblem-${room.gameId}.webp`} alt="" aria-hidden="true" />
    <div class="centre">{@render centre?.()}{@render children?.()}{#if expandedHand}{@render hand?.()}{/if}</div>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="strip" onclick={explain} onkeydown={explain}>
    {#if youId}<div class="mine" class:compact={decision}><SeatAvatar {room} {youId} playerId={youId} tableBadge={!finished} /></div>{/if}
    {#if finished}
      <div class="after">{#if afterSnippet}{@render afterSnippet()}{/if}</div>
    {:else}
      <div class="actions" class:decision>{@render actions?.()}</div>
      {#if !hideTools}<div class="tools">{@render tools?.()}</div>{/if}
    {/if}
  </div>

  {#if !finished && !expandedHand}
    <div class="held"><div class="heldbox">{@render hand?.()}</div></div>
  {/if}
</div>

<style>
  .table {
    /* The felt stays dark in either page scheme; its text and controls use the matching AA palette. */
    --text: var(--cream); --text-dim: var(--cream-dim); --accent: var(--brass-soft); --pos: var(--mint); --neg: #ff967a; --warn: #ffc861;
    --bg: var(--felt-800); --bg-raised: var(--felt-700); --bg-deep: var(--felt-900); --line: color-mix(in srgb, var(--brass) 50%, transparent);
    /* zone sizes: proportions of the stage height with floors and ceilings (docs/design/layout.md) */
    --zs: 1;
    --opp: calc(clamp(46px, 15cqh, 60px) * var(--zs));
    --strip: calc(clamp(48px, 13cqh, 56px) * var(--zs));
    --share: .22;           /* hand card height as a share of the stage height */
    --bleed: 0;             /* how much of the hand may run off the bottom edge (never more than .22) */
    --rim: 8px;
    --taper: 3.5%; --far-radius: 16px; --near-radius: 12px;
    --ch: calc(var(--share) * 100cqh);
    --lift: calc(var(--ch) * .1376);
    --hand: calc(var(--ch) * (1 - var(--bleed)) + var(--lift));
    isolation: isolate; position: relative; flex: 1; min-width: 0; min-height: 0; display: grid; gap: 4px;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'opps' 'felt' 'strip' 'held';
    grid-template-rows: minmax(var(--opp), auto) minmax(0, 1fr) minmax(var(--strip), auto) var(--hand);
  }
  /* Tong-its keeps its tall hand on phones; the bottom 22% may run off the edge (the index corner is at the top) */
  .table[data-game='tong-its'] { --share: .30; --bleed: .22; }
  @container stage (height >= 700px) { .table[data-game='tong-its'] { --share: .22; --bleed: 0; } }
  @container stage (height <= 340px) {
    .table { --opp: calc(46px * var(--zs)); --rim: 6px; }
    .table[data-game='tong-its'] { --share: .27; --bleed: .22; }
  }
  .table.finished { grid-template-areas: 'opps' 'felt' 'strip'; grid-template-rows: minmax(var(--opp), auto) minmax(0, 1fr) minmax(var(--strip), auto); }
  .table.bare, .table.arrange { grid-template-areas: 'felt' 'strip'; grid-template-rows: minmax(0, 1fr) minmax(var(--strip), auto); }
  .table[data-game='pusoy'], .table.bare, .table.arrange, :global(.stage[data-large]) .table { --taper: 0%; --far-radius: 22px; --near-radius: 20px; }

  /* zone 2: one row of seat tiles, clockwise from the player after me */
  /* above the felt: a tile's rising +/- delta and its reaction bubble hang below the tile and must paint over the felt, not under it */
  .opps { grid-area: opps; position: relative; z-index: 4; display: flex; gap: 4px; justify-content: center; min-width: 0; min-height: 0; align-items: stretch; }
  .opps.ghost { position: absolute; left: 0; right: 0; top: 0; height: var(--opp); visibility: hidden; pointer-events: none; }
  .opps.two { justify-content: space-between; }
  .cell { flex: 1 1 0; min-width: 0; max-width: 260px; container-type: inline-size; display: flex; }
  .opps.one .cell { max-width: 220px; }
  .cell :global(.seat) { flex: 1; }

  /* zone 3: retain the rim's layout space; only the decoration is in perspective. */
  .felt {
    grid-area: felt; position: relative; min-width: 0; min-height: 0; container-type: size;
    border: var(--rim) solid transparent;
  }
  .table-art { position: absolute; inset: calc(-1 * var(--rim)); pointer-events: none; background: radial-gradient(ellipse 47% 6% at 50% 96%, #0009, transparent); }
  .table-art::before, .table-art::after { content: ''; position: absolute; }
  .table-art::before {
    inset: 0 0 3px;
    clip-path: polygon(
      calc(var(--taper) + var(--far-radius)) 0, calc(100% - var(--taper) - var(--far-radius)) 0,
      calc(100% - var(--taper) - var(--far-radius) * .29) calc(var(--far-radius) * .29), calc(100% - var(--taper)) var(--far-radius),
      100% calc(100% - var(--near-radius)), calc(100% - var(--near-radius) * .29) calc(100% - var(--near-radius) * .29), calc(100% - var(--near-radius)) 100%,
      var(--near-radius) 100%, calc(var(--near-radius) * .29) calc(100% - var(--near-radius) * .29), 0 calc(100% - var(--near-radius)),
      var(--taper) var(--far-radius), calc(var(--taper) + var(--far-radius) * .29) calc(var(--far-radius) * .29)
    );
    background: linear-gradient(to bottom, var(--brass) 0, var(--brass-deep) 80%, var(--brass-soft) 90%, var(--brass-deep) 92%, #59420e 100%);
  }
  .table-art::after {
    inset: var(--rim) var(--rim) calc(var(--rim) * 1.6 + 3px);
    clip-path: polygon(
      calc(var(--taper) + var(--far-radius)) 0, calc(100% - var(--taper) - var(--far-radius)) 0,
      calc(100% - var(--taper) - var(--far-radius) * .29) calc(var(--far-radius) * .29), calc(100% - var(--taper)) var(--far-radius),
      100% calc(100% - var(--near-radius)), calc(100% - var(--near-radius) * .29) calc(100% - var(--near-radius) * .29), calc(100% - var(--near-radius)) 100%,
      var(--near-radius) 100%, calc(var(--near-radius) * .29) calc(100% - var(--near-radius) * .29), 0 calc(100% - var(--near-radius)),
      var(--taper) var(--far-radius), calc(var(--taper) + var(--far-radius) * .29) calc(var(--far-radius) * .29)
    );
    background: radial-gradient(ellipse at 50% 25%, #1b6a53ed, #0b3b2ef2), url(/art/felt.webp) center / 256px repeat;
  }
  .emblem { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); height: 26%; width: auto; opacity: .12; filter: grayscale(1) sepia(1); pointer-events: none; }
  .table[data-game="pusoy"] .emblem { opacity: .03; }
  .centre { position: absolute; z-index: 1; inset: 0; padding: 3px 8px; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; }

  /* zone 4: my status | actions | tools */
  .strip { grid-area: strip; display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 0; z-index: 3; }
  .mine { flex: 0 0 clamp(172px, 30cqw, 212px); min-width: 0; display: flex; align-self: stretch; container-type: inline-size; }
  .mine.compact { flex: 0 0 84px; }
  /* a Poker result tile holds the winner tag, the score and two shown cards: give it the room */
  .table.finished .mine:has(:global(.pokerResult)) { flex-basis: clamp(212px, 42cqw, 300px); }
  .mine :global(.seat) { flex: 1; }
  .actions { flex: 1 1 auto; min-width: 0; display: flex; justify-content: center; align-items: center; }
  .actions :global(.row) { justify-content: center; flex-wrap: nowrap; gap: 6px; margin: 0; }
  .actions :global(.row button) { flex: 0 1 auto; min-width: 44px; min-height: 44px; border-radius: 999px; }
  .actions.decision { justify-content: stretch; }
  .actions.decision > :global(*) { flex: 1; }
  /* the strip sits on the page, which is cream in light mode: plain buttons carry their own felt fill so their cream text is always readable */
  .strip :global(button:not(.go):not(.stop):not(.primary):not(:disabled)) { background: var(--felt-700); color: var(--cream); border: 1px solid var(--brass); }
  /* Disabled actions remain opaque and readable over the felt. */
  .actions :global(button:disabled), .tools :global(button:disabled), .strip :global(button[aria-disabled='true']) { opacity: 1; background: var(--felt-900); color: var(--cream-dim); border: 1px solid color-mix(in srgb, var(--cream) 35%, transparent); box-shadow: none; cursor: not-allowed; }
  .tools { flex: none; display: flex; align-items: center; gap: 6px; }
  .tools:empty { display: none; }
  .after { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 4px 10px; }

  /* zone 5: my hand. The box is the card height plus the selection lift; a bleeding hand runs past the zone's bottom edge. */
  .held { grid-area: held; position: relative; z-index: 1; min-width: 0; min-height: 0; overflow: visible; }
  .held:has(:global(.scrub-preview)) { z-index: 6; }
  /* the fan sizes a card from its box: card height = (box - 4) / 1.1376, so the box is card + lift + 6 (a hair over, so rounding never lands under the card minimum), centred on the zone */
  .heldbox { position: absolute; left: 0; right: 0; min-width: 0; top: -3px; height: calc(var(--ch) + var(--lift) + 6px); display: flex; flex-direction: column; }
  .held:empty, .heldbox:empty { display: none; }
  :global(.stage[data-large]) .table { --zs: 1.5; flex: none; min-height: max-content; grid-template-rows: minmax(var(--opp), auto) minmax(100px, 1fr) minmax(var(--strip), auto) var(--hand); }
  :global(.stage[data-large]) .table.finished { grid-template-rows: minmax(var(--opp), auto) minmax(100px, 1fr) minmax(var(--strip), auto); }
  :global(.stage[data-large]) .table.bare, :global(.stage[data-large]) .table.arrange { grid-template-rows: minmax(100px, 1fr) minmax(var(--strip), auto); }
  :global(.stage[data-large]) .opps { flex-wrap: wrap; }
  :global(.stage[data-large]) .cell { flex: 1 1 140px; min-height: calc(46px * var(--zs)); }
  :global(.stage[data-large]) .strip { flex-wrap: wrap; min-height: var(--strip); }
  :global(.stage[data-large]) .mine, :global(.stage[data-large]) .mine.compact { flex: 1 1 180px; }
  :global(.stage[data-large]) .actions :global(.row), :global(.stage[data-large]) .tools, :global(.stage[data-large]) .after { flex-wrap: wrap; }
  :global(.stage[data-large]) .table.finished .felt { container-type: inline-size; }
  :global(.stage[data-large]) .table.finished .centre { position: static; min-height: 100px; justify-content: flex-start; }
  :global(.stage[data-large]) .table.finished { grid-template-rows: minmax(var(--opp), auto) auto minmax(var(--strip), auto); }
  :global(.stage[data-large]) .table.finished.bare { grid-template-rows: auto minmax(var(--strip), auto); }
  .table[data-game='tong-its'] .actions :global(button) { padding-inline: 8px; font-size: .75rem; }
  /* narrow phones: a 13-card hand needs the whole width beside my badge, so the tools column rides above the hand instead of beside it */
  @container stage (width < 640px) {
    :global(.stage:not([data-large])) .table:not(.finished):not([data-game='poker']) .held { right: 12%; }
    :global(.stage:not([data-large])) .table:not(.finished):not([data-game='poker']):not(.arrange) .tools { bottom: calc(var(--hand) + 6px); }
  }
  /* a narrow, unrotated stage (an upright desktop window): the strip becomes two rows, my status and tools above, the actions below */
  @container stage (width < 560px) and (aspect-ratio <= 1) {
    .table { --strip: calc(2 * clamp(48px, 13cqh, 56px) * var(--zs) + 4px); }
    .table.finished { --strip: calc(clamp(48px, 13cqh, 56px) * var(--zs)); }
    .strip { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'mine tools' 'actions actions'; gap: 4px 6px; align-items: center; }
    .finished .strip { display: flex; }
    .mine { grid-area: mine; width: auto; }
    .tools { grid-area: tools; }
    .actions { grid-area: actions; }
  }
  /* Normal landscape play: the felt is the base layer and controls sit over its edge. */
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    :global(.stage:not([data-large])) .table:not(.finished) { display: block; }
    :global(.stage:not([data-large])) .table:not(.finished) .felt { position: absolute; inset: 0 5% 5%; }
    :global(.stage:not([data-large])) .table:not(.finished) .centre { inset: max(15%, 46px) 9% calc(var(--hand) + 40px); padding: 0; }
    :global(.stage:not([data-large])) .table.arrange:not(.finished) .centre { inset: 3% 12% 18%; }
    /* Poker's top seat badge has three lines (name, chips, score): keep the board clear of it on the shortest phones */
    :global(.stage:not([data-large])) .table[data-game='poker']:not(.finished) .centre { top: max(15%, 62px); }
    :global(.stage:not([data-large])) .table:not(.finished) .opps:not(.ghost) { position: absolute; inset: 0 var(--taper) auto; height: 50px; display: block; }
    :global(.stage:not([data-large])) .table:not(.finished) .cell { position: absolute; left: calc(7% + var(--seat-x) * .86); top: 12px; transform: translateX(calc(var(--seat-x) * -1)); width: min(clamp(122px, 19cqw, 152px), calc((100% + 2 * var(--taper)) / var(--opponents) - 2px)); display: block; }
    /* up to three opponents there is room for a wider tile, so names in capitals fit whole */
    :global(.stage:not([data-large])) .table:not(.finished) .opps.few .cell { width: min(clamp(136px, 19cqw, 152px), calc((100% + 2 * var(--taper)) / var(--opponents) - 2px)); }
    :global(.stage:not([data-large])) .table:not(.finished) .strip { position: absolute; inset: 0; display: block; pointer-events: none; }
    :global(.stage:not([data-large])) .table:not(.finished) .strip > * { pointer-events: auto; }
    :global(.stage:not([data-large])) .table:not(.finished) .mine { position: absolute; left: 0; bottom: 0; width: 56px; display: block; }
    :global(.stage:not([data-large])) .table:not(.finished) .actions { position: absolute; left: 15%; right: 15%; bottom: calc(var(--hand) - 5px); }
    :global(.stage:not([data-large])) .table.arrange:not(.finished) .actions { bottom: 4%; }
    :global(.stage:not([data-large])) .table.arrange:not(.finished) .actions { right: 15%; }
    :global(.stage:not([data-large])) .table:not(.finished) .tools { position: absolute; right: var(--taper); bottom: 0; display: flex; flex-direction: column; }
    :global(.stage:not([data-large])) .table:not(.finished) .tools :global(.handtools) { flex-direction: column; }
    :global(.stage:not([data-large])) .table:not(.finished) .held { position: absolute; left: 12%; right: max(12%, 84px); bottom: 0; height: var(--hand); }
    :global(.stage:not([data-large])) .table[data-game='pusoy-dos']:not(.finished) .held { right: 20%; }
    :global(.stage:not([data-large])) .table[data-game='poker']:not(.finished) .actions:not(.decision) { left: auto; right: var(--taper); bottom: 0; }
    :global(.stage:not([data-large])) .table[data-game='poker']:not(.finished) .actions:not(.decision) :global(.row) { flex-direction: column; align-items: stretch; gap: 2px; }
    :global(.stage:not([data-large])) .table[data-game='poker']:not(.finished) .held { right: 20%; }
  }
</style>
