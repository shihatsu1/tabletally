<script lang="ts">
  import { displayName } from '../lib/format';
  import { onMount, setContext, tick, untrack, type Snippet } from 'svelte';
  import { createBannerSlot, showNotice, clearNotice } from '../lib/banner.svelte';
  import { isPlayRunning, type RoomView } from '../../shared/protocol';
  import { fx, reducedMotion, setSound } from '../lib/effects.svelte';
  import { t, ui, setLargeText } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import TurnClock from './TurnClock.svelte';
  import VoiceButton from './VoiceButton.svelte';
  import { voice, setVoice } from '../lib/voice.svelte';
  import Icon from './Icon.svelte';
  import PlayTable from './PlayTable.svelte';
  import Reactions from './Reactions.svelte';

  interface Props {
    room: RoomView;
    isHost: boolean;
    /** Everything that is not the hand itself: history, options, rules, keep-alive. Lives behind the menu. */
    menu: Snippet;
    /** The points history alone, one tap from the header so anyone can look back at any time. */
    points?: Snippet;
  }
  let { room, isHost, menu, points }: Props = $props();

  const banner = createBannerSlot();
  setContext('tt-banner', banner);
  let menuOpen = $state(false);
  let sheetKind = $state<'menu' | 'points'>('menu');
  let menuBtn = $state<HTMLButtonElement | undefined>();
  let pointsBtn = $state<HTMLButtonElement | undefined>();
  let closeBtn = $state<HTMLButtonElement | undefined>();
  async function openMenu(kind: 'menu' | 'points' = 'menu') {
    sheetKind = kind;
    menuOpen = true;
    await tick();
    closeBtn?.focus();
  }
  async function closeMenu() {
    menuOpen = false;
    await tick(); // let the background become interactive again before moving focus back
    (sheetKind === 'points' ? pointsBtn : menuBtn)?.focus();
  }
  let reactOpen = $state(false);
  const youId = $derived(session.you?.playerId ?? null);

  // The hand fills the screen and the page never scrolls.
  onMount(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // The page's own nav and footer are hidden behind the screen; keep them out of the tab order too.
    const behind = [...document.querySelectorAll('main > nav, main > footer')];
    behind.forEach((el) => el.setAttribute('inert', ''));
    return () => {
      clearNotice(banner);
      document.body.style.overflow = prev;
      behind.forEach((el) => el.removeAttribute('inert'));
    };
  });

  // --- rename lives in the menu so the table stays compact
  let editing = $state<string | null>(null);
  let draft = $state('');
  const canRename = (p: RoomView['players'][number]): boolean => p.id === youId || (isHost && p.bot !== undefined);
  const live = $derived(session.status === 'live');
  let readyOffers = $state<typeof session.playFor>([]);
  $effect(() => {
    const offers = live && isPlayRunning(session.play) ? session.playFor : [];
    const offset = session.clockOffset;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      const now = Date.now() + offset;
      readyOffers = offers.filter((offer) => offer.availableAt <= now);
      const next = Math.min(...offers.filter((offer) => offer.availableAt > now).map((offer) => offer.availableAt));
      if (Number.isFinite(next)) timer = setTimeout(refresh, next - now);
    }
    refresh();
    return () => clearTimeout(timer);
  });
  const playForLabel = $derived(readyOffers.some((offer) => !offer.playerId)
    ? t('play.moveOn')
    : t('play.playFor', { names: readyOffers.map((offer) => room.players.find((p) => p.id === offer.playerId)?.name)
      .filter((name): name is string => name !== undefined).map(displayName).join(', ') }));

  function startRename(p: RoomView['players'][number]) {
    editing = p.id;
    draft = p.name;
  }
  function saveRename() {
    const target = room.players.find((p) => p.id === editing);
    if (target && draft.trim() !== '') send(target.id === youId ? { t: 'rename', name: draft } : { t: 'rename', name: draft, playerId: target.id });
    editing = null;
  }
  // A move the server refused: shake the hand once, so the player sees which part to fix. The error text also shows.
  let lastError: unknown = null;
  $effect(() => {
    const err = session.error;
    if (!err || err === lastError) return;
    lastError = err;
    showNotice(banner, errorText, 'error', 3500);
    if (err.code === 'offline' || reducedMotion()) return;
    for (const el of document.querySelectorAll('.pd .hand, .ps .hand, .ti .hand, .pk .hole')) {
      el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 280, easing: 'ease-out' });
    }
  });
  const errorText = $derived(session.error ? (t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message) : '');
  let seenHistory = untrack(() => room.history.length);
  let seenHand = session.play?.handNo;
  let seenRevision = session.play?.revision;
  let seenToAct = session.play?.toAct;
  let seenRoom = untrack(() => room);
  $effect(() => {
    const revision = session.play?.revision;
    const toAct = session.play?.toAct;
    const currentRoom = room;
    const changedPlay = revision !== seenRevision || toAct !== seenToAct;
    const updatedRoom = currentRoom !== seenRoom;
    untrack(() => {
      if (banner.notice && !banner.notice.action &&
          ((changedPlay && banner.notice.kind === 'info') || (updatedRoom && banner.notice.kind === 'error'))) clearNotice(banner);
    });
    seenRoom = currentRoom;
    seenRevision = revision;
    seenToAct = toAct;
  });
  $effect(() => {
    const history = room.history;
    const hand = session.play?.handNo;
    if (history.length > seenHistory) {
      const entries = history.slice(seenHistory);
      if (entries.at(-1)?.action === 'undo') {
        if (menuOpen) void closeMenu();
        showNotice(banner, t('room.handVoided'), 'info', 10000, {
          label: t('room.restoreShort'),
          onclick: () => { clearNotice(banner); send({ t: 'restore' }); },
        });
      } else if (entries.some(entry => entry.action === 'restore' || entry.action === 'add') && banner.notice?.action) clearNotice(banner);
    }
    if (seenHand !== undefined && hand !== undefined && hand !== seenHand && banner.notice?.action) clearNotice(banner);
    seenHistory = history.length; seenHand = hand;
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && menuOpen && closeMenu()} />
<div class="backdrop"></div>
<div class="screen">
  <div class="base" inert={menuOpen}>
  <header>
    <h1 class="title"><strong>{room.name}</strong> <small class="dim"><span class="gname"><span class="full">{t(`game.${room.gameId}`)}</span><span class="short">{t(`game.${room.gameId}.short`)}</span></span> <span class="code" aria-label={`${t('room.codeLabel')}: ${room.code.split('').join(' ')}`}>{room.code}</span></small></h1>
    <div class="banner">
      {#if !live}<span class="status" role="status">{t('room.status.reconnecting')}</span>
      {:else if banner.notice}<span class="notice" role={banner.notice.kind === 'error' ? 'alert' : 'status'}>{banner.notice.text}</span>{#if banner.notice.action && isHost}<button type="button" class="ghost notice-action" onclick={banner.notice.action.onclick}>{banner.notice.action.label}</button>{/if}
      {:else if readyOffers.length && isPlayRunning(session.play)}
        <button type="button" class="ghost play-for" title={playForLabel} onclick={() => send({ t: 'playFor' })}>{playForLabel}</button>
      {:else if banner.handover}{@render banner.handover()}
      {:else if banner.plaque}{#if room.gameId === 'pusoy' && !(youId && session.play?.pending?.includes(youId))}<TurnClock />{/if}{@render banner.plaque()}{/if}
    </div>
    {#if banner.lastHand}{@render banner.lastHand()}{/if}
    {#if youId}<VoiceButton header /><button type="button" class="ghost icon" aria-label={t('react.open')} aria-expanded={reactOpen} onclick={() => (reactOpen = !reactOpen)}><Icon name="smile" /></button>{/if}
    {#if points}<button type="button" class="ghost icon" bind:this={pointsBtn} onclick={() => openMenu('points')} aria-label={t('room.pointsCount', { n: room.rounds.length })}><Icon name="cards" /></button>{/if}
    <button type="button" class="ghost icon" aria-label={t('room.menu')} bind:this={menuBtn} onclick={() => openMenu('menu')}><Icon name="menu" /></button>
  </header>

  {#if reactOpen && youId}<div class="react"><Reactions /></div>{/if}

  <!-- While the connection is down nothing can be played, so no move is ever silently lost. -->
  <div class="play" inert={!live} class:offline={!live}><PlayTable {room} {isHost} /></div>
  </div>

  {#if menuOpen}
    <div class="sheet" role="dialog" aria-modal="true" aria-label={t(sheetKind === 'points' ? 'room.pointsTitle' : 'room.menu')}>
      <div class="sheet-head">
        <strong>{t(sheetKind === 'points' ? 'room.pointsTitle' : 'room.menu')}</strong>
        <button type="button" class="ghost" bind:this={closeBtn} onclick={closeMenu}>{t('room.closeMenu')}</button>
      </div>
      <div class="sheet-body" class:points-body={sheetKind === 'points'}>
        {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
        {#if sheetKind === 'points' && points}
          {@render points()}
        {:else}
        <section class="card">
          <div class="row">
            <button type="button" class="ghost grow" aria-pressed={voice.on} onclick={() => setVoice(!voice.on)}>{t('voice.setting')}: {t(voice.on ? 'nav.on' : 'nav.off')}</button>
            <button type="button" class="ghost grow" aria-pressed={fx.sound} onclick={() => setSound(!fx.sound)}>{t('nav.sound')}: {t(fx.sound ? 'nav.on' : 'nav.off')}</button>
            <button type="button" class="ghost grow" aria-pressed={ui.largeText} onclick={() => setLargeText(!ui.largeText)}>{t('nav.largeText')}: {t(ui.largeText ? 'nav.on' : 'nav.off')}</button>
            <a class="btn ghost" href="#/">{t('room.home')}</a>
          </div>
        </section>
        <section class="card">
          <h2>{t('room.players')}</h2>
          {#each room.players as p (p.id)}
            <div class="row prow">
              <span class="grow">{displayName(p.name)}{#if p.bot} <small class="dim">· {t(`level.${p.bot}`)}</small>{/if}</span>
              {#if canRename(p)}<button type="button" class="ghost" onclick={() => startRename(p)}>{t('room.rename')}</button>{/if}
              {#if isHost && !p.bot && p.id !== youId}<button type="button" class="ghost" disabled={!live} onclick={() => send({ t: 'makeHost', playerId: p.id })}>{t('room.makeHost')}</button>{/if}
            </div>
          {/each}
          {#if editing}
            <form class="rename" onsubmit={(e) => { e.preventDefault(); saveRename(); }}>
              <div class="row">
                <input aria-label={t('room.rename')} bind:value={draft} maxlength="24" autocomplete="off" />
                <button type="submit" class="primary" disabled={draft.trim() === ''}>{t('room.renameSave')}</button>
                <button type="button" class="ghost" onclick={() => (editing = null)}>{t('room.renameCancel')}</button>
              </div>
            </form>
          {/if}
        </section>
        {@render menu()}
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .backdrop { position: absolute; inset: 0; z-index: 20; background: var(--felt-900, #082a21); }
  /* The in-hand screen is always the dark felt table, whatever the page scheme: avatars and the hand sit on it, not on the cream page. */
  .screen { --text: var(--cream); --text-dim: var(--cream-dim); --accent: var(--brass-soft); --pos: var(--mint); --neg: #ff967a; --warn: #ffc861;
    --bg: var(--felt-900); --bg-raised: var(--felt-700); --bg-deep: var(--felt-950); --line: color-mix(in srgb, var(--brass) 50%, transparent); color: var(--cream); color-scheme: dark;
    position: absolute; z-index: 21; inset: 0; width: 100%; height: 100%; overflow: hidden; display: flex; flex-direction: column;
    padding: calc(var(--safe-top) + 2px) max(8px, var(--safe-right)) calc(var(--safe-bottom) + 4px) max(8px, var(--safe-left)); }
  .base { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
  header { position: relative; display: flex; align-items: center; gap: 6px; height: 44px; min-height: 44px; flex: none; }
  .title { flex: 0 1 120px; min-width: 64px; margin: 0; font-family: var(--font-ui); font-weight: 400; line-height: 1.2; text-shadow: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: var(--step-0); }
  /* two lines, so the table name and the room code friends type both keep the full width beside the buttons */
  .title { display: flex; flex-direction: column; justify-content: center; }
  .title strong { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  .title small { display: flex; gap: .3em; min-width: 0; max-width: 100%; }
  .gname .short { display: none; }
  @container stage (width < 700px) { .gname .full { display: none; } .gname .short { display: inline; } }
  .gname .short { display: none; }
  @container stage (width < 700px) { .gname .full { display: none; } .gname .short { display: inline; } }
  .gname { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .code { flex: none; padding: 0 4px; border: 1px solid var(--line); border-radius: 5px; font-family: monospace; letter-spacing: .04em; }
  .title strong { font-family: var(--font-display); font-variation-settings: 'SOFT' 100; font-weight: 800; font-size: var(--step-1); color: var(--accent); text-shadow: var(--sign-shadow); }
  .title small { font-size: var(--step--2); font-weight: 500; color: var(--cream-dim); }
  /* the banner is one line: text ellipsizes before anything overlaps, and the header never grows past its 44 px */
  .banner :global(.status) { flex: 0 1 auto; min-width: 0; max-height: 44px; overflow: hidden; }
  .banner :global(.status .msg) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .banner { container-type: inline-size; flex: 1 0 auto; min-width: 0; display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
  /* a narrow banner gives up the "?" first: the rules are also in the menu */
  @container (width < 250px) { .banner :global(.help) { display: none; } }
  .status { flex: none; font-size: .75rem; color: #ffb79e; white-space: nowrap; }
  .status::before { content: ''; display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--coral, #e4572e); margin-right: 4px; vertical-align: middle; }
  .icon { flex: none; width: 44px; height: 44px; min-height: 44px; min-width: 44px; padding: 0; border-radius: 12px; display: inline-grid; place-items: center; color: var(--accent); }
  /* a pop-over under the header, so opening it never pushes the game down */
  .react { position: absolute; z-index: 8; top: calc(var(--safe-top) + 46px); left: 10px; right: 10px; padding: 4px 2px; border-radius: 12px; border: 1px solid var(--line); background: var(--bg, #0b2f25); box-shadow: 0 8px 20px rgba(0,0,0,.45); }
  .notice { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--cream); }
  .play-for { min-width: 0; max-width: 100%; min-height: 44px; padding: 0 8px; font-size: .8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .notice-action { flex: none; min-height: 44px; }
  .sheet-body > .error { grid-column: 1 / -1; margin: 0; }
  .play.offline { opacity: .55; filter: grayscale(.4); }
  .play { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; overflow: visible; /* clipped at the sides and top, but a bleeding hand may run on through the bottom safe-area band to the screen edge */ clip-path: inset(0 0 calc(-1 * (var(--safe-bottom, 0px) + 4px)) 0); padding-top: 0; /* room for the 24 px "Last hand" pill above the table */ }
  .sheet { position: absolute; inset: 0; width: 100%; margin: auto; z-index: 30; display: flex; flex-direction: column; background: var(--bg, #0b2f25); padding: calc(var(--safe-top) + 6px) 10px 10px; }
  .sheet-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 8px; }
  .sheet-body { flex: 1; min-width: 0; min-height: 0; overflow-y: auto; overflow-x: hidden; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; align-content: start; }
  .sheet-body :global(.row) { flex-wrap: wrap; min-width: 0; }
  .sheet-body :global(.card) { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
  .sheet-body :global(input) { min-width: 0; }
  .points-body { scrollbar-width: auto; scrollbar-color: var(--brass) var(--bg-deep); padding-bottom: 26px; }
  /* a fade at the bottom edge: more rounds below, scroll */
  .points-body::after { content: ''; position: sticky; bottom: -26px; display: block; height: 34px; margin-top: -34px; background: linear-gradient(to bottom, transparent, var(--bg-deep, #0a2a20) 85%); pointer-events: none; }
  .points-body :global(.card) { width: min(900px, 100%); margin-inline: auto; }
  @container stage (aspect-ratio > 1) { .sheet-body:not(.points-body) { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .prow { align-items: center; margin: 4px 0; }
  .rename { margin-top: 8px; }
  :global(.stage[data-large]) .base { overflow-y: auto; }
  :global(.stage[data-large]) header { height: auto; min-height: 44px; flex-wrap: wrap; }
  :global(.stage[data-large]) .title { flex: 1 0 100%; min-width: 0; white-space: normal; overflow: visible; }
  :global(.stage[data-large]) .title strong, :global(.stage[data-large]) .gname { white-space: normal; overflow: visible; overflow-wrap: anywhere; }
  :global(.stage[data-large]) .title small { flex-wrap: wrap; }
  :global(.stage[data-large]) .banner { flex: 1 1 100%; justify-content: flex-start; flex-wrap: wrap; container-type: normal; }
  :global(.stage[data-large]) .banner :global(.status), :global(.stage[data-large]) .notice { max-height: none; white-space: normal; overflow: visible; overflow-wrap: anywhere; }
  :global(.stage[data-large]) .banner :global(.status .msg) { white-space: normal; overflow: visible; }
  :global(.stage[data-large]) .play { overflow: visible; flex: none; min-height: 0; justify-content: flex-start; }
  :global(.stage[data-large]) .sheet-head { flex: none; gap: 8px; }
  @container (width < 280px) { .banner :global(.phase-hint) { display: none; } }
  .banner :global(.status), .banner :global(.status.mine), .banner :global(.status.yourturn) { border: 0; background: transparent; padding: 0; }
  /* wide stages give the title room for the full game name (after the base rule, or it never wins) */
  /* the banner is size-contained, so it never asks for room: on the narrowest stages the title gives up width so the header buttons do not spill over it */
  @container stage (width < 620px) { .title { flex-basis: 102px; } }
  @container stage (width >= 700px) { .title { flex: 0 1 300px; } }
</style>
