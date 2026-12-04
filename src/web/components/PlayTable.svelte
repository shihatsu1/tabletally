<script lang="ts">
  import { setContext } from 'svelte';
  import Callout from './Callout.svelte';
  import { PHRASES } from '../../shared/protocol';
  import { callouts } from '../lib/banners.svelte';
  import Table from './Table.svelte';
  import { gameUis } from '../games';
  import type { RoomView } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import { getItem, setItem } from '../lib/storage';

  let { room, isHost }: { room: RoomView; isHost: boolean } = $props();

  const gameUi = $derived(gameUis[room.gameId]);
  const play = $derived(session.play);
  const winner = $derived(room.rounds.length ? gameUi?.winnerOf(room.rounds.at(-1)!, room.setup) : null);
  const over = $derived(play !== null && play.toAct === null);
  // Pusoy: the win/loss phrases would give the result away before the rows are compared
  let phrasesReady = $state(true);
  $effect(() => {
    if (!over || room.gameId !== 'pusoy') { phrasesReady = true; return; }
    phrasesReady = false;
    const timer = setTimeout(() => (phrasesReady = true), 4600);
    return () => clearTimeout(timer);
  });
  const nameOf = (id: string) => room.players.find((p) => p.id === id)?.name ?? id;

  // svelte-ignore state_referenced_locally
  const stakeCfg = gameUis[room.gameId]?.stake;
  // svelte-ignore state_referenced_locally
  const saved = Number.parseInt(getItem(`tt.stake.${room.gameId}`) ?? '', 10);
  let stakeText = $state(String(Number.isSafeInteger(saved) && saved > 0 ? saved : stakeCfg?.start ?? 1));
  /** Time per turn: 30/45/60 seconds for one move, or the game's own choices (Pusoy sets a whole hand: 1-3 minutes). */
  // svelte-ignore state_referenced_locally
  const TURN_CHOICES: readonly number[] = [0, ...(gameUis[room.gameId]?.turnChoices ?? [30, 45, 60])];
  // svelte-ignore state_referenced_locally
  const inMinutes = gameUis[room.gameId]?.turnChoices !== undefined;
  // svelte-ignore state_referenced_locally
  const turnKey = `tt.turnSeconds.${room.gameId}`;
  const savedTurn = Number.parseInt(getItem(turnKey) ?? '0', 10);
  let turnSeconds = $state<number>(TURN_CHOICES.includes(savedTurn) ? savedTurn : 0);
  // Stakeless games (poker) still send a stake of 1; the server ignores it.
  const stake = $derived(!stakeCfg ? 1 : /^\d{1,8}$/.test(stakeText) ? Number.parseInt(stakeText, 10) : 0);

  function deal() {
    if (stake < 1) return;
    if (stakeCfg) setItem(`tt.stake.${room.gameId}`, String(stake));
    setItem(turnKey, String(turnSeconds));
    send({ t: 'deal', stake, turnSeconds });
  }

  // Keep the last finished hand so anyone can look at it again once the next one is dealt.
  let lastDone = $state<{ handNo: number; view: unknown; stake: number } | null>(null);
  let showLast = $state(false);
  $effect(() => {
    if (play && over && lastDone?.handNo !== play.handNo) lastDone = { handNo: play.handNo, view: play.view, stake: play.stake };
  });
  setContext('tt-last-hand', { get button() { return canShowLast ? lastBtn : null; } });
  const canShowLast = $derived(lastDone !== null && play !== null && !over && lastDone.handNo !== play.handNo);

</script>

{#snippet lastBtn()}<button type="button" class="ghost last" aria-expanded={showLast} onclick={() => (showLast = !showLast)}>{t('play.lastHand')}</button>{/snippet}
<div class="pt" class:summary={over && callouts.result !== null && !callouts.result.details}>
  {#if play?.unscored}<p class="error" role="alert">{t('play.unscored')}</p>{/if}

  {#if showLast && canShowLast && lastDone && gameUi}
    <div class="lastview" role="dialog" aria-label={t('play.lastHand')}>
      <div class="lasthead"><strong>{t('play.lastHand')}</strong><button type="button" class="ghost" onclick={() => (showLast = false)}>{t('room.closeMenu')}</button></div>
      <gameUi.Play view={lastDone.view} stake={lastDone.stake} {nameOf} {room} onmove={() => undefined} />
    </div>
  {:else if play && gameUi}
    <gameUi.Play view={play.view} stake={play.stake} {nameOf} {room} onmove={(move: unknown) => send({ t: 'move', move })} />
  {:else}
    <Table {room} />
  {/if}

  <Callout {room} />
  {#if over && (callouts.result || session.you?.playerId)}
    <!-- the total and the quick phrases share one row, so the results keep as much of the screen as possible -->
    <div class="after">
      <!-- Pusoy: the reveal shows each total once the rows are compared, so the chip would give the result away early -->
      {#if callouts.result && room.gameId !== 'pusoy'}
        <span class="result-total" class:loss={callouts.result.amount < 0} aria-live="polite">{callouts.result.amount > 0 ? '+' : ''}{callouts.result.amount} {callouts.result.unit}</span>
      {/if}
      {#if session.you?.playerId && phrasesReady}
        <div class="phrases" role="group" aria-label={t('callout.phrases')}>
          {#each PHRASES[winner === session.you.playerId ? 'win' : 'loss'] as phrase (phrase)}
            <button type="button" onclick={() => send({ t: 'react', phrase })}>{t(`phrase.${phrase}`)}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  {#if isHost && (!play || over)}
    <div class="deal" class:one={!stakeCfg}>
      <fieldset class="turns">
        <legend class="dim">{t('play.turnTime')}</legend>
        {#each TURN_CHOICES as s (s)}
          <label class="turn" class:on={turnSeconds === s}>
            <input type="radio" name="turn-time" value={s} bind:group={turnSeconds} />
            <span>{s === 0 ? t('play.turnTime.0') : inMinutes ? t('play.turnTime.m', { n: s / 60 }) : t('play.turnTime.s', { n: s })}</span>
          </label>
        {/each}
      </fieldset>
      {#if stakeCfg}
        <label class="f"><span class="dim">{t(stakeCfg.label)}</span>
          <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" bind:value={stakeText} />
        </label>
      {/if}
      <button type="button" class="primary" disabled={stake < 1} onclick={deal}>{t(play ? 'play.dealNext' : 'play.deal')}</button>
    </div>
  {:else if !play}
    <p class="dim wait">{t('play.waitDeal')}</p>
  {:else if over}
    <p class="dim wait">{t('play.waitNext')}</p>
  {/if}
</div>

<style>
  .summary :global(.finished .centre), .summary :global(.pk .felt), .summary :global(.ps .reveal), .summary :global(.pd .reveal) { visibility: hidden; }
  .after { flex: none; display: flex; align-items: center; justify-content: center; gap: 4px 10px; min-width: 0; }
  .result-total { flex: none; text-align: center; font: 900 clamp(18px, 3cqh, 28px) var(--font-display); line-height: 1.1; padding: 4px 10px; color: #ffe0a2; background: #082a22; border-radius: 8px; animation: total-rise .4s ease-out both; }
  .result-total.loss { color: #d8d9e2; }
  @keyframes total-rise { from { transform: translateY(8px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .result-total { animation: none; } }
  .phrases { flex: none; display: flex; justify-content: center; gap: 4px; min-width: 0; }
  .phrases button { min-width: 44px; min-height: 44px; padding: 3px 8px; font-size: .75rem; border-radius: 999px; }
  .pt { position: relative; display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1 1 auto; max-height: 100%; }
  .last { flex: none; min-height: 44px; padding: 2px 10px; font-size: .75rem; border-radius: 999px; }
  .lastview { position: absolute; inset: 0; z-index: 9; display: flex; flex-direction: column; gap: 6px; background: var(--bg, #0b2f25); border-radius: 12px; }
  .lasthead { display: flex; justify-content: space-between; align-items: center; }
  .deal { flex: none; display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(80px, .5fr) minmax(100px, 1fr); gap: 6px 8px; align-items: end; }
  .deal.one { grid-template-columns: minmax(0, 2fr) minmax(100px, 1fr); }
  .deal.one button { grid-column: auto; }
  .turns { grid-column: auto; display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; margin: 0; padding: 0; border: 0; min-width: 0; }
  .turns legend { font-size: .75rem; padding: 0; margin-bottom: 2px; }
  .turn { position: relative; display: grid; place-items: center; min-height: 44px; padding: 0 4px; border: 1px solid var(--line); margin-left: -1px; font-size: .85rem; font-weight: 600; text-align: center; cursor: pointer; color: var(--text); }
  .turn:first-of-type { margin-left: 0; border-radius: 12px 0 0 12px; }
  .turn:last-of-type { border-radius: 0 12px 12px 0; }
  .turn.on { z-index: 1; background: var(--brass-soft); border-color: var(--brass); color: #1d1608; }
  .turn input { position: absolute; opacity: 0; inset: 0; margin: 0; width: 100%; height: 100%; min-height: 0; cursor: pointer; }
  .turn:has(input:focus-visible) { outline: 3px solid var(--brass-soft); outline-offset: 2px; z-index: 2; }
  .f { display: flex; flex-direction: column; gap: 2px; font-size: .75rem; margin: 0; }
  .f input { min-height: 44px; }
  .wait { margin: 0; text-align: center; }
  /* short landscape screens: the labels above the turn-time buttons and the stake box stay for screen readers only, so the deal row is one row */
  @container stage (height <= 460px) {
    .pt { gap: 4px; }
    .turns legend, .f > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .f input { min-height: 44px; }
    .deal { align-items: center; }
    .deal button { min-height: 44px; padding-block: 6px; }
  }
</style>
