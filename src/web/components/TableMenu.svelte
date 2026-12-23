<script lang="ts" module>
  export type MenuTab = 'table' | 'scores' | 'rules';
</script>

<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { isPlayRunning, type RoomView } from '../../shared/protocol';
  import { getEngine } from '../../games/engines';
  import { gameUis } from '../games';
  import { fx, setSound } from '../lib/effects.svelte';
  import { displayName } from '../lib/format';
  import { t, ui, setLargeText } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import { voice, setVoice } from '../lib/voice.svelte';
  import History from './History.svelte';
  import HostKey from './HostKey.svelte';

  /** Everything that is not the hand itself, in three tabs. Used in the waiting room and during play. */
  let { room, isHost, start = 'table', onclose }: { room: RoomView; isHost: boolean; start?: MenuTab; onclose: () => void } = $props();

  let tab = $state<MenuTab>(untrack(() => start));
  const tabs: MenuTab[] = ['table', 'scores', 'rules'];
  const youId = $derived(session.you?.playerId ?? null);
  const live = $derived(session.status === 'live');
  const gameUi = $derived(gameUis[room.gameId]);
  const handRunning = $derived(isPlayRunning(session.play));
  // Seats are fixed once a hand has been dealt; hands that start from the last hand's chips (poker) cannot be voided.
  const seatsOpen = $derived(room.history.length === 0 && session.play === null);
  const linked = $derived(getEngine(room.gameId)?.linkedHands === true);
  const expiry = $derived(new Date(room.expiresAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
  const errorText = $derived(session.error ? (t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message) : '');

  let editing = $state<string | null>(null);
  let draft = $state('');
  const canRename = (p: RoomView['players'][number]): boolean => p.id === youId || (isHost && p.bot !== undefined);
  function saveRename() {
    const target = room.players.find((p) => p.id === editing);
    if (target && draft.trim() !== '') send(target.id === youId ? { t: 'rename', name: draft } : { t: 'rename', name: draft, playerId: target.id });
    editing = null;
  }

  let closeBtn: HTMLButtonElement;
  onMount(() => {
    const opener = document.activeElement;
    void tick().then(() => closeBtn.focus());
    return () => { void tick().then(() => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); }); };
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />
<div class="menu" role="dialog" aria-modal="true" aria-label={t('room.menu')}>
  <div class="head">
    <h2>{t('room.menu')}</h2>
    <div class="tabs" role="group" aria-label={t('room.menu')}>
      {#each tabs as id (id)}<button type="button" aria-pressed={tab === id} onclick={() => (tab = id)}>{t(`menu.tab.${id}`)}</button>{/each}
    </div>
    <button type="button" class="ghost close" bind:this={closeBtn} onclick={onclose}>{t('room.closeMenu')}</button>
  </div>
  {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}

  <div class="body" class:fill={tab === 'scores'}>
    {#if tab === 'table'}
      <div class="cols">
        <section>
          <h3>{t('room.players')}</h3>
          {#each room.players as p (p.id)}
            <div class="prow">
              <span class="pname">{displayName(p.name)}{#if p.bot} <small class="dim">· {t(`level.${p.bot}`)}</small>{/if}</span>
              {#if canRename(p)}<button type="button" class="ghost" aria-label={t('room.renameFor', { name: displayName(p.name) })} onclick={() => { editing = p.id; draft = p.name; }}>{t('room.rename')}</button>{/if}
              {#if isHost && !p.bot && p.id !== youId}<button type="button" class="ghost" disabled={!live} onclick={() => send({ t: 'makeHost', playerId: p.id })}>{t('room.makeHost')}</button>{/if}
              {#if isHost && p.id !== youId && seatsOpen}<button type="button" class="ghost" disabled={!live} onclick={() => send(p.bot ? { t: 'removeBot', playerId: p.id } : { t: 'removePlayer', playerId: p.id })}>{t('room.removeBot')}</button>{/if}
            </div>
          {/each}
          {#if editing}
            <form class="rename" onsubmit={(e) => { e.preventDefault(); saveRename(); }}>
              <input aria-label={t('room.rename')} bind:value={draft} maxlength="24" autocomplete="off" />
              <button type="submit" class="primary" disabled={draft.trim() === ''}>{t('room.renameSave')}</button>
              <button type="button" class="ghost" onclick={() => (editing = null)}>{t('room.renameCancel')}</button>
            </form>
          {/if}
        </section>
        <section>
          <h3>{t('menu.phone')}</h3>
          <div class="toggles">
            <button type="button" class="ghost" aria-pressed={voice.on} onclick={() => setVoice(!voice.on)}>{t('voice.setting')}: {t(voice.on ? 'nav.on' : 'nav.off')}</button>
            <button type="button" class="ghost" aria-pressed={fx.sound} onclick={() => setSound(!fx.sound)}>{t('nav.sound')}: {t(fx.sound ? 'nav.on' : 'nav.off')}</button>
            <button type="button" class="ghost" aria-pressed={ui.largeText} onclick={() => setLargeText(!ui.largeText)}>{t('nav.largeText')}: {t(ui.largeText ? 'nav.on' : 'nav.off')}</button>
          </div>
          <h3>{t('menu.table')}</h3>
          <p class="dim note">{t('room.expires', { when: expiry })}</p>
          <div class="toggles">
            {#if isHost}<button type="button" class="ghost" disabled={room.keepDays === 30 || !live} onclick={() => send({ t: 'keep', days: 30 })}>{room.keepDays === 30 ? t('room.keepOn') : t('room.keep')}</button>{/if}
            <a class="btn ghost" href="#/">{t('room.home')}</a>
          </div>
          {#if isHost}<HostKey code={room.code} />{/if}
        </section>
      </div>
    {:else if tab === 'scores'}
      <History {room} canVoid={isHost && !linked && !handRunning}>
        {#snippet close()}{/snippet}
      </History>
    {:else}
      <div class="cols">
        {#if isHost && room.history.length === 0 && gameUi && !handRunning}
          <section>
            <h3>{t('room.options')}</h3>
            <p class="dim note">{t('room.optionsNote')}</p>
            <gameUi.Setup setup={room.setup} playerCount={room.playerCount} onchange={(next: unknown) => send({ t: 'setup', setup: next })} />
          </section>
        {/if}
        {#if gameUi}
          <section>
            <h3>{t('room.rules')}</h3>
            <ul class="rules">{#each gameUi.rules(room.setup, t) as line (line)}<li>{line}</li>{/each}</ul>
          </section>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .menu { position: absolute; inset: 0; z-index: 30; display: flex; flex-direction: column; gap: 6px; background: var(--felt-900); color: var(--cream); padding: calc(var(--safe-top) + 4px) max(10px, var(--safe-right)) calc(var(--safe-bottom) + 6px) max(10px, var(--safe-left)); }
  .head { flex: none; display: flex; align-items: center; gap: 8px; }
  .head h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tabs { display: inline-flex; gap: 3px; padding: 3px; border-radius: 14px; background: var(--felt-950); }
  .tabs button { min-height: 44px; min-width: 44px; padding: 0 12px; border: 0; background: transparent; }
  .tabs button[aria-pressed='true'] { background: var(--brass); color: var(--felt-950); }
  .close { flex: none; min-height: 44px; border-color: var(--brass); }
  .error { margin: 0; }
  .body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .body.fill { display: flex; flex-direction: column; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px 22px; align-content: start; }
  .cols section { min-width: 0; }
  h3 { margin: 6px 0; font-family: var(--font-ui); font-size: var(--step--1); font-weight: 600; color: var(--cream-dim); }
  .prow { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; margin: 4px 0; }
  .pname { flex: 1 1 64px; min-width: 0; font-weight: 700; overflow-wrap: anywhere; }
  .prow button, .rename button, .toggles > * { min-height: 44px; border-color: var(--brass); }
  .prow button { padding: .25em .55em; font-size: var(--step--1); }
  .rename { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .rename input { flex: 1 1 140px; width: auto; min-width: 0; }
  .toggles { display: flex; flex-wrap: wrap; gap: 6px; }
  .toggles > * { flex: 1 1 130px; padding: .3em .6em; text-align: center; }
  .note { margin: 0 0 8px; font-size: var(--step--1); }
  .rules { margin: 0; padding-left: 1.2em; }
  .rules li { margin: .35em 0; }
  @container stage (aspect-ratio > 1) { .cols { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); align-items: start; } .cols > section:only-child { grid-column: 1 / -1; } }
  :global(.stage[data-large]) .head { flex-wrap: wrap; }
</style>
