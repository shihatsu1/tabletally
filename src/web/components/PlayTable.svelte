<script lang="ts">
  import { finale } from '../lib/finale.svelte';
  import { winnerLead } from '../games/pusoy-dos/result';
  import type { PdView } from '../../games/pusoy-dos/engine';
  import type { TiView } from '../../games/tong-its/engine';
  import { displayName } from '../lib/format';
  import { getContext, setContext, type Snippet } from 'svelte';
  import type { BannerSlot } from '../lib/banner.svelte';
  import Sheet from './Sheet.svelte';
  import InSheet from './InSheet.svelte';
  import { DealControls } from '../lib/deal.svelte';
  import Callout from './Callout.svelte';
  import { isPlayRunning, PHRASES } from '../../shared/protocol';
  import { callouts } from '../lib/banners.svelte';
  import Table from './Table.svelte';
  import { gameUis } from '../games';
  import type { PlayEnvelope, RoomView } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import type { PkView } from '../../games/poker/engine';

  let { room, isHost }: { room: RoomView; isHost: boolean } = $props();

  const gameUi = $derived(gameUis[room.gameId]);
  const play = $derived(session.play);
  const winner = $derived(!finale.pending && !play?.unscored && room.history.at(-1)?.action !== 'undo' && room.rounds.length ? gameUi?.winnerOf(room.rounds.at(-1)!, room.setup) : null);
  const over = $derived(play !== null && !isPlayRunning(play));
  const pokerBusted = $derived.by(() => {
    const id = session.you?.playerId;
    if (finale.locked || !id || !play || !over || room.gameId !== 'poker' || room.players.find((p) => p.id === id)?.bot) return false;
    return (play.view as PkView).seat[id]?.stack === 0;
  });
  const won = $derived(callouts.result && callouts.result.handNo === play?.handNo ? callouts.result.mine : winner === session.you?.playerId);
  const nameOf = (id: string) => displayName(room.players.find((p) => p.id === id)?.name ?? id);

  // svelte-ignore state_referenced_locally
  const ctl = new DealControls(room.gameId);

  // Keep the last finished hand so anyone can look at it again once the next one is dealt.
  let lastDone = $state.raw<PlayEnvelope | null>(null);
  let pdLead = $state.raw<PdView['lead']>(null);
  let lastPdLead = $state.raw<PdView['lead']>(null);
  let pdHandNo: number | undefined;
  $effect(() => {
    if (room.gameId !== 'pusoy-dos') return;
    if (play?.handNo !== pdHandNo) {
      pdLead = null;
      pdHandNo = play?.handNo;
    }
    const lead = winnerLead(play);
    if (lead) pdLead = lead;
  });
  setContext('tt-pd-result', { get pdLead() { return pdLead; } });
  let showLast = $state(false);
  $effect(() => {
    if (play && over && !finale.pending && lastDone?.handNo !== play.handNo) {
      lastDone = play;
      lastPdLead = pdLead;
    }
  });
  const canShowLast = $derived(lastDone !== null && play !== null && !over && lastDone.handNo !== play.handNo);

  // The header centre shows the hand-over actions between hands, and the "Last hand" button when there is one.
  const banner = getContext<BannerSlot | undefined>('tt-banner');
  let optionsOpen = $state(false);
  let phrasesOpen = $state(false);
  $effect(() => {
    if (!banner) return;
    banner.handover = !play || (over && !finale.locked) ? handover : null;
    banner.lastHand = canShowLast ? lastBtn : null;
    return () => { banner.handover = null; banner.lastHand = null; };
  });
  // The result total and the quick phrases are drawn by the table, in the result strip.
  setContext('tt-after', { get snippet(): Snippet | null { return over && !finale.pending && !(showLast && canShowLast) ? afterRow : null; } });

</script>

{#snippet lastBtn()}<button type="button" class="ghost last" aria-expanded={showLast} onclick={() => (showLast = !showLast)}>{t('play.lastHand')}{#if showLast} <span aria-hidden="true">×</span>{/if}</button>{/snippet}
<div class="pt">
  {#if play?.unscored && !finale.pending}<p class="error" role="alert">{t('play.unscored')}</p>{/if}

  {#if showLast && canShowLast && lastDone && gameUi}
    <div class="lastview" class:tongits-last={room.gameId === 'tong-its'} role="dialog" aria-label={t('play.lastHand')}>
      <div class="lasthead"><strong>{t('play.lastHand')}</strong><button type="button" class="ghost" onclick={() => (showLast = false)}>{t('room.closeMenu')}</button></div>
      <InSheet play={lastDone} pdLead={lastPdLead}><gameUi.Play view={lastDone.view} stake={lastDone.stake} {nameOf} {room} onmove={() => undefined} /></InSheet>
    </div>
  {:else if play && gameUi}
    <gameUi.Play view={play.view} stake={play.stake} {nameOf} {room} onmove={(move: unknown) => send({ t: 'move', move })} />
  {:else}
    <Table {room}>{#snippet centre()}<p class="predeal">{isHost ? t('play.readyDeal') : t('play.waitDeal')}</p>{/snippet}</Table>
  {/if}

  <Callout {room} />
</div>

{#snippet afterRow()}
  {#if callouts.result && callouts.result.handNo === play?.handNo}
    {@const tongits = room.gameId === 'tong-its' && (play?.view as TiView).end?.ending === 'tongits'}
    <div class="ribbon" class:loss={!callouts.result.mine} role="status" title={callouts.special ?? undefined}>
      {#if tongits}<span class="medal">{t('banner.tongits')}</span>{/if}
      <strong>{t(callouts.result.mine ? 'callout.winner' : 'callout.lose')}</strong>
      {#if callouts.special}<small>{callouts.special}</small>{/if}
    </div>
  {/if}
  {#if session.you?.playerId}
    <div class="phrases" role="group" aria-label={t('callout.phrases')}>
      {#each PHRASES[won ? 'win' : 'loss'] as phrase (phrase)}
        <button type="button" onclick={() => send({ t: 'react', phrase })}>{t(`phrase.${phrase}`)}</button>
      {/each}
    </div>
    <!-- on a narrow strip the four phrases fold into one chip, so the scoreboard tile keeps its room -->
    <button type="button" class="phrasebtn" aria-label={t('callout.phrases')} aria-haspopup="dialog" onclick={() => (phrasesOpen = true)}><span aria-hidden="true">💬</span></button>
  {/if}
{/snippet}

{#snippet handover()}
  <div class="ho">
    {#if pokerBusted}
      <button type="button" class="ghost sitbtn" onclick={() => send({ t: 'pokerSitOut', sittingOut: !play?.sittingOutNext })}>{t(play?.sittingOutNext ? 'poker.buyBackIn' : 'poker.sitOut')}</button>
    {/if}
    {#if isHost}
      <button type="button" class="ghost optbtn" aria-label={t('play.handOptions')} onclick={() => (optionsOpen = true)}><span aria-hidden="true">⚙</span><span class="optword">{t('play.optionsShort')}</span></button>
      <button type="button" class="primary dealbtn" disabled={ctl.stake < 1} onclick={ctl.deal}>{#if play}<span class="long">{t('play.dealNext')}</span><span class="short">{t('play.dealShort')}</span>{:else}{t('play.deal')}{/if}</button>
    {:else if !pokerBusted}
      <span class="dim wait" role="status">{t(play ? 'play.waitNext' : 'play.waitDeal')}</span>
    {/if}
  </div>
{/snippet}

{#if phrasesOpen && over && !finale.pending && session.you?.playerId}
  <Sheet title={t('callout.phrases')} onclose={() => (phrasesOpen = false)}>
    <div class="phrasesheet">
      {#each PHRASES[won ? 'win' : 'loss'] as phrase (phrase)}
        <button type="button" onclick={() => { send({ t: 'react', phrase }); phrasesOpen = false; }}>{t(`phrase.${phrase}`)}</button>
      {/each}
    </div>
  </Sheet>
{/if}

{#if optionsOpen && !finale.locked}
  <Sheet title={t('play.handOptions')} onclose={() => (optionsOpen = false)}>
    <fieldset class="turns">
      <legend>{t('play.turnTime')}</legend>
      {#each ctl.choices as s (s)}
        <label class="turn" class:on={ctl.turnSeconds === s}>
          <input type="radio" name="turn-time" value={s} bind:group={ctl.turnSeconds} />
          <span>{ctl.label(s, t)}</span>
        </label>
      {/each}
    </fieldset>
    {#if ctl.stakeCfg}
      <label class="f"><span>{t(ctl.stakeCfg.label)}</span>
        <input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" bind:value={ctl.stakeText} />
      </label>
    {/if}
  </Sheet>
{/if}

<style>
  .predeal { margin: 0; height: 100%; display: grid; place-items: center; padding: 0 12px; text-align: center; color: var(--cream, #f3e9d2); font: 600 var(--step-0)/1.3 var(--font-ui); text-wrap: balance; }
  .ribbon { min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; padding: 2px 8px; border-radius: 8px; background: var(--brass-soft); color: var(--felt-950); font-size: var(--step--1); }
  .ribbon.loss { background: #3a3655; color: #f4f0ff; }
  .ribbon small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 100%; }
  .medal { animation: medal var(--pace-medal) ease both; font-weight: 900; }
  @keyframes medal { 0% { opacity: 0; transform: scale(.85); } 15%, 85% { opacity: 1; transform: none; } 100% { opacity: 0; } }
  .phrases { flex: 1 1 auto; display: flex; justify-content: center; gap: 4px; min-width: 0; }
  .phrasebtn { display: none; min-width: 44px; min-height: 44px; padding: 0; border-radius: 999px; font-size: 1.2rem; }
  .phrasesheet { display: flex; flex-wrap: wrap; gap: 8px; }
  .phrasesheet button { min-height: 44px; padding: 3px 12px; border-radius: 999px; }
  @container stage (width < 700px) { .phrases { display: none; } .phrasebtn { display: inline-grid; place-items: center; } }
  .phrases button { min-width: 44px; min-height: 44px; padding: 3px 8px; font-size: .75rem; border-radius: 999px; }
  .pt { position: relative; display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; max-height: 100%; }
  .last { flex: none; min-height: 44px; padding: 2px 10px; font-size: .75rem; border-radius: 999px; }
  .last[aria-expanded='true'] { background: var(--brass-soft); border-color: var(--brass); color: #1d1608; font-weight: 800; }
  .lastview { position: absolute; inset: 0; z-index: 9; display: flex; flex-direction: column; gap: 6px; background: var(--bg, #0b2f25); border-radius: 12px; }
  .lasthead { display: flex; justify-content: space-between; align-items: center; }
  /* hand-over actions in the header centre */
  .ho { display: flex; align-items: center; justify-content: flex-end; gap: 6px; min-width: 0; }
  .optbtn { flex: none; min-height: 44px; min-width: 44px; padding: 0 12px; border-radius: 22px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 700; }
  .sitbtn { min-height: 44px; padding: 2px 8px; border-radius: 22px; font-size: .8rem; line-height: 1.1; }
  .dealbtn { flex: none; min-height: 44px; padding: 0 16px; border-radius: 22px; white-space: nowrap; font-weight: 800; }
  .dealbtn .short { display: none; }
  @container stage (width < 700px) { .dealbtn .long { display: none; } .dealbtn .short { display: inline; } .optword { display: none; } }
  @container (width < 340px) {
    .ho:has(.sitbtn) .dealbtn .long, .ho:has(.sitbtn) .optword { display: none; }
    .ho:has(.sitbtn) .dealbtn { padding-inline: 8px; }
    .ho:has(.sitbtn) .dealbtn .short { display: inline; }
  }
  .wait { font-size: var(--step--1); line-height: 1.2; text-align: right; min-width: 0; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  /* the hand options sheet: every control has a visible label */
  .turns { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; margin: 0; padding: 0; border: 0; min-width: 0; }
  .turns legend { font-size: .8125rem; padding: 0; margin-bottom: 4px; color: var(--text-dim); }
  .turn { position: relative; display: grid; place-items: center; min-height: 44px; padding: 0 4px; border: 1px solid var(--line); margin-left: -1px; font-size: .85rem; font-weight: 600; text-align: center; cursor: pointer; color: var(--text); }
  .turn:first-of-type { margin-left: 0; border-radius: 12px 0 0 12px; }
  .turn:last-of-type { border-radius: 0 12px 12px 0; }
  .turn.on { z-index: 1; background: var(--brass-soft); border-color: var(--brass); color: #1d1608; }
  .turn input { position: absolute; opacity: 0; inset: 0; margin: 0; width: 100%; height: 100%; min-height: 0; cursor: pointer; }
  .turn:has(input:focus-visible) { outline: 3px solid var(--brass-soft); outline-offset: 2px; z-index: 2; }
  .f { display: flex; flex-direction: column; gap: 4px; font-size: .8125rem; margin: 0; color: var(--text-dim); }
  .f input { min-height: 44px; }
  /* The Last hand toggle in the stage header also closes the landscape view. */
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    :global(.stage:not([data-large])) .tongits-last .lasthead { display: none; }
  }
  @container stage (aspect-ratio > 1) {
    :global(.stage:not([data-large])) .lastview .lasthead { display: none; }
  }
</style>
