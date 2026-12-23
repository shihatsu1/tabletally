<script lang="ts">
  import { displayName } from '../lib/format';
  import { onDestroy, onMount } from 'svelte';
  import { getEngine } from '../../games/engines';
  import { isPlayRunning } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { showResult, resetCallouts, callouts } from '../lib/banners.svelte';
  import { celebrateRound, playTurn } from '../lib/effects.svelte';
  import { t } from '../lib/i18n.svelte';
  import { leaveRoomIfCurrent, openRoom, roomGeneration, send, session, sitDown } from '../lib/session.svelte';
  import { keepScreenAwake } from '../lib/wake-lock.svelte';
  import { getItem } from '../lib/storage';
  import HostKey from './HostKey.svelte';
  import History from './History.svelte';
  import Invite from './Invite.svelte';
  import PlayScreen from './PlayScreen.svelte';
  import Banners from './Banners.svelte';
  import Reactions from './Reactions.svelte';
  import VoiceButton from './VoiceButton.svelte';
  import Seats from './Seats.svelte';
  import Sheet from './Sheet.svelte';
  import Icon from './Icon.svelte';

  let { code }: { code: string } = $props();

  let reactionsOpen = $state(false);
  let myGeneration = 0;
  onMount(() => {
    if (!(import.meta.env.DEV && session.code === 'DEVFIX')) openRoom(code);
    myGeneration = roomGeneration();
  });
  onDestroy(() => {
    resetCallouts();
    // Clear the session AFTER this page has finished tearing down: its children read `session.room` while they
    // unmount, and a null room there throws. Never clear a room opened in the meantime.
    const mine = myGeneration;
    setTimeout(() => leaveRoomIfCurrent(mine), 0);
  });

  // Celebrate when a hand is recorded (not on first load, a void or a restore).
  let seenRounds: number | null = null;
  $effect(() => {
    const r = session.room;
    if (!r) return;
    const n = r.rounds.length;
    if (seenRounds !== null && n === seenRounds + 1 && r.history.at(-1)?.action === 'add') {
      const last = r.rounds[n - 1];
      const winner = last ? gameUis[r.gameId]?.winnerOf(last, r.setup) ?? null : null;
      const won = winner !== null && winner === session.you?.playerId;
      // Pusoy compares its rows one at a time (about 4.5 s), so the cheer waits for the last row
      if (r.gameId === 'pusoy') setTimeout(() => celebrateRound(won), 4600);
      else celebrateRound(won);
      const nameOf = (id: string) => displayName(r.players.find((p) => p.id === id)?.name ?? id);
      if (last) showResult({ handNo: session.play?.handNo ?? n, winner, mine: winner !== null && winner === session.you?.playerId, amount: last.delta[session.you?.playerId ?? ''] ?? 0, unit: r.unit, details: r.gameId === 'pusoy' || r.gameId === 'poker' });
      if (last) {
        const items = gameUis[r.gameId]?.banners(last, r.setup, nameOf, t) ?? [];
        callouts.special = items.slice(1).map(item => item.text).join(' · ') || null;
        if (r.gameId === 'poker') {
          const v = session.play?.view as { seat?: Record<string, { handName?: number | null }> } | undefined;
          if (Object.values(v?.seat ?? {}).some(entry => entry.handName != null)) callouts.special = t('callout.showdown');
        }
        if (r.gameId === 'pusoy') {
          const v = session.play?.view as { reveal?: Record<string, { natural: string | null }> } | undefined;
          const naturals = Object.entries(v?.reveal ?? {}).filter(([, entry]) => entry.natural).map(([id, entry]) => `${nameOf(id)}: ${t(`pusoy.n.${entry.natural}`)}!`);
          if (naturals.length) callouts.special = naturals.join(' · ');
        }

      }
    }
    seenRounds = n;
  });

  const room = $derived(session.room);
  const isHost = $derived(session.you?.isHost ?? false);
  const full = $derived(room ? room.players.length >= room.playerCount : false);
  const gameUi = $derived(room ? gameUis[room.gameId] : undefined);
  const live = $derived(session.status === 'live');
  const errorText = $derived(session.error ? t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message || t('error.generic') : '');

  let joinName = $state(getItem('tt.name') ?? '');
  let keyText = $state('');
  let hostBack = $state(false);
  const keyOk = $derived(/^[A-Z2-9]{12}$/.test(keyText.replace(/[\s-]/g, '').toUpperCase()));
  const reclaim = () => send({ t: 'reclaim', key: keyText.replace(/[\s-]/g, '').toUpperCase() });
  const handRunning = $derived(isPlayRunning(session.play));
  $effect(() => {
    if (handRunning && session.code === code && session.status !== 'closed') return keepScreenAwake();
  });

  let previousTurn: { connection: number; me: string; hand: number | undefined; acting: boolean } | null = null;
  $effect(() => {
    const me = session.you?.playerId;
    if (!me || session.code !== code || !live) {
      previousTurn = null;
      return;
    }
    const play = session.play;
    const acting = play?.toAct === me || play?.pending.includes(me) === true;
    const current = { connection: session.connection, me, hand: play?.handNo, acting };
    if (acting && previousTurn?.connection === current.connection && previousTurn.me === me &&
        (!previousTurn.acting || previousTurn.hand !== current.hand)) playTurn();
    previousTurn = current;
  });

  const levels = ['easy', 'normal', 'hard'] as const;
  // Hands that start from the last hand's chips (poker) cannot be voided.
  const linked = $derived(room !== null && getEngine(room.gameId)?.linkedHands === true);

  const expiry = $derived(
    room ? new Date(room.expiresAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '',
  );
</script>

<Banners />

{#if session.status === 'closed'}
  <section class="card">
    <h1>{t('room.status.closed')}</h1>
    <p>{t('room.expired')}</p>
    <a class="btn primary" href="#/">{t('room.home')}</a>
  </section>
{:else if !room && session.lobby}
  {@const lobby = session.lobby}
  <section class="card lobby">
    <div><h1>{lobby.name}</h1><p>{t(`game.${lobby.gameId}`)}</p><p>{t('room.seats', { n: lobby.seated, total: lobby.playerCount })}</p></div>
    <div class="lobby-action">
      {#if lobby.status === 'open'}{@render nameForm()}{:else}
        <p role="status">{t(lobby.status === 'full' ? 'lobby.full' : 'lobby.started')}</p><a class="btn" href="#/">{t('room.home')}</a>
      {/if}
      {#if errorText && !hostBack}<p class="error" role="alert">{errorText}</p>{/if}
      <button type="button" class="ghost" aria-haspopup="dialog" onclick={() => (hostBack = true)}>{t('lobby.imHost')}</button>
    </div>
  </section>
  {#if hostBack}<Sheet title={t('lobby.imHost')} onclose={() => (hostBack = false)}>
    <p class="dim note">{t('lobby.imHost.help')}</p>
    <label for="host-key">{t('room.hostKey')}</label>
    <div class="row"><input id="host-key" bind:value={keyText} maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false" /><button type="button" class="primary nowrap" disabled={!keyOk || !live} onclick={reclaim}>{t('lobby.reclaim')}</button></div>
    {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
  </Sheet>{/if}
{:else if !room}
  <section class="card">
    <h1 class="sr-only">{t('app.name')}</h1>
    <p>{t(session.status === 'reconnecting' ? 'room.status.reconnecting' : 'room.status.connecting')}</p>
    {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
  </section>
{:else if full}
  <PlayScreen {room} {isHost}>
    {#snippet menu()}
      {@render botsCard()}
      {@render optionsCard()}
      {#if isHost}<HostKey code={room.code} />{/if}
      {@render rulesCard()}
      <History {room} canVoid={isHost && !linked && !handRunning} />
      {@render keepCard()}
    {/snippet}
    {#snippet points()}
      <History {room} canVoid={false} />
    {/snippet}
  </PlayScreen>
{:else}
  <div class="waiting">
  <div class="waiting-table">
  <header class="head">
    <div class="grow">
      <h1>{room.name}</h1>
      <span class="dim">{t(`game.${room.gameId}`)} · {room.code}</span>
    </div>
    <span class="status" class:live>{t(`room.status.${live ? 'live' : 'reconnecting'}`)}</span>
  </header>

  {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}

  <Seats {room} youId={session.you?.playerId ?? null}>
    {#snippet center()}{#if gameUi?.Status}<gameUi.Status {room} />{/if}{/snippet}
  </Seats>
  {#if session.you?.playerId}<div class="talk"><VoiceButton /><button type="button" class="ghost reactbtn" aria-label={t('react.open')} aria-haspopup="dialog" onclick={() => (reactionsOpen = true)}><Icon name="smile" /></button></div>{/if}

  </div>
  <div class="waiting-right" class:guest={!isHost}>
  {#if isHost}<Invite code={room.code} />{/if}
  <div class="waiting-options">
  {#if isHost}
    <HostKey code={room.code} />
  {:else}
    <p class="dim center">{t('room.waitingFor', { n: room.playerCount - room.players.length })}</p>
  {/if}
  {@render botsCard()}
  {@render optionsCard()}
  {@render rulesCard()}
  {@render keepCard()}
  </div>
  </div>
  </div>
{/if}

{#if reactionsOpen}
  <Sheet title={t('react.title')} onclose={() => (reactionsOpen = false)}><Reactions /></Sheet>
{/if}

{#snippet botsCard()}
  {#if room && isHost && room.history.length === 0 && session.play === null}
    <section class="card">
      <h2>{t('room.seatsTitle')}</h2>
      {#if !full}
        <div class="bot-choices" role="group" aria-label={t('room.seatsTitle')}>
          {#each levels as l (l)}<button type="button" disabled={!live} onclick={() => send({ t: 'addBot', level: l })}>{t(`level.${l}`)}</button>{/each}
        </div>
      {/if}
      {#each room.players.filter((p) => p.id !== session.you?.playerId) as p (p.id)}
        <div class="row item">
          <span class="grow">{displayName(p.name)}{#if p.bot} · {t(`level.${p.bot}`)}{/if}</span>
          {#if !p.bot}<button type="button" class="ghost" disabled={!live} onclick={() => send({ t: 'makeHost', playerId: p.id })}>{t('room.makeHost')}</button>{/if}
          <button type="button" class="ghost" disabled={!live} onclick={() => send(p.bot ? { t: 'removeBot', playerId: p.id } : { t: 'removePlayer', playerId: p.id })}>{t('room.removeBot')}</button>
        </div>
      {/each}
    </section>
  {/if}
{/snippet}

{#snippet optionsCard()}
  {#if room && isHost && room.history.length === 0 && gameUi && !handRunning}
    <section class="card">
      <h2>{t('room.options')}</h2>
      <p class="dim note">{t('room.optionsNote')}</p>
      <gameUi.Setup setup={room.setup} playerCount={room.playerCount} onchange={(next: unknown) => send({ t: 'setup', setup: next })} />
    </section>
  {/if}
{/snippet}

{#snippet rulesCard()}
  {#if room && gameUi}
    <details class="card rules">
      <summary>{t('room.rules')}</summary>
      <ul>{#each gameUi.rules(room.setup, t) as line (line)}<li>{line}</li>{/each}</ul>
    </details>
  {/if}
{/snippet}

{#snippet keepCard()}
  {#if room}
    <section class="card">
      {#if isHost}
        <button type="button" class="ghost" disabled={room.keepDays === 30 || !live} onclick={() => send({ t: 'keep', days: 30 })}>
          {room.keepDays === 30 ? t('room.keepOn') : t('room.keep')}
        </button>
      {/if}
      <p class="dim note-end">{t('room.expires', { when: expiry })}</p>
    </section>
  {/if}
{/snippet}

{#snippet nameForm()}
  <label for="join-name">{t('home.yourName')}</label>
  <div class="row">
    <input id="join-name" bind:value={joinName} maxlength="24" autocomplete="nickname" onkeydown={(e) => e.key === 'Enter' && joinName.trim() && sitDown(joinName)} />
    <button type="button" class="primary nowrap" disabled={joinName.trim() === '' || !live} onclick={() => sitDown(joinName)}>{t('room.joinBtn')}</button>
  </div>
{/snippet}

<style>
  .waiting, .waiting-table, .waiting-right, .waiting-options { min-width: 0; min-height: 0; }
  .waiting { display: grid; gap: 8px; padding: 6px 0 4px; box-sizing: border-box; }
  .waiting-table { display: flex; flex-direction: column; gap: 4px; overflow-y: auto; overscroll-behavior: contain; }
  .reactbtn { min-width: 44px; min-height: 44px; padding: 0; border-radius: 12px; display: inline-grid; place-items: center; color: var(--accent); }
  .waiting-right { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 6px; }
  .waiting-right.guest { grid-template-rows: minmax(0, 1fr); }
  .waiting-options { overflow-y: auto; overscroll-behavior: contain; padding-bottom: 22px; scrollbar-width: thin; scrollbar-color: var(--brass) transparent; }
  /* a soft fade at the bottom edge: the cut-off card is more to scroll to, not clipped text under the footer */
  .waiting-options::after { content: ''; position: sticky; bottom: -22px; display: block; height: 30px; margin-top: -30px; background: linear-gradient(to bottom, transparent, var(--bg) 85%); pointer-events: none; }
  .waiting-options :global(.card) { margin: 4px 0; }
  .talk { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .bot-choices { display: flex; flex-wrap: wrap; gap: 6px; }
  .bot-choices button { min-height: 44px; }
  .lobby { display: grid; gap: 12px; }
  .lobby h1, .lobby p { margin: 0 0 6px; }
  .lobby-action { min-width: 0; }
  .lobby-action > button { margin-top: 4px; }
  .head { display: flex; align-items: flex-start; gap: 12px; margin-top: 8px; }
  .head h1 { margin: 0; }
  .status { flex: none; font-size: .8rem; padding: .25em .7em; border: 1px solid var(--line); border-radius: 999px; color: var(--text-dim); white-space: nowrap; }
  .status.live { color: var(--pos); border-color: var(--pos); }
  .rules summary { cursor: pointer; font-family: var(--font-display); font-size: 1.15rem; color: var(--accent); min-height: 44px; display: flex; align-items: center; }
  .rules ul { margin: 10px 0 0; padding-left: 1.2em; }
  .rules li { margin: .35em 0; }
  .item { margin-top: 8px; align-items: center; }
  .note { margin-top: 0; }
  .note-end { margin-bottom: 0; }
  .center { text-align: center; }
  .nowrap { white-space: nowrap; }
  @container stage (aspect-ratio > 1) {
    .waiting { grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); grid-template-rows: minmax(0, 1fr); }
    .lobby { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: center; }
  }
  @container stage (height < 460px) and (aspect-ratio > 1) { .waiting { height: 100%; } }
  @container stage (aspect-ratio <= 1) { .waiting-options { max-height: 40cqh; } }
</style>
