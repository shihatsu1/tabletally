<script lang="ts">
  import type { LobbyInfo } from '../../shared/protocol';
  import { setLargeText, t, ui } from '../lib/i18n.svelte';
  import { send, session, sitDown } from '../lib/session.svelte';
  import { getItem } from '../lib/storage';
  import FeltRoom from './FeltRoom.svelte';
  import Sheet from './Sheet.svelte';

  /** What an unseated phone sees: the table from the door. Names stay hidden until you sit. */
  let { lobby }: { lobby: LobbyInfo } = $props();

  const live = $derived(session.status === 'live');
  const free = $derived(lobby.status === 'open' ? Math.max(0, lobby.playerCount - lobby.seated) : 0);
  const errorText = $derived(session.error ? (t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message || t('error.generic')) : '');

  let sitting = $state(false);
  let hostBack = $state(false);
  let joinName = $state(getItem('tt.name') ?? '');
  let keyText = $state('');
  const keyOk = $derived(/^[A-Z2-9]{12}$/.test(keyText.replace(/[\s-]/g, '').toUpperCase()));
  // the last seat can go while the sheet is open: forget it, so errors show and it does not reopen by itself
  $effect(() => { if (lobby.status !== 'open') sitting = false; });
  const reclaim = () => send({ t: 'reclaim', key: keyText.replace(/[\s-]/g, '').toUpperCase() });
  const sit = () => { if (joinName.trim() !== '' && live) sitDown(joinName); };
</script>

<div class="lobby">
  <FeltRoom title={lobby.name} label={t('room.seatsTitle')} seats={lobby.playerCount}>
    {#snippet sub()}{t(`game.${lobby.gameId}`)} · {t('room.seats', { n: lobby.seated, total: lobby.playerCount })}{/snippet}
    {#snippet actions()}
      <button type="button" class="ghost tool" aria-pressed={ui.largeText} aria-label={`${t('nav.largeText')}: ${t(ui.largeText ? 'nav.on' : 'nav.off')}`} onclick={() => setLargeText(!ui.largeText)}>Aa</button>
      <a class="btn ghost tool" href="#/">{t('room.home')}</a>
    {/snippet}
    {#snippet seat(i: number)}
      {#if i < free}
        <button type="button" class="seat free" disabled={!live} aria-haspopup="dialog" onclick={() => (sitting = true)}>+ {t('room.joinBtn')}</button>
      {:else}
        <div class="seat"><span class="ghosty" aria-hidden="true"></span><span>{t('lobby.taken')}</span></div>
      {/if}
    {/snippet}
    {#snippet centre()}
      <img class="emblem" src={`/art/emblem-${lobby.gameId}.webp`} alt="" />
      {#if lobby.status === 'open'}
        <h2>{t('lobby.tapSeat')}</h2>
      {:else}
        <p class="msg" role="status">{t(lobby.status === 'full' ? 'lobby.full' : 'lobby.started')}</p>
      {/if}
      {#if errorText && !hostBack && !sitting}<p class="error" role="alert">{errorText}</p>{/if}
      <button type="button" class="ghost" aria-haspopup="dialog" onclick={() => (hostBack = true)}>{t('lobby.imHost')}</button>
    {/snippet}
  </FeltRoom>
</div>

{#if sitting && lobby.status === 'open'}
  <Sheet title={t('room.joinBtn')} onclose={() => (sitting = false)}>
    <form onsubmit={(e) => { e.preventDefault(); sit(); }}>
      <label for="join-name">{t('home.yourName')}</label>
      <div class="row"><input id="join-name" bind:value={joinName} maxlength="24" autocomplete="nickname" /><button type="submit" class="primary nowrap" disabled={joinName.trim() === '' || !live}>{t('room.joinBtn')}</button></div>
    </form>
    {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
  </Sheet>
{/if}
{#if hostBack}
  <Sheet title={t('lobby.imHost')} onclose={() => (hostBack = false)}>
    <p class="dim note">{t('lobby.imHost.help')}</p>
    <label for="host-key">{t('room.hostKey')}</label>
    <div class="row"><input id="host-key" bind:value={keyText} maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" /><button type="button" class="primary nowrap" disabled={!keyOk || !live} onclick={reclaim}>{t('lobby.reclaim')}</button></div>
    {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
  </Sheet>
{/if}

<style>
  .lobby { display: contents; }
  .tool { min-height: 44px; min-width: 44px; padding: 0 12px; border-color: var(--brass); white-space: nowrap; }
  .seat { display: flex; align-items: center; justify-content: flex-start; gap: 8px; width: 100%; min-height: 54px; padding: 4px 8px; border-radius: 28px; background: color-mix(in srgb, var(--felt-950) 88%, transparent); color: var(--cream-dim); font-size: .8125rem; font-weight: 700; }
  .seat.free { justify-content: center; border: 2px dashed var(--accent); background: transparent; color: var(--accent); }
  .ghosty { flex: none; width: 40px; height: 40px; border: 2px solid var(--brass-deep); border-radius: 50%; background: var(--felt-700); }
  .emblem { flex: none; width: clamp(48px, 30cqh, 120px); aspect-ratio: 1; }
  h2, .msg { flex: none; margin: 0; }
  h2 { font-size: var(--step-1); }
  .msg { font: 650 var(--step-0)/1.3 var(--font-display); text-wrap: balance; }
  button.ghost { flex: none; min-height: 44px; border-color: var(--brass); }
  .nowrap { white-space: nowrap; }
  .note { margin-top: 0; }
</style>
