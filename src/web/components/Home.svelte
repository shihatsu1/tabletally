<script lang="ts">
  import QrScanner from './QrScanner.svelte';
  import HomeMore from './HomeMore.svelte';
  import type { BotLevel } from '../../core/play';
  import { games } from '../../games';
  import { getEngine } from '../../games/engines';
  import { gameUis } from '../games';
  import { ROOM_CODE_LENGTH, ROOM_CODE_PATTERN } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { createRoom } from '../lib/session.svelte';
  import { canPersist, getItem } from '../lib/storage';

  const gameList = Object.values(games);
  const persists = canPersist();

  let roomName = $state(t('home.roomNameDefault'));
  let gameId = $state(gameList[0]?.id ?? '');
  let playerCount = $state(4);
  let unit = $state('pts');
  let hostName = $state(getItem('tt.name') ?? '');
  let busy = $state(false);
  let error = $state('');
  let joinCode = $state('');
  let scanning = $state(false);
  let botLevels = $state<BotLevel[]>([]);

  const counts = $derived(getEngine(gameId)?.playerCounts ?? games[gameId]?.playerCounts ?? [4]);
  const ui = $derived(gameUis[gameId]);
  // Scoring options start from the game's defaults and reset when the game or player count changes.
  let setup = $state<unknown>(undefined);
  let more = $state(false);
  const changed = $derived(
    roomName !== t('home.roomNameDefault') || unit !== 'pts' || botLevels.some((l) => l !== 'normal') ||
    (!!games[gameId] && JSON.stringify(setup) !== JSON.stringify(games[gameId]!.defaultSetup(playerCount))),
  );

  $effect(() => {
    const g = games[gameId];
    if (g) setup = g.defaultSetup(playerCount);
  });
  $effect(() => {
    if (!counts.includes(playerCount)) playerCount = counts[counts.length - 1] ?? 4;
  });
  // Computers can never fill the host's own seat.
  $effect(() => {
    if (botLevels.length > playerCount - 1) botLevels = botLevels.slice(0, playerCount - 1);
  });
  function setBotCount(n: number) {
    botLevels = Array.from({ length: n }, (_, i) => botLevels[i] ?? 'normal');
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (!roomName.trim() || !unit.trim()) { more = true; return; }
    busy = true;
    error = '';
    const res = await createRoom({ name: roomName, gameId, playerCount, unit, hostName, setup, bots: botLevels });
    busy = false;
    if (res.ok) location.hash = `#/r/${res.code}`;
    else error = t(`error.${res.code}`) !== `error.${res.code}` ? t(`error.${res.code}`) : res.message || t('error.generic');
  }

  const normalizedJoin = $derived(joinCode.trim().toUpperCase());
  const joinOk = $derived(ROOM_CODE_PATTERN.test(normalizedJoin));
  function join(e: SubmitEvent) {
    e.preventDefault();
    if (joinOk) location.hash = `#/r/${normalizedJoin}`;
  }
</script>

<div class="home">
<section class="join-pane">
<header class="hero"><h1>{t('home.gather')}</h1></header>
<form class="card join" onsubmit={join}>
  <h2>{t('home.join')}</h2>
  <label for="code">{t('home.code')}</label>
  <div class="row">
    <input id="code" bind:value={joinCode} placeholder={t('home.codeExample')} maxlength={ROOM_CODE_LENGTH} autocapitalize="characters" autocomplete="off" spellcheck="false" class="code" />
    <button type="submit" class="primary" disabled={!joinOk}>{t('home.go')}</button>
  </div>
  <button type="button" class="ghost scan" aria-expanded={scanning} onclick={() => (scanning = !scanning)}>{t('qr.scan')}</button>
  {#if scanning}<QrScanner onclose={() => (scanning = false)} onscan={(code) => { scanning = false; location.hash = `#/r/${code}`; }} />{/if}
  <p class="dim tag">{t('app.tagline')}</p>
</form>
</section>

<form class="card start" onsubmit={create}>
  <h2>{t('home.create')}</h2>

  <fieldset class="games"><legend class="sr-only">{t('home.game')}</legend>
    {#each gameList as g (g.id)}<button type="button" class="game-choice" aria-pressed={gameId === g.id} aria-label={t(`game.${g.id}`)} onclick={() => (gameId = g.id)}><img src={`/art/emblem-${g.id}.webp`} alt="" /><span>{t(`game.${g.id}.short`)}</span></button>{/each}
  </fieldset>

  <div class="seat-options" class:expanded={counts.length > 3 || playerCount > 4}>
  <div class="line" role="group" aria-labelledby="players-l">
    <span class="lbl" id="players-l">{t('home.players')}</span>
    <div class="chips">{#each counts as c (c)}<button type="button" class="ghost" aria-pressed={playerCount === c} onclick={() => (playerCount = c)}>{c}</button>{/each}</div>
  </div>
  <div class="line" role="group" aria-labelledby="bots-l">
    <span class="lbl" id="bots-l">{t('home.computers')}</span>
    <div class="chips">
      {#each Array.from({ length: playerCount }, (_, i) => i) as n (n)}<button type="button" class="ghost" aria-label={`${t('home.bots')}: ${n}`} aria-pressed={botLevels.length === n} onclick={() => setBotCount(n)}>{n}</button>{/each}
      <button type="button" class="ghost solo" aria-label={t('home.bots.solo')} onclick={() => setBotCount(playerCount - 1)}>{t('home.solo')}</button>
    </div>
  </div>

  </div>

  {#if !persists}<p class="warn" role="note">{t('home.noStorage')}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="finish">
    <label class="name-field" for="host-name">{t('home.yourName')}<input id="host-name" class="name" bind:value={hostName} placeholder={t('home.yourName')} maxlength="24" autocomplete="nickname" required /></label>
    <button type="button" class="ghost more" aria-haspopup="dialog" aria-expanded={more} onclick={() => (more = true)}>{t('home.more')}{#if changed}<span class="dot" aria-hidden="true"></span><span class="sr-only">{t('home.moreChanged')}</span>{/if}</button>
    <button type="submit" class="primary go-btn" disabled={busy}>{busy ? t('home.creating') : t('home.createBtn')}</button>
  </div>
</form>
</div>
{#if more}<HomeMore bind:roomName bind:unit bind:botLevels bind:setup {playerCount} {ui} onclose={() => (more = false)} />{/if}

<style>
  .home { min-width: 0; display: grid; gap: 0 14px; }
  .home > .card, .join-pane > .card { background: var(--felt-800); border: 2px solid var(--brass); color: var(--cream); }
  .home label, .home .lbl, .home .dim { color: var(--cream-dim); }
  .home h2 { color: var(--brass-soft); }
  .home input { background: var(--felt-900); color: var(--cream); border-color: var(--brass); }
  .home input::placeholder { color: var(--cream-dim); opacity: 1; }
  .home button.ghost { background: var(--felt-900); color: var(--cream); border-color: var(--brass); }
  .home button.ghost[aria-pressed='true'] { background: var(--brass); color: var(--felt-950); }
  /* disabled = quiet, solid, still readable; dashes are reserved for empty slots */
  .home button:disabled { opacity: 1; border-style: solid; border-color: color-mix(in srgb, var(--cream-dim) 40%, transparent); color: var(--cream-dim); }
  .home > .card, .join-pane > .card { margin: 10px 0; }
  .join-pane { min-width: 0; }
  .hero { margin: 20px 0; }
  .hero h1 { font-size: var(--step-2); line-height: 1.15; max-width: 17ch; }
  .tag { font-size: var(--step--1); margin: 12px 0 0; line-height: 1.35; }
  .scan { width: 100%; margin-top: 10px; }
  .code { text-transform: uppercase; letter-spacing: .28em; font-family: var(--font-display); font-weight: 700; font-variant-numeric: lining-nums; font-size: var(--step-1); min-width: 0; }
  .code::placeholder { letter-spacing: normal; font-size: var(--step-0); font-weight: 420; font-family: var(--font-ui); text-transform: none; }
  .games { border: 0; padding: 0; margin: 4px 0 8px; min-width: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .game-choice { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: start; gap: 2px; padding: 2px; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: var(--cream); }
  .game-choice img { display: block; width: clamp(56px, 10cqh, 96px); max-width: 100%; aspect-ratio: 1; object-fit: contain; border: 2px solid transparent; border-radius: 50%; opacity: .85; }
  .game-choice[aria-pressed='true'] img { border-color: var(--brass-soft); box-shadow: 0 0 0 2px var(--brass), 0 0 12px var(--brass); opacity: 1; }
  .game-choice[aria-pressed='true']::after { content: '✓'; position: absolute; top: 0; right: max(0px, calc(50% - 48px)); display: grid; place-items: center; width: 19px; height: 19px; border-radius: 50%; background: var(--brass-soft); color: var(--felt-950); font-size: 13px; font-weight: 800; }
  .game-choice span { display: block; font-family: var(--font-display); font-size: var(--step--1); line-height: 1.15; }
  .seat-options { display: flex; flex-wrap: wrap; gap: 4px 12px; }
  .seat-options .line { display: grid; gap: 4px; align-content: start; }
  .seat-options .lbl { flex-basis: auto; }
  .line { display: flex; align-items: center; gap: 10px; margin: 8px 0; }
  .lbl { flex: 0 0 5.2em; font-size: var(--step--1); color: var(--text-dim); line-height: 1.2; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chips button { width: 44px; height: 44px; min-width: 44px; min-height: 44px; padding: 3px; border: 3px solid var(--brass); border-radius: 50%; box-shadow: inset 0 0 0 3px var(--felt-900), inset 0 0 0 5px color-mix(in srgb, var(--brass) 55%, transparent); }
  .chips button.solo { width: auto; min-width: 44px; border-radius: 24px; }
  .chips .solo { font-size: var(--step--1); }
  .name-field { margin: 0; min-width: 0; }
  .name-field input { display: block; }
  .finish { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; margin-top: 12px; align-items: center; }
  .more { position: relative; white-space: nowrap; }
  .dot { position: absolute; top: 6px; right: 6px; width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
  .go-btn { white-space: nowrap; }
  .warn { margin: 10px 0 0; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--neg); font-size: .85rem; }

  /* Decoration uses its own space below the join card. */
  @container stage (width >= 700px) and (height >= 360px) {
    .join-pane::after { content: ''; display: block; width: 64px; height: 56px; margin-left: 12px; background: url('/art/stock-pile.webp') center / contain no-repeat; pointer-events: none; }
  }
  /* Landscape (every phone held sideways, tablets): Join on the left, Start on the right. */
  @container stage (aspect-ratio > 1) {
    .home { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); align-items: start; }
  }
  /* Short landscape stages (phones): everything on one screen, no scrolling. */
  @container stage (height < 520px) {
    .hero { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
  @container stage (aspect-ratio > 1) and (height < 520px) {
    .home > .card, .join-pane > .card { margin: 4px 0; padding: 10px 12px; }
    h2 { font-size: var(--step-0); margin: 0 0 6px; }
    .tag { margin-top: 8px; font-size: var(--step--2); }
    .chips button { min-height: 44px; }
    .more, .go-btn, .name { min-height: 44px; }
    .line { margin: 4px 0; gap: 4px; }
    .seat-options { gap: 0 10px; }
    .seat-options .line { display: flex; gap: 2px; align-items: center; }
    .seat-options { display: block; }
    .seat-options.expanded { display: block; }
    .seat-options.expanded .line { display: flex; gap: 4px; }
    .seat-options.expanded .lbl { flex-basis: 68px; }
    .seat-options.expanded .chips { flex-wrap: wrap; min-width: 0; }
    .seat-options.expanded .line { align-items: flex-start; }
    .lbl { flex-basis: 68px; font-size: var(--step--2); }
    .chips { gap: 2px; flex-wrap: wrap; }
    .chips button { min-width: 44px; min-height: 44px; padding: 4px; }
    .finish { gap: 6px; }
    .finish button { min-height: 44px; padding: 6px 8px; font-size: var(--step--1); }
    .finish input { min-width: 0; min-height: 44px; padding: 6px 8px; }
    .finish { margin-top: 2px; align-items: end; }
    .join label { margin: 0 0 2px; }
    .games { margin: 0 0 2px; }
    .game-choice img { width: 56px; }
    .game-choice span { font-size: var(--step--2); }
    .scan { margin-top: 6px; }
    .warn { margin-top: 6px; padding: 6px 10px; font-size: .75rem; }
  }
  @container stage (aspect-ratio > 1) and (height <= 340px) {
    .tag { display: none; }
    .games { gap: 2px; }
    .line { margin: 0; }
    .home > .card, .join-pane > .card { padding: 6px 8px; }
    .name-field { display: flex; align-items: center; gap: 4px; }
    .name-field input { flex: 1; width: 0; }
  }
  /* Upright (desktop portrait, or the keyboard is open): one column. */
  @container stage (aspect-ratio <= 1) {
    .home { grid-template-columns: minmax(0, 1fr); }
    .games { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .finish { grid-template-columns: minmax(0, 1fr) auto; }
    .finish .name-field { grid-column: 1 / -1; }
  }
</style>
