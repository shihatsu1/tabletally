<script lang="ts">
  import { getContext, type Snippet } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { session } from '../lib/session.svelte';
  import { seatPlacement, type SeatEdge } from '../lib/seat-placement';
  import SeatAvatar from './SeatAvatar.svelte';
  import TurnClock from './TurnClock.svelte';

  interface Props {
    room: RoomView;
    plaque?: Snippet;
    centre?: Snippet;
    children?: Snippet;
    left?: Snippet;
    top?: Snippet;
    right?: Snippet;
    yours?: Snippet;
    actions?: Snippet;
    tools?: Snippet;
    hand?: Snippet;
    finished?: boolean;
    expandedHand?: boolean;
    straightHand?: boolean;
    /** How much of the stage height the hand row gets on short screens, in cqh. Tong-its keeps its cards tall (30% of the height). */
    handRow?: number;
  }
  let { room, plaque, centre, children, left, top, right, yours, actions, tools, hand, finished = false, expandedHand = false, straightHand = false, handRow = 27 }: Props = $props();
  const youId = $derived(session.you?.playerId ?? null);
  /** PlayTable offers its "Last hand" button here, so it sits beside the status instead of on top of a seat. */
  const lastHand = getContext<{ button: Snippet | null } | undefined>('tt-last-hand');
  const placements = $derived(seatPlacement(room.players.map(p => p.id), youId));
</script>

{#snippet seats(edge: SeatEdge)}
  {#each placements.filter(p => p.edge === edge) as p (p.id)}<SeatAvatar {room} {youId} playerId={p.id} />{/each}
{/snippet}
<div class="table" style="--hand-row: {handRow}cqh" class:finished class:straight={straightHand} class:expanded={expandedHand} class:topOccupied={placements.some(p => p.edge === 'top')}>
  <div class="rail" aria-hidden="true"><span>{room.name}</span></div>
  <div class="plaque">{@render plaque?.()}<TurnClock />{#if lastHand?.button}{@render lastHand.button()}{/if}</div>
  <div class="edge top">{#if top}{@render top()}{:else}{@render seats('top')}{/if}</div>
  <div class="edge left">{#if left}{@render left()}{:else}{@render seats('left')}{/if}</div>
  <div class="centre">{@render centre?.()}{@render children?.()}</div>
  <div class="edge right">{#if right}{@render right()}{:else}{@render seats('right')}{/if}</div>
  <div class="tools">{@render tools?.()}</div>
  <div class="edge mine">{#if yours}{@render yours()}{:else}{@render seats('mine')}{/if}</div>
  <div class="held">{@render hand?.()}</div>
  <div class="actions">{@render actions?.()}</div>
</div>

<style>
  .table {
    /* The felt stays dark in either page scheme; its text and controls use the matching AA palette. */
    --text: var(--cream); --text-dim: var(--cream-dim); --accent: var(--brass-soft); --pos: var(--mint); --neg: #ff967a; --warn: #ffc861;
    --bg: var(--felt-800); --bg-raised: var(--felt-700); --bg-deep: var(--felt-900); --line: color-mix(in srgb, var(--brass) 50%, transparent);
    isolation: isolate; position: relative; flex: 1; min-width: 0; min-height: 0; display: grid; grid-template-columns: minmax(100px, 17%) minmax(0, 1fr) minmax(100px, 17%); grid-template-rows: 44px 54px minmax(0, 1fr) auto minmax(100px, 29cqh); gap: 3px 8px; padding: 0 8px 8px; }
  .rail { position: absolute; z-index: -1; inset: 54px 0 calc(29cqh + 8px); border-radius: 26% 26% 17% 17% / 15% 15% 20% 20%; border: 12px solid var(--brass-deep); border-bottom-width: 20px; box-shadow: inset 0 0 0 2px var(--brass), 0 5px 0 var(--felt-950), 0 7px 8px #0006;
    background: linear-gradient(to top, #06241c99 0 28%, transparent 28%), repeating-linear-gradient(12deg, #f1ead805 0 1px, transparent 1px 4px), radial-gradient(ellipse at 50% 25%, var(--felt-600), var(--felt-800)); }
  .rail::before { content: ''; position: absolute; inset: -12px -12px -20px; border: 2px solid var(--brass); border-radius: inherit; pointer-events: none; }
  /* the table name is in the header; written on the rail it ran under the action buttons */
  .rail span { display: none; }
  .plaque { grid-column: 1 / -1; grid-row: 1; min-width: 0; position: relative; z-index: 4; }
  .edge { min-width: 0; display: flex; gap: 5px; z-index: 2; align-items: center; }
  .top { grid-column: 2; grid-row: 2; justify-content: center; }
  .top :global(.seat) { max-width: 190px; }
  .left { grid-column: 1; grid-row: 2 / 4; flex-direction: column; justify-content: space-evenly; }
  .right { grid-column: 3; grid-row: 2 / 4; flex-direction: column; justify-content: space-evenly; }
  .mine { grid-column: 1; grid-row: 5; align-self: end; }
  .centre { grid-column: 2; grid-row: 3; min-width: 0; min-height: 0; display: flex; flex-direction: column; justify-content: center; gap: 3px; }
  .held { position: relative; grid-column: 2 / 4; grid-row: 5; min-height: 0; display: flex; flex-direction: column; }
  .expanded { grid-template-rows: 44px 54px minmax(0, 1fr) auto 54px; }
  .expanded .held { grid-column: 2; grid-row: 3; }
  .actions { grid-column: 1 / -1; grid-row: 4; min-width: 0; z-index: 3; align-self: end; padding: 2px 8px; }
  .actions :global(.row) { justify-content: center; flex-wrap: nowrap; }
  .actions :global(.acts button) { border-radius: 999px; }
  .actions :global(.row button) { flex: 0 1 auto; min-width: 44px; border-radius: 999px; }
  .plaque { display: flex; align-items: center; justify-content: center; gap: 6px; }
  .plaque :global(.status) { flex: 0 1 auto; min-width: 0; }
  .straight.topOccupied .plaque { flex-direction: column; align-items: stretch; }
  /* the felt is dark in both themes, so anything written on it uses the light-on-felt colours */
  .centre { --text: var(--cream); --text-dim: var(--cream-dim); --accent: var(--brass-soft); color: var(--cream); }
  /* the pill is dark in both themes, so its text must be light in both */
  .plaque :global(.status) { border-radius: 999px; max-width: 100%; background: var(--felt-900); color: var(--cream); }
  .plaque :global(.status strong), .plaque :global(.status button) { color: var(--brass-soft); }
  /* your turn: a solid pill, so the gold text is never read through the rail behind it, and on one line */
  .plaque :global(.status.mine) { background: color-mix(in srgb, var(--brass) 20%, var(--felt-900)); border-color: var(--brass); }
  .plaque :global(.status strong) { font-size: .82em; line-height: 1; }
  .plaque :global(.status) { padding-inline: 6px; gap: 2px; }
  /* on small phones the message wraps to two lines instead of being cut off */
  .plaque :global(.status .msg) { white-space: normal; overflow: hidden; line-height: 1.15; font-size: .76rem; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  @container stage (height <= 360px) { .plaque :global(.status .msg) { font-size: .66rem; line-height: 1.05; -webkit-line-clamp: 3; line-clamp: 3; } }
  .straight { grid-template-rows: 44px 0 minmax(0, 1fr) auto minmax(100px, 29cqh); }
  .straight { padding-bottom: 4px; }
  .straight .edge :global(.seat) { min-height: 44px; padding-block: 1px; }
  .straight .left, .straight .right { grid-row: 1; }
  .straight .plaque { grid-column: 2; }
  .straight .top { grid-column: 2; grid-row: 1; }
  .straight.topOccupied .plaque { grid-column: 1; grid-row: 3; align-self: start; }
  .straight .held { grid-column: 1 / -1; }
  .straight .mine { grid-row: 4; grid-column: 1; align-self: center; }
  .straight .actions { grid-column: 2 / -1; }
  .straight .tools { grid-column: 3; grid-row: 3; align-self: end; }
  .tools { grid-column: 3; grid-row: 5; z-index: 3; align-self: start; }
  .tools:empty, .held:empty, .actions:empty { display: none; }
  .finished { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr); grid-template-rows: 44px 54px minmax(0, 1fr) 0 auto; }
  .finished .mine, .finished .actions { grid-row: 5; }
  .finished .rail { bottom: 4px; }
  .finished .tools { grid-row: 5; }
  .finished .centre { grid-column: 1 / -1; grid-row: 3 / 5; padding-inline: 8px; }
  .finished .left, .finished .right { grid-row: 2; flex-direction: row; }
  @container stage (height <= 460px) {
    .table { grid-template-columns: minmax(105px, 18%) minmax(0, 1fr) minmax(105px, 18%); grid-template-rows: 44px 0 minmax(0, 1fr) auto minmax(96px, var(--hand-row)); gap: 2px 6px; }
    .straight { grid-template-rows: 44px 0 minmax(0, 1fr) auto minmax(96px, var(--hand-row)); }
    .rail { bottom: calc(var(--hand-row) + 8px); }
    .top { grid-row: 3; align-self: start; position: absolute; top: -4px; left: 28%; right: 28%; }
    .topOccupied .centre { padding-top: 50px; }
    .expanded { grid-template-rows: 44px 0 minmax(0, 1fr) auto 54px; }
    .expanded .held { padding-top: 50px; }
    .finished { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr); grid-template-rows: 44px 54px minmax(0, 1fr) 0 auto; }
    .finished .centre { padding-top: 0; }
    .finished.topOccupied .centre { padding-top: 0; }
    .finished .top { grid-row: 2; position: static; }
  }
  @container stage (aspect-ratio <= 1) {
    .table { grid-template-columns: 95px minmax(0, 1fr) 95px; }
    .expanded .held { grid-column: 1 / -1; padding-bottom: 54px; }
  }
  /* A single full-width hand leaves room for 17 cards with 24px exposed strips. */
  .held { grid-column: 1 / -1; }
  .mine { grid-row: 4; align-self: center; }
  .actions { grid-column: 2 / -1; }
  .tools { grid-column: 3; grid-row: 3; align-self: end; }
  .straight .centre { grid-column: 1 / -1; }
  .straight { grid-template-columns: minmax(114px, 18%) minmax(0, 1fr) minmax(114px, 18%); }
  .expanded .held { grid-column: 2; }
  .finished { grid-template-rows: 44px 0 minmax(0, 1fr) 0 0; }
  .finished .tools { display: none; }
  .finished .edge { display: flex; grid-row: 1; }
  .finished .top { grid-column: 2; }
  .finished .left { grid-column: 1; }
  .finished .right { grid-column: 3; }
  .finished .mine { grid-row: 1; grid-column: 2; align-self: start; }
  /* four or more at the table: your own seat gets its own row under the results instead of covering them */
  .finished.topOccupied { grid-template-rows: 44px 0 minmax(0, 1fr) 54px 0; }
  .finished.topOccupied .mine { grid-row: 4; grid-column: 1; align-self: end; }
  .finished .plaque { display: none; }
  .finished .centre { grid-row: 3; }
  @container stage (height <= 460px) {
    .expanded { grid-template-rows: 44px 0 minmax(0, 1fr) auto 0; }
    .expanded .held { grid-column: 1 / -1; padding: 0; }
    /* Pusoy: your own seat (your points) and the top seat stay on screen; the hand fills the middle */
    .expanded .mine { grid-row: 4; grid-column: 1; align-self: center; }
    .expanded .left, .expanded .right { grid-row: 1; }
    .expanded .plaque { grid-column: 2; }
    .expanded .top { grid-row: 1; grid-column: 2; position: static; align-self: start; }
    .finished { grid-template-rows: 44px 0 minmax(0, 1fr) 0 0; }
  }
  @container stage (height <= 460px) {
    .table { gap: 0 6px; padding-block: 0; }
    .actions { padding-block: 0; }
    .edge :global(.seat) { min-height: 44px; padding-block: 1px; }
    .left, .right { grid-row: 1; }
    .plaque { grid-column: 2; }
    .top { grid-column: 2; grid-row: 1; position: static; align-self: start; }
    .topOccupied .plaque { grid-column: 1; grid-row: 3; align-self: start; z-index: 4; }
    /* in the narrow side column the countdown goes under the status text instead of squeezing it out */
    .topOccupied .plaque { flex-direction: column; align-items: stretch; gap: 4px; }
    .plaque :global(.clock) { align-self: center; }
    .topOccupied .plaque :global(.status) { border-radius: 14px; }
    .expanded.topOccupied .held { padding-left: 108px; }
    .topOccupied .centre { padding-top: 0; }
    .finished .centre { padding-top: 0; }
  }
</style>
