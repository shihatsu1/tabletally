<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { DealControls } from '../lib/deal.svelte';
  import { displayName, plain } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import { voice } from '../lib/voice.svelte';
  import FeltRoom from './FeltRoom.svelte';
  import Icon from './Icon.svelte';
  import Invite from './Invite.svelte';
  import Reactions from './Reactions.svelte';
  import Sheet from './Sheet.svelte';
  import TableMenu, { type MenuTab } from './TableMenu.svelte';
  import VoiceButton from './VoiceButton.svelte';
  import VoiceClip from './VoiceClip.svelte';

  /** Before the first hand: invite friends, fill seats, then deal, all on one table. */
  let { room, isHost }: { room: RoomView; isHost: boolean } = $props();

  const youId = $derived(session.you?.playerId ?? null);
  const live = $derived(session.status === 'live');
  const full = $derived(room.players.length >= room.playerCount);
  const gameUi = $derived(gameUis[room.gameId]);
  // svelte-ignore state_referenced_locally
  const ctl = new DealControls(room.gameId);
  const levels = ['easy', 'normal', 'hard'] as const;
  const errorText = $derived(session.error ? (t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message || t('error.generic')) : '');

  // you first (bottom left), then everyone in seating order, then the free seats
  const places = $derived.by(() => {
    const ps = room.players;
    const start = Math.max(0, ps.findIndex((p) => p.id === youId));
    return Array.from({ length: room.playerCount }, (_, k) => (k < ps.length ? ps[(start + k) % ps.length] : undefined));
  });

  let menu = $state<MenuTab | null>(null);
  let reactionsOpen = $state(false);
  let adding = $state(false);
  let selected = $state<string | null>(null);
  let renaming = $state(false);
  let draft = $state('');
  const person = $derived(room.players.find((p) => p.id === selected));
  type Player = RoomView['players'][number];
  const canAct = (p: Player): boolean => p.id === youId || isHost;
  function open(p: Player) {
    selected = p.id;
    renaming = p.id === youId;
    draft = p.name;
  }
  function saveRename() {
    if (person && draft.trim() !== '') send(person.id === youId ? { t: 'rename', name: draft } : { t: 'rename', name: draft, playerId: person.id });
    selected = null;
  }
  $effect(() => { if (selected && !person) selected = null; });
  $effect(() => { if (full) adding = false; });
  onDestroy(() => { menu = null; });
</script>

{#snippet face(p: Player)}
  <span class="avatar" aria-hidden="true"><span class="initial">{p.name.slice(0, 1).toUpperCase()}</span><img src={`/art/avatar-${1 + room.players.findIndex((player) => player.id === p.id) % 8}.webp`} alt="" width="160" height="160" loading="eager" decoding="async" /></span>
  <span class="details">
    <span class="name">{displayName(p.name)}</span>
    <span class="sub">{#if p.id === youId}<span class="tag">{t('room.you')}</span>{/if}{p.bot ? t('bot.tag', { level: t(`level.${p.bot}`) }) : !p.connected ? t('room.offline') : full ? `${plain(room.totals[p.id] ?? 0)} ${room.unit}` : t('room.status.live')}</span>
  </span>
{/snippet}

<div class="waiting">
  <FeltRoom title={room.name} label={t('room.seatsTitle')} seats={room.playerCount} inert={menu !== null}>
    {#snippet sub()}
      {#if errorText}<span class="error" role="alert">{errorText}</span>
      {:else if !live}<span role="status">{t('room.status.reconnecting')}</span>
      {:else}{t(`game.${room.gameId}`)} · {t('room.seats', { n: room.players.length, total: room.playerCount })}{#if full}{` · ${room.code}`}{/if}{/if}
    {/snippet}
    {#snippet actions()}
      {#if youId}<VoiceButton header /><button type="button" class="ghost icon" aria-label={t('react.open')} aria-haspopup="dialog" onclick={() => (reactionsOpen = true)}><Icon name="smile" /></button>{/if}
      <button type="button" class="ghost rulesbtn" aria-haspopup="dialog" onclick={() => (menu = 'rules')}>{t('room.tableRules')}</button>
      <button type="button" class="ghost icon" aria-label={t('room.menu')} aria-haspopup="dialog" onclick={() => (menu = 'table')}><Icon name="menu" /></button>
    {/snippet}

    {#snippet seat(i: number)}
      {@const p = places[i]}
      {#if p}
        <div class="seat" class:mine={p.id === youId} class:tap={canAct(p)}>
          {#if canAct(p)}
            <button type="button" class="hit" aria-haspopup="dialog" onclick={() => open(p)}>{@render face(p)}<span class="sr-only">{p.id === youId || p.bot ? t('room.renameFor', { name: displayName(p.name) }) : t('room.seatActions', { name: displayName(p.name) })}</span></button>
          {:else}<div class="hit">{@render face(p)}</div>{/if}
          {#if voice.latest[p.id]}<VoiceClip playerId={p.id} name={displayName(p.name)} />{/if}
          {#each session.reactions.filter((r) => r.from === p.id) as r (r.id)}<span class="react" aria-hidden="true">{r.phrase ? t(`phrase.${r.phrase}`) : r.emoji}</span>{/each}
        </div>
      {:else if isHost}
        <button type="button" class="seat free tap" disabled={!live} aria-haspopup="dialog" onclick={() => (adding = true)}>+ {t('room.addComputer')}</button>
      {:else}
        <div class="seat free">{t('room.freeSeat')}</div>
      {/if}
    {/snippet}

    {#snippet centre()}
      {#if gameUi?.Status}<gameUi.Status {room} />{/if}
      {#if !full && isHost}
        <Invite code={room.code} />
      {:else if !full}
        <p class="lbl">{t('room.codeLabel')}</p>
        <p class="bigcode">{room.code}</p>
        <h2>{t('room.waitingFor.short', { n: room.playerCount - room.players.length })}</h2>
        <p class="lbl">{t('room.hostDeals')}</p>
        <button type="button" class="ghost" aria-haspopup="dialog" onclick={() => (menu = 'rules')}>{t('room.rules')}</button>
      {:else if isHost}
        <h2 class="here">{t('room.everyoneHere')}</h2>
        {#if ctl.stakeCfg}
          <label class="stake"><span>{t(ctl.stakeCfg.label)}</span><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" bind:value={ctl.stakeText} /></label>
        {/if}
        <fieldset class="turns">
          <legend>{t('play.turnTime')}</legend>
          {#each ctl.choices as s (s)}
            <label class:on={ctl.turnSeconds === s}><input type="radio" name="turn-time" value={s} bind:group={ctl.turnSeconds} /><span>{ctl.label(s, t)}</span></label>
          {/each}
        </fieldset>
        <button type="button" class="primary deal" disabled={ctl.stake < 1 || !live} onclick={ctl.deal}>{t('play.deal')}</button>
      {:else}
        <h2>{t('room.everyoneHere')}</h2>
        <p class="lbl" role="status">{t('play.waitDeal')}</p>
        <button type="button" class="ghost" aria-haspopup="dialog" onclick={() => (menu = 'rules')}>{t('room.rules')}</button>
      {/if}
    {/snippet}
  </FeltRoom>
  {#if menu}<TableMenu {room} {isHost} start={menu} onclose={() => (menu = null)} />{/if}
</div>

{#if adding}
  <Sheet title={t('room.addComputerTitle')} onclose={() => (adding = false)}>
    <div class="choices">{#each levels as l (l)}<button type="button" class:primary={l === 'normal'} disabled={!live} onclick={() => { send({ t: 'addBot', level: l }); adding = false; }}>{t(`level.${l}`)}</button>{/each}</div>
    <p class="dim">{t('room.orFriend')}</p>
  </Sheet>
{/if}
{#if person}
  <Sheet title={displayName(person.name)} onclose={() => (selected = null)}>
    {#if renaming}
      <form class="choices" onsubmit={(e) => { e.preventDefault(); saveRename(); }}>
        <input aria-label={t('room.renameFor', { name: displayName(person.name) })} bind:value={draft} maxlength="24" autocomplete="off" />
        <button type="submit" class="primary" disabled={draft.trim() === ''}>{t('room.renameSave')}</button>
      </form>
    {:else}
      {#if person.bot}<button type="button" onclick={() => (renaming = true)}>{t('room.rename')}</button>
      {:else}<button type="button" disabled={!live} onclick={() => { send({ t: 'makeHost', playerId: person.id }); selected = null; }}>{t('room.makeHost')}</button>{/if}
      <button type="button" class="stop" disabled={!live} onclick={() => { send(person.bot ? { t: 'removeBot', playerId: person.id } : { t: 'removePlayer', playerId: person.id }); selected = null; }}>{t('room.removeFromTable')}</button>
    {/if}
  </Sheet>
{/if}
{#if reactionsOpen}
  <Sheet title={t('react.title')} onclose={() => (reactionsOpen = false)}><Reactions onpick={() => (reactionsOpen = false)} /></Sheet>
{/if}

<style>
  .waiting { display: contents; }
  .icon { width: 44px; height: 44px; min-height: 44px; padding: 0; display: inline-grid; place-items: center; border-color: var(--brass); color: var(--accent); }
  .rulesbtn { min-height: 44px; padding: 0 12px; border-color: var(--brass); white-space: nowrap; }
  .seat { position: relative; display: flex; align-items: center; min-width: 0; min-height: 54px; border-radius: 28px; border: 1px solid transparent; background: color-mix(in srgb, var(--felt-950) 88%, transparent); color: var(--cream); }
  .seat.tap { border-color: var(--brass); }
  .hit { flex: 1; min-width: 0; min-height: 52px; display: flex; align-items: center; gap: 8px; padding: 4px 8px; border: 0; border-radius: inherit; background: transparent; color: inherit; text-align: left; font-weight: 420; }
  .seat.free { justify-content: center; width: 100%; padding: 4px 8px; border: 2px dashed color-mix(in srgb, var(--accent) 60%, transparent); background: transparent; color: var(--accent); font-weight: 600; text-align: center; }
  button.seat.free:disabled { background: transparent; }
  .seat.free.tap { border-color: var(--accent); }
  .avatar { position: relative; flex: none; width: 40px; height: 40px; display: grid; place-items: center; border: 2px solid var(--brass); border-radius: 50%; background: var(--felt-700); font-family: var(--font-display); font-weight: 800; }
  .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
  .details { min-width: 0; flex: 1; display: block; line-height: 1.25; }
  .name, .sub { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font-size: .8125rem; font-weight: 700; }
  .sub { font-size: .6875rem; color: var(--cream-dim); }
  .tag { display: inline-block; margin-right: 4px; padding: 0 3px; border-radius: 4px; background: var(--brass-soft); color: var(--felt-950); font-weight: 800; }
  .seat :global(.clip) { flex: none; margin-right: 4px; }
  .react { position: absolute; left: 50%; top: 50%; z-index: 4; pointer-events: none; font-size: 1rem; white-space: nowrap; animation: bubble 2.4s ease-out forwards; }
  @keyframes bubble { 0% { opacity: 0; transform: translate(-50%, 0); } 12%, 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -20px); } }
  h2 { flex: none; margin: 0; font-size: var(--step-1); }
  .lbl { flex: none; margin: 0; font-size: var(--step--1); color: var(--cream-dim); }
  .bigcode { flex: none; margin: 0; font: 800 var(--step-2)/1 var(--font-display); letter-spacing: .14em; color: var(--accent); }
  button.ghost { flex: none; border-color: var(--brass); min-height: 44px; }
  .stake { flex: none; display: flex; align-items: center; justify-content: center; gap: 8px; margin: 0; }
  .stake input { width: 92px; min-height: 44px; text-align: center; border-color: var(--brass); }
  .turns { flex: none; display: flex; justify-content: center; gap: 3px; margin: 0; padding: 0; border: 0; min-width: 0; max-width: 100%; }
  .turns legend { width: 100%; text-align: center; font-size: .75rem; color: var(--cream-dim); padding: 0; }
  .turns label { position: relative; display: grid; place-items: center; min-width: 44px; min-height: 44px; margin: 0; padding: 0 6px; border: 1px solid var(--brass); border-radius: 12px; font-size: .8125rem; font-weight: 600; color: var(--cream); cursor: pointer; }
  .turns label.on { background: var(--brass); color: var(--felt-950); }
  .turns input { position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; min-height: 0; opacity: 0; cursor: pointer; }
  .turns label:has(input:focus-visible) { outline: 3px solid var(--brass-soft); outline-offset: 2px; }
  .deal { position: sticky; bottom: 0; z-index: 1; flex: none; min-width: min(190px, 100%); min-height: 48px; font-size: var(--step-1); font-weight: 800; }
  .choices { display: flex; flex-wrap: wrap; gap: 8px; }
  .choices > * { flex: 1 1 90px; min-height: 44px; }
  /* short stages (phones): the heading gives way so the controls fit without scrolling */
  @container stage (height < 420px) and (aspect-ratio > 1) { .here { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }
  @container stage (width < 640px) { .rulesbtn { padding: 0 8px; font-size: .8rem; } }
  /* narrow stages: the seats give way so four 44 px turn buttons fit in the middle */
  @container stage (aspect-ratio > 1) and (width < 700px) {
    .avatar { width: 30px; height: 30px; }
    .hit { gap: 5px; padding: 4px 6px; }
    .turns label { font-size: .7rem; padding: 0 2px; line-height: 1.15; }
    .stake { font-size: var(--step--1); gap: 6px; }
    .stake input { width: 68px; }
  }
  :global(.stage[data-large]) .name, :global(.stage[data-large]) .sub { white-space: normal; overflow: visible; overflow-wrap: anywhere; }
  :global(.stage[data-large]) .turns { flex-wrap: wrap; }
  :global(.stage[data-large]) .deal { position: static; }
  @media (prefers-reduced-motion: reduce) { .react { animation: none; } }
</style>
