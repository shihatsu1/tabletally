<script lang="ts">
  import { onMount } from 'svelte';
  import QrScanner from './QrScanner.svelte';
  import HomeMore from './HomeMore.svelte';
  import type { BotLevel } from '../../core/play';
  import { games } from '../../games';
  import { getEngine } from '../../games/engines';
  import { gameUis } from '../games';
  import { ROOM_CODE_LENGTH, ROOM_CODE_PATTERN } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { createRoom } from '../lib/session.svelte';
  import { canPersist, getItem, setItem } from '../lib/storage';

  const gameList = Object.values(games);
  const persists = canPersist();
  const countsOf = (id: string) => getEngine(id)?.playerCounts ?? games[id]?.playerCounts ?? [4];
  const levels: readonly string[] = ['easy', 'normal', 'hard'];

  /** Last time's choices, used only if they still make sense; anything doubtful falls back to the defaults. */
  function savedChoices() {
    const fallback = { gameId: gameList[0]?.id ?? '', playerCount: 4, botLevels: [] as BotLevel[], setup: undefined as unknown, unit: 'pts', roomName: t('home.roomNameDefault') };
    try {
      const raw = JSON.parse(getItem('tt.choices') ?? 'null') as Record<string, unknown> | null;
      const game = raw && typeof raw.gameId === 'string' && Object.hasOwn(games, raw.gameId) ? games[raw.gameId] : undefined;
      if (!raw || !game) return fallback;
      const counts = countsOf(game.id);
      const playerCount = counts.includes(raw.playerCount as number) ? (raw.playerCount as number) : counts[counts.length - 1]!;
      const botLevels = Array.isArray(raw.botLevels) ? (raw.botLevels.filter((l) => levels.includes(l as string)) as BotLevel[]).slice(0, playerCount - 1) : [];
      let setup: unknown;
      try { if (raw.setup !== undefined && game.validateSetup(raw.setup, playerCount).length === 0) setup = raw.setup; } catch { setup = undefined; }
      const text = (v: unknown, max: number, or: string) => (typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : or);
      return { gameId: game.id, playerCount, botLevels, setup, unit: text(raw.unit, 12, fallback.unit), roomName: text(raw.roomName, 40, fallback.roomName) };
    } catch {
      return fallback;
    }
  }
  const saved = savedChoices();

  let roomName = $state(saved.roomName);
  let gameId = $state(saved.gameId);
  let playerCount = $state(saved.playerCount);
  let unit = $state(saved.unit);
  let hostName = $state(getItem('tt.name') ?? '');
  let busy = $state(false);
  let error = $state('');
  let joinCode = $state('');
  let scanning = $state(false);
  let botLevels = $state<BotLevel[]>(saved.botLevels);

  const counts = $derived(countsOf(gameId));
  const ui = $derived(gameUis[gameId]);
  // Scoring options start from the game's defaults and reset when the game or player count changes.
  let setup = $state<unknown>(saved.setup ?? games[saved.gameId]?.defaultSetup(saved.playerCount));
  let more = $state(false);
  const usual = $derived(!games[gameId] || JSON.stringify(setup) === JSON.stringify(games[gameId]!.defaultSetup(playerCount)));

  function resetFor(id: string, count: number) {
    gameId = id;
    playerCount = count;
    setup = games[id]?.defaultSetup(count);
    botLevels = botLevels.slice(0, count - 1); // computers can never fill the host's own seat
  }
  function pickGame(id: string) {
    if (id === gameId) return;
    const next = countsOf(id);
    resetFor(id, next.includes(playerCount) ? playerCount : next[next.length - 1]!);
  }
  const pickCount = (count: number) => { if (count !== playerCount) resetFor(gameId, count); };

  // "Back to your table": only shown once the server says the table still exists.
  let last = $state<{ code: string; name: string; gameId: string } | null>(null);
  onMount(() => {
    let found: { code?: unknown; name?: unknown; gameId?: unknown } | null = null;
    try { found = JSON.parse(getItem('tt.lastRoom') || 'null'); } catch { found = null; }
    if (!found || typeof found.code !== 'string' || !ROOM_CODE_PATTERN.test(found.code) || typeof found.name !== 'string' || typeof found.gameId !== 'string' || !Object.hasOwn(games, found.gameId)) return;
    const table = { code: found.code, name: found.name, gameId: found.gameId };
    void fetch(`/api/rooms/${table.code}/status`, { cache: 'no-store' }).then((res) => {
      if (res.ok) last = table;
      else if (res.status === 404) setItem('tt.lastRoom', ''); // gone for good; a network error or a rate limit keeps it
    }).catch(() => undefined);
  });

  async function create(e: SubmitEvent) {
    e.preventDefault();
    if (!roomName.trim() || !unit.trim()) { more = true; return; }
    busy = true;
    error = '';
    // remember exactly what was asked for, even if the form changes while the request is out
    const choices = JSON.stringify({ gameId, playerCount, botLevels, setup, unit, roomName });
    const res = await createRoom({ name: roomName, gameId, playerCount, unit, hostName, setup, bots: botLevels });
    busy = false;
    if (res.ok) setItem('tt.choices', choices);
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
  {#if last}
    <a class="btn ghost back" href={`#/r/${last.code}`}>
      <img src={`/art/emblem-${last.gameId}.webp`} alt="" />
      <span><b>{t('home.back')}</b><small>{last.name} · {t(`game.${last.gameId}.short`)} · {last.code}</small></span>
      <span class="go-mark" aria-hidden="true">›</span>
    </a>
  {/if}
  <h2>{t('home.create')}</h2>

  <fieldset class="games"><legend class="sr-only">{t('home.game')}</legend>
    {#each gameList as g (g.id)}<button type="button" class="game-choice" aria-pressed={gameId === g.id} aria-label={t(`game.${g.id}`)} onclick={() => pickGame(g.id)}><img src={`/art/emblem-${g.id}.webp`} alt="" /><span>{t(`game.${g.id}.short`)}</span></button>{/each}
  </fieldset>

  <div class="summary">
    <p>{t('home.summary.players', { n: playerCount })}{#if botLevels.length} · {t('home.summary.bots', { n: botLevels.length })}{/if} · {t(usual ? 'home.summary.usual' : 'home.summary.custom')}</p>
    <button type="button" class="ghost more" aria-haspopup="dialog" aria-expanded={more} onclick={() => (more = true)}>{t('home.change')}</button>
  </div>

  {#if !persists}<p class="warn" role="note">{t('home.noStorage')}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <div class="finish">
    <label class="name-field" for="host-name">{t('home.yourName')}<input id="host-name" class="name" bind:value={hostName} placeholder={t('home.yourName')} maxlength="24" autocomplete="nickname" required /></label>
    <button type="submit" class="primary go-btn" disabled={busy}>{busy ? t('home.creating') : t('home.createBtn')}</button>
  </div>
</form>
</div>
{#if more}<HomeMore bind:roomName bind:unit bind:botLevels bind:setup {playerCount} {counts} {pickCount} {ui} onclose={() => (more = false)} />{/if}

<style>
  .home { min-width: 0; display: grid; gap: 0 14px; }
  .home > .card, .join-pane > .card { background: transparent; border: 0; color: var(--cream); }
  .home label, .home .dim { color: var(--cream-dim); }
  .home h2 { color: var(--brass-soft); }
  .home input { background: var(--felt-900); color: var(--cream); border-color: var(--brass); }
  .home input::placeholder { color: var(--cream-dim); opacity: 1; }
  .home button.ghost { background: var(--felt-900); color: var(--cream); border-color: var(--brass); }
  /* disabled = quiet, solid, still readable; dashes are reserved for empty slots */
  .home button:disabled { opacity: 1; border-style: solid; border-color: color-mix(in srgb, var(--cream-dim) 40%, transparent); color: var(--cream-dim); }
  .home > .card, .join-pane > .card { margin: 10px 0; }
  .join-pane { min-width: 0; }
  .hero { margin: 20px 0; }
  .hero h1 { font-size: var(--step-2); line-height: 1.15; max-width: 17ch; }
  .tag { font-size: var(--step--1); margin: 12px 0 0; line-height: 1.35; }
  .scan { width: 100%; margin-top: 10px; }
  .code { text-transform: uppercase; letter-spacing: .28em; font-family: var(--font-display); font-weight: 700; font-variant-numeric: lining-nums; font-size: var(--step-1); min-width: 0; }
  .join input { padding-inline: 8px; }
  .code::placeholder { letter-spacing: normal; font-size: var(--step-0); font-weight: 420; font-family: var(--font-ui); text-transform: none; }
  .games { border: 0; padding: 0; margin: 4px 0 8px; min-width: 0; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .game-choice { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: start; gap: 2px; padding: 2px; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: var(--cream); }
  .game-choice img { display: block; width: clamp(56px, 10cqh, 96px); max-width: 100%; aspect-ratio: 1; object-fit: contain; border: 2px solid transparent; border-radius: 50%; opacity: .85; }
  .game-choice[aria-pressed='true'] img { border-color: var(--brass-soft); box-shadow: 0 0 0 2px var(--brass), 0 0 12px var(--brass); opacity: 1; }
  .game-choice[aria-pressed='true']::after { content: '✓'; position: absolute; top: 0; right: max(0px, calc(50% - 48px)); display: grid; place-items: center; width: 19px; height: 19px; border-radius: 50%; background: var(--brass-soft); color: var(--felt-950); font-size: 13px; font-weight: 800; }
  .game-choice span { display: block; font-family: var(--font-display); font-size: var(--step--1); line-height: 1.15; }
  .summary { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
  .summary p { flex: 1; min-width: 0; margin: 0; color: var(--cream-dim); }
  .summary button { flex: none; min-height: 44px; }
  .back { display: flex; justify-content: flex-start; gap: 10px; width: 100%; margin: 0 0 6px; padding: 4px 10px; text-align: left; border-color: var(--brass); color: var(--cream); }
  .back img { width: 38px; height: 38px; }
  .back span { min-width: 0; flex: 1; }
  .back b, .back small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.25; }
  .back small { color: var(--cream-dim); font-weight: 420; }
  .back .go-mark { flex: none; font-size: 1.3rem; }
  .name-field { margin: 0; min-width: 0; }
  .name-field input { display: block; }
  .finish { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin-top: 12px; align-items: center; }
  .go-btn { white-space: nowrap; min-width: 140px; }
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
    .go-btn, .name { min-height: 44px; }
    .summary { margin: 2px 0; font-size: var(--step--1); }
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
    .game-choice img { width: 48px; }
    .summary { margin: 0; }
    .back { margin-bottom: 2px; }
    .home > .card, .join-pane > .card { padding: 6px 8px; }
    /* the placeholder already says what goes here */
    .name-field { font-size: 0; }
    .name-field input { width: 100%; font-size: 1rem; }
  }
  /* narrow stages: the code box takes its own line so its hint is not cut */
  @container stage (aspect-ratio > 1) and (width < 640px) {
    .join :global(.row) { flex-wrap: wrap; }
    .join input { flex: 1 1 100%; width: 100%; }
    .join :global(.row button) { flex: 1 1 100%; }
  }
  /* Upright (desktop portrait, or the keyboard is open): one column. */
  @container stage (aspect-ratio <= 1) {
    .home { grid-template-columns: minmax(0, 1fr); }
    .games { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .finish .name-field { grid-column: 1 / -1; }
  }
</style>
