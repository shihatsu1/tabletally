<script lang="ts">
  import PayoutTable from './PayoutTable.svelte';
  import { payoutLabels, payoutRows } from '../lib/payout';
  import { tick, type Snippet } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import type { ExplainItem } from '../../core/game';
  import { displayName, fmt, plain } from '../lib/format';
  import { sessionSummary } from '../lib/session-summary';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';

  interface Props {
    room: RoomView;
    /** The host may void the last hand (and bring it back right after). */
    canVoid: boolean;
    close?: Snippet;
  }
  let { room, canVoid, close }: Props = $props();

  const gameUi = $derived(gameUis[room.gameId]);
  const nameOf = (id: string) => displayName(room.players.find((p) => p.id === id)?.name ?? id);
  const live = $derived(session.status === 'live');

  /** Fill an explanation line in: ids become names, amounts get separators (and a sign where a gain or loss is meant). */
  function words(item: ExplainItem): string {
    const signed = item.key.startsWith('ex.pu.pair') || item.key.startsWith('ex.pk.net');
    const vars: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(item.params ?? {})) {
      if (k.endsWith('Id') && typeof v === 'string') vars[k.slice(0, -2)] = nameOf(v);
      else if (typeof v === 'number' && ['amount', 'each', 'stake', 'units', 'chips', 'total'].includes(k)) vars[k] = signed && ['amount', 'units', 'chips'].includes(k) ? fmt(v) : plain(v);
      else vars[k] = v;
    }
    return t(item.key, vars);
  }
  const rowMarks = (item: ExplainItem) =>
    item.key === 'ex.pu.pair.rows'
      ? (['front', 'middle', 'back'] as const).map((row) => ({ row, v: Number(item.params?.[row] ?? 0) }))
      : [];

  const voidTitle = $props.id();
  let view = $state<'hands' | 'summary'>('hands');
  let detailId = $state<string | null>(null);
  const detailIndex = $derived(room.rounds.findIndex((round) => round.id === detailId));
  const selected = $derived(room.rounds[detailIndex]);
  const stats = $derived(sessionSummary(room));
  let tally = $state<HTMLDivElement>();
  let backButton = $state<HTMLButtonElement>();
  let previousScroll = { top: 0, left: 0 };

  $effect(() => {
    if (tally && view === 'hands') tally.scrollTop = tally.scrollHeight;
  });

  async function openDetail(id: string) {
    previousScroll = { top: tally?.scrollTop ?? 0, left: tally?.scrollLeft ?? 0 };
    detailId = id;
    await tick();
    backButton?.focus();
  }

  async function backToHands() {
    const index = detailIndex;
    detailId = null;
    await tick();
    tally?.scrollTo(previousScroll);
    tally?.querySelectorAll<HTMLButtonElement>('tbody button')[index]?.focus({ preventScroll: true });
  }
  let confirming = $state(false);
  let cancelButton = $state<HTMLButtonElement>();
  let opener: HTMLElement | null = null;
  async function confirmVoid(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    opener = event.currentTarget;
    confirming = true;
    await tick();
    cancelButton?.focus();
  }
  async function closeConfirm() { confirming = false; await tick(); opener?.focus(); }

  // The last thing that happened to the ledger was a void: the voided hand can still be brought back.
  const lastEntry = $derived(room.history.at(-1));
  const canRestore = $derived(canVoid && lastEntry?.action === 'undo');

  function voidLast() {
    closeConfirm();
    send({ t: 'undo' });
  }
</script>

{#snippet score(value: number)}
  <span class="num score" class:pos={value > 0} class:neg={value < 0}>
    {#if value === 0}
      <span class="sr-only">0</span><span aria-hidden="true">·</span>
    {:else}
      <span class="sr-only">{t(value > 0 ? 'payout.plus' : 'payout.minus')} </span>{plain(Math.abs(value))}
    {/if}
  </span>
{/snippet}

<section class="history" class:card={!close} class:embedded={!!close} inert={confirming}>
  <div class="head">
    {#if selected}
      <button type="button" class="ghost" bind:this={backButton} onclick={backToHands}><span aria-hidden="true">‹</span> {t('room.allHands')}</button>
      <h2>{t('room.handNumber', { n: detailIndex + 1 })}</h2>
    {:else}
      <h2>{t(close ? 'room.pointsTitle' : 'room.history')}</h2>
      <div class="segments" role="group" aria-label={t('room.history')}>
        <button type="button" class="ghost" aria-pressed={view === 'hands'} onclick={() => (view = 'hands')}>{t('room.hands')}</button>
        <button type="button" class="ghost" aria-pressed={view === 'summary'} onclick={() => (view = 'summary')}>{t('room.summary')}</button>
      </div>
    {/if}

    {#if canRestore}
      <button type="button" class="ghost ledger" disabled={!live} onclick={() => send({ t: 'restore' })}>{t('room.restore')}</button>
    {:else if canVoid && room.rounds.length > 0}
      <button type="button" class="ghost ledger" disabled={!live} onclick={confirmVoid}>{t('room.void')}</button>
    {/if}
    {@render close?.()}
  </div>

  {#if selected}
    {@const r = selected}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: older hands can have a scrollable explanation with no interactive content -->
    <div class="detail" role="region" aria-label={t('room.handNumber', { n: detailIndex + 1 })} tabindex="0">
      <p class="description">{gameUi?.describe(r, room.setup, nameOf, t) ?? ''}</p>
      {#if r.explain && payoutRows(r.explain, room.players.map((p) => p.id), r.delta, (key) => payoutLabels[key]).reconciled}
        <PayoutTable {room} round={r} {words} />
      {:else}
        <p class="dim sub">{t('room.roundTotals')}</p>
        <ul>
          {#each room.players as p (p.id)}
            {@const v = r.delta[p.id] ?? 0}
            <li><span class="grow">{displayName(p.name)}</span>{@render score(v)}</li>
          {/each}
        </ul>
      {/if}

      <p class="dim sub how">{t('room.pointsHow')}</p>
      {#if r.explain}
        <ul class="rules" aria-label={t('room.pointsRules')}>
          {#each r.explain.rules as rule, k (k)}<li class="rule">{words(rule)}</li>{/each}
        </ul>
        <ol class="steps">
          {#each r.explain.lines as line, k (k)}
            <li class="step">
              <span class="grow">{words(line)}</span>
              {#each rowMarks(line) as m (m.row)}
                <span class="mark" class:pos={m.v > 0} class:neg={m.v < 0}><span class="dim">{t(`pusoy.play.row.${m.row}`)}</span> <span aria-hidden="true">{m.v > 0 ? '✓' : m.v < 0 ? '✗' : '='}</span><span class="sr-only">{m.v > 0 ? '+' : m.v < 0 ? '−' : '0'}</span></span>
              {/each}
              <span class="nets">
                {#each Object.entries(line.net).filter(([, v]) => v !== 0) as [id, v] (id)}
                  <span class="net" class:pos={v > 0} class:neg={v < 0}>{nameOf(id)} {fmt(v)}</span>
                {/each}
              </span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="dim">{t('room.pointsNone')}</p>
      {/if}
    </div>
  {:else if view === 'hands' && room.rounds.length === 0}
    <p class="dim">{t('room.noRounds')}</p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: keyboard users need to scroll the table -->
    <div class="tally-scroll" role="region" aria-label={t(view === 'hands' ? 'room.hands' : 'room.summary')} tabindex="0" bind:this={tally}>
      <table class:hands={view === 'hands'}>
        <thead>
          <tr>
            <th scope="col">{t(view === 'hands' ? 'room.handColumn' : 'room.stat')}</th>
            {#each room.players as player (player.id)}
              {@const name = displayName(player.name)}
              <th scope="col" title={name}><span class="player">{name}</span></th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#if view === 'hands'}
            {#each room.rounds as round, i (round.id)}
              <tr>
                <th scope="row">
                  <button type="button" class="ghost hand-number" aria-label={t('room.handDetails', { n: i + 1 })} onclick={() => openDetail(round.id)}>
                    {i + 1} <span aria-hidden="true">›</span>
                  </button>
                </th>
                {#each room.players as player (player.id)}<td>{@render score(round.delta[player.id] ?? 0)}</td>{/each}
              </tr>
            {/each}
            <tr class="spacer" aria-hidden="true"><td colspan={room.players.length + 1}></td></tr>
          {:else}
            <tr><th scope="row">{t('room.handsWon')}</th>{#each stats as stat (stat.playerId)}<td>{plain(stat.handsWon)}</td>{/each}</tr>
            <tr><th scope="row">{t('room.bestHand')}</th>{#each stats as stat (stat.playerId)}<td>{@render score(stat.bestHand)}</td>{/each}</tr>
            <tr><th scope="row">{t('room.worstHand')}</th>{#each stats as stat (stat.playerId)}<td>{@render score(stat.worstHand)}</td>{/each}</tr>
          {/if}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{t('payout.total')}</th>
            {#if view === 'hands'}
              {#each room.players as player (player.id)}<td>{@render score(room.totals[player.id] ?? 0)}</td>{/each}
            {:else}
              {#each stats as stat (stat.playerId)}<td>{@render score(stat.total)}</td>{/each}
            {/if}
          </tr>
        </tfoot>
      </table>
    </div>
  {/if}
</section>

{#if confirming}
<div class="confirm-shade">
<div class="confirm" role="dialog" aria-modal="true" aria-labelledby={voidTitle} tabindex="-1" onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeConfirm(); } if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); const buttons = e.currentTarget.querySelectorAll('button'); (document.activeElement === buttons[0] ? buttons[1] : buttons[0])?.focus(); } }}>
  <h2 id={voidTitle}>{t('room.void')}</h2>
  <p>{t('room.voidConfirm')}</p>
  <div class="row">
    <button type="button" class="ghost grow" bind:this={cancelButton} onclick={closeConfirm}>{t('room.cancel')}</button>
    <button type="button" class="primary grow" onclick={voidLast}>{t('room.voidYes')}</button>
  </div>
</div>
</div>
{/if}

<style>
  .score.pos::before, .score.neg::before { content: ""; display: inline-block; margin-right: 3px; border-inline: 4px solid transparent; vertical-align: middle; }
  .score.pos::before { border-bottom: 6px solid var(--pos); }
  .score.neg::before { border-top: 6px solid var(--neg); }
  .history { display: flex; flex-direction: column; min-width: 0; gap: 8px; }
  .history.embedded { flex: 1 1 auto; min-height: 0; }
  .head, .segments { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
  .head { flex: none; }
  .head h2 { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .embedded .head h2 { flex: 1; }
  .head .ledger { margin-inline-start: auto; }
  .head button, .hand-number { min-height: 44px; padding: .35em .65em; border-color: var(--brass); }
  .head button:disabled { border-style: dashed; }
  .segments button:first-child { border-start-end-radius: 0; border-end-end-radius: 0; }
  .segments button:last-child { border-start-start-radius: 0; border-end-start-radius: 0; margin-inline-start: -1px; }
  .segments { gap: 0; }
  .segments button:focus-visible { z-index: 1; }
  .tally-scroll { min-height: 0; max-width: 100%; overflow: auto; scroll-padding-block: calc(1.5rem + 15px); scrollbar-color: var(--brass) var(--bg-deep); }
  .embedded .tally-scroll { flex: 1 1 auto; }
  .tally-scroll, .detail { background: var(--bg-deep); border-radius: 12px; }
  .card .tally-scroll { max-height: min(440px, 58cqh); }
  table { width: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; font-size: 1rem; }
  .embedded .hands { height: 100%; }
  thead, tfoot { position: sticky; z-index: 1; background: var(--bg-deep); }
  thead { top: 0; color: var(--text-dim); }
  tfoot { bottom: 0; font-weight: 700; }
  th, td { padding: 7px 8px; text-align: right; }
  th:first-child { text-align: left; width: 1%; min-width: 62px; }
  th:not(:first-child), td { white-space: nowrap; }
  thead th { border-bottom: 1px solid var(--brass); }
  tfoot :is(th, td) { border-top: 1px solid var(--brass); }
  tbody tr:not(.spacer) > * { height: 44px; border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent); }
  .hands tbody tr:not(.spacer) > * { padding-block: 3px; }
  /* The empty row absorbs spare height when there are only a few hands. */
  .embedded .spacer td { height: 100%; }
  .spacer td { padding: 0; }
  .player { display: block; max-width: 0; min-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .hand-number { min-width: 44px; white-space: nowrap; }
  .hand-number:focus-visible { outline-offset: -3px; }
  .score { white-space: nowrap; }
  .detail { min-width: 0; min-height: 0; overflow: auto; overflow-wrap: anywhere; padding: 8px; }
  .embedded .detail { flex: 1 1 auto; }
  .card .detail { max-height: min(440px, 58cqh); }
  .description { margin: 0 0 10px; }
  .detail .sub { margin: 0 0 6px; font-size: .85rem; }
  .detail ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .detail li { display: flex; gap: 10px; }
  .detail .how { margin-top: 14px; }
  .rules { margin: 0 0 8px; padding: 0; list-style: none; display: grid; gap: 4px; }
  .rule { font-size: .9rem; color: var(--text-dim, inherit); padding-left: 10px; border-left: 3px solid var(--brass); }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .step { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 6px 0; border-top: 1px solid color-mix(in srgb, var(--line) 35%, transparent); }
  .nets { display: flex; flex-wrap: wrap; gap: 2px 10px; flex-basis: 100%; font-variant-numeric: tabular-nums; }
  .net, .mark { font-size: .85rem; }
  .confirm-shade { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: #0009; }
  .confirm { max-width: min(360px, calc(100cqw - 32px)); max-height: calc(100cqh - 24px); overflow: auto; border: 1px solid var(--brass); border-radius: var(--radius); background: var(--bg-raised); color: var(--text); padding: 18px; }
  .confirm .row { flex-wrap: wrap; }
  .confirm h2 { margin-top: 0; }
  @container stage (max-width: 740px) {
    table { font-size: .875rem; }
    th, td { padding-inline: 5px; }
  }
  :global(.stage[data-large]) .history.embedded { min-height: 196px; }
  :global(.stage[data-large]) table { font-size: 1rem; }
</style>
