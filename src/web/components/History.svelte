<script lang="ts">
  import { displayName } from '../lib/format';
  import PayoutTable from './PayoutTable.svelte';
  import { payoutLabels, payoutRows } from '../lib/payout';
  import { tick, untrack } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import type { ExplainItem } from '../../core/game';
  import { fmt, plain } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';

  interface Props {
    room: RoomView;
    /** The host may void the last hand (and bring it back right after). */
    canVoid: boolean;
  }
  let { room, canVoid }: Props = $props();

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

  let open = $state<string | null>(untrack(() => room.rounds.at(-1)?.id ?? null));
  let confirming = $state(false);
  let cancelButton = $state<HTMLButtonElement>();
  let opener: HTMLElement | null = null;
  async function confirmVoid() { opener = document.activeElement as HTMLElement; confirming = true; await tick(); cancelButton?.focus(); }
  function closeConfirm() { confirming = false; opener?.focus(); }

  // The last thing that happened to the ledger was a void: the voided hand can still be brought back.
  const lastEntry = $derived(room.history.at(-1));
  const canRestore = $derived(canVoid && lastEntry?.action === 'undo');

  function voidLast() {
    closeConfirm();
    send({ t: 'undo' });
  }
</script>

<section class="card" inert={confirming}>
  <div class="row head">
    <h2 class="grow">{t('room.history')}</h2>
    {#if canRestore}
      <button type="button" class="ghost" disabled={!live} onclick={() => send({ t: 'restore' })}>{t('room.restore')}</button>
    {:else if canVoid && room.rounds.length > 0}
      <button type="button" class="ghost" disabled={!live} onclick={confirmVoid}>{t('room.void')}</button>
    {/if}
  </div>

  {#if room.rounds.length === 0}
    <p class="dim">{t('room.noRounds')}</p>
  {:else}
    <ol>
      {#each [...room.rounds].reverse() as r, i (r.id)}
        <li>
          <button type="button" class="log" aria-expanded={open === r.id} aria-controls="round-{r.id}" onclick={() => (open = open === r.id ? null : r.id)}>
            <!-- numbered by position, so a voided hand never leaves a gap -->
            <span class="dim n">{t('room.round', { n: room.rounds.length - i })}</span>
            <span class="grow what">{gameUi?.describe(r, room.setup, nameOf, t) ?? ''}</span>
            <svg class="chev" class:open={open === r.id} viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>

          {#if open === r.id}
            <div id="round-{r.id}" class="detail">
              {#if r.explain && payoutRows(r.explain, room.players.map((p) => p.id), r.delta, (key) => payoutLabels[key]).reconciled}
                <PayoutTable {room} round={r} {words} />
              {:else}
              <p class="dim sub">{t('room.roundTotals')}</p>
              <ul>
                {#each room.players as p (p.id)}
                  {@const v = r.delta[p.id] ?? 0}
                  <li><span class="grow">{displayName(p.name)}</span><span class="num score" class:pos={v > 0} class:neg={v < 0} aria-label={fmt(v)}>{plain(Math.abs(v))}</span></li>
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
                        <span class="mark" class:pos={m.v > 0} class:neg={m.v < 0}><span class="dim">{t(`pusoy.play.row.${m.row}`)}</span> <span aria-hidden="true">{m.v > 0 ? '✓' : m.v < 0 ? '✗' : '='}</span><span class="sr">{m.v > 0 ? '+' : m.v < 0 ? '−' : '0'}</span></span>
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
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
</section>

{#if confirming}
<div class="confirm-shade">
<div class="confirm" role="dialog" aria-modal="true" aria-labelledby="void-title" tabindex="-1" onkeydown={(e) => { if (e.key === 'Escape') closeConfirm(); if (e.key === 'Tab') { e.preventDefault(); const buttons = e.currentTarget.querySelectorAll('button'); (document.activeElement === buttons[0] ? buttons[1] : buttons[0])?.focus(); } }}>
  <h2 id="void-title">{t('room.void')}</h2>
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
  .head { align-items: center; }
  ol { list-style: none; margin: 0; padding: 0; }
  ol > li { border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent); }
  ol > li:last-child { border-bottom: 0; }
  .log { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: transparent; border: 0; border-radius: 10px; padding: 12px 4px; min-height: 52px; }
  .log:hover { background: color-mix(in srgb, var(--brass) 10%, transparent); }
  .n { flex: 0 0 6.5em; white-space: nowrap; }
  .what { min-width: 0; overflow-wrap: anywhere; }
  .chev { color: var(--accent); flex: none; transition: transform .15s ease; }
  .chev.open { transform: rotate(90deg); }
  .detail { margin: 0 4px 12px; padding: 12px; background: var(--bg-deep); border-radius: 12px; }
  .detail .sub { margin: 0 0 6px; font-size: .85rem; }
  .detail ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .detail li { display: flex; gap: 10px; }
  .how { margin-top: 14px; }
  .rules { margin: 0 0 8px; padding: 0; list-style: none; display: grid; gap: 4px; }
  .rule { font-size: .9rem; color: var(--text-dim, inherit); padding-left: 10px; border-left: 3px solid var(--brass); }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .step { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; padding: 6px 0; border-top: 1px solid color-mix(in srgb, var(--line) 35%, transparent); }
  .nets { display: flex; flex-wrap: wrap; gap: 2px 10px; flex-basis: 100%; font-variant-numeric: tabular-nums; }
  .net, .mark { font-size: .85rem; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .confirm-shade { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: #0009; }
  .confirm { max-width: min(360px, calc(100cqw - 32px)); border: 1px solid var(--brass); border-radius: var(--radius); background: var(--bg-raised); color: var(--text); padding: 18px; }
  .confirm h2 { margin-top: 0; }
  @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
</style>
