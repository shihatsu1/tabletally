<script lang="ts">
  import { displayName } from '../lib/format';
  import type { Snippet } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { voice } from '../lib/voice.svelte';
  import { send, session } from '../lib/session.svelte';
  import VoiceClip from './VoiceClip.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  /** The waiting room: who has sat down and which seats are still free. Hands are played on PlayScreen. */
  let { room, youId, center }: { room: RoomView; youId: string | null; center?: Snippet } = $props();

  const seats = $derived.by(() => {
    const ps = room.players;
    const start = Math.max(0, ps.findIndex(p => p.id === youId));
    return Array.from({ length: room.playerCount }, (_, k) => k < ps.length ? ps[(start + k) % ps.length] : undefined);
  });

  // You can rename yourself; the host can also rename computers.
  let editing = $state<string | null>(null);
  let draft = $state('');
  const canRename = (p: RoomView['players'][number]): boolean => p.id === youId || (!!session.you?.isHost && p.bot !== undefined);
  function saveRename() {
    const target = room.players.find((p) => p.id === editing);
    if (target && draft.trim() !== '') send(target.id === youId ? { t: 'rename', name: draft } : { t: 'rename', name: draft, playerId: target.id });
    editing = null;
  }
  const editingPlayer = $derived(room.players.find((p) => p.id === editing));
</script>

<section class="table-wrap" aria-label={t('room.seatsTitle')}>
  <p class="count">{t('room.seats', { n: room.players.length, total: room.playerCount })}</p>
  {#if center}{@render center()}{/if}
  <div class="seats">
    {#each seats as p, i (p?.id ?? `free-${i}`)}
      <div class="seatcell"><div class="seat" class:free={!p} class:mine={p?.id === youId}>
        {#if p}
          <span class="avatar" aria-hidden="true"><span class="initial">{p.name.slice(0, 1).toUpperCase()}</span><img src={`/art/avatar-${1 + room.players.findIndex(player => player.id === p.id) % 8}.webp`} alt="" width="160" height="160" loading="eager" decoding="async" onload={(e) => e.currentTarget.classList.add('loaded')} /></span>
          <span class="details"><span class="name">{displayName(p.name)}</span>{#if p.id === youId}<span class="tag">{t('room.you')}</span>{/if}<span class="sub">{p.bot ? t('bot.tag', { level: t(`level.${p.bot}`) }) : t(p.connected ? 'room.status.live' : 'room.offline')}</span></span>
          {#if canRename(p) || voice.latest[p.id]}<div class="seat-controls"><VoiceClip playerId={p.id} name={displayName(p.name)} />{#if canRename(p)}<button type="button" class="pen" aria-label={t('room.renameFor', { name: displayName(p.name) })} onclick={() => { editing = p.id; draft = p.name; }}><Icon name="pen" /></button>{/if}</div>{/if}
          {#each session.reactions.filter((r) => r.from === p.id) as r (r.id)}<span class="react" aria-hidden="true">{r.phrase ? t(`phrase.${r.phrase}`) : r.emoji}</span>{/each}
        {:else}<span>{t('room.freeSeat')}</span>{/if}
      </div></div>
    {/each}
  </div>
  {#if editingPlayer}<Sheet title={t('room.renameFor', { name: displayName(editingPlayer.name) })} onclose={() => (editing = null)}>
    <form onsubmit={(e) => { e.preventDefault(); saveRename(); }}><label for="rename-input">{t('room.renameFor', { name: displayName(editingPlayer.name) })}</label><div class="row"><input id="rename-input" bind:value={draft} maxlength="24" autocomplete="off" /><button type="submit" class="primary" disabled={draft.trim() === ''}>{t('room.renameSave')}</button><button type="button" class="ghost" onclick={() => (editing = null)}>{t('room.renameCancel')}</button></div></form>
  </Sheet>{/if}
</section>

<style>
  .table-wrap { min-width: 0; }
  .count { margin: 0 0 6px; font-family: var(--font-display); }
  .seats { padding: 6px; border: 4px solid var(--brass-deep); border-radius: 22px / 20px; box-shadow: inset 0 0 0 2px var(--brass), 0 4px 0 var(--felt-950); background: radial-gradient(ellipse at 50% 25%, var(--felt-600), var(--felt-800)); display: grid; grid-template-columns: repeat(auto-fit, minmax(112px, 1fr)); gap: 4px; }
  .seatcell { min-width: 0; container-type: inline-size; }
  .seatcell > .seat { height: 100%; box-sizing: border-box; }
  .seat { position: relative; min-width: 0; min-height: 44px; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; align-items: center; gap: 5px; padding: 2px 4px; border: 1px solid var(--brass); border-radius: 10px; background: #051e17; color: var(--cream); }
  .seat.mine { border-width: 2px; }
  .seat.free { border-style: dashed; display: flex; justify-content: center; }
  .avatar { flex: none; width: 34px; height: 34px; display: grid; place-items: center; border: 2px solid var(--brass); border-radius: 50%; background: var(--felt-700); font-family: var(--font-display); font-weight: 800; }
  .avatar { position: relative; }
  .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; visibility: hidden; }
  .avatar img:global(.loaded) { visibility: visible; }
  .avatar:has(img:global(.loaded)) .initial { visibility: hidden; }
  .details { min-width: 0; flex: 1; }
  .name, .sub { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .75rem; }
  .name { font-weight: 700; }
  .sub { color: var(--cream); font-size: .6875rem; }
  .tag { display: inline-block; background: var(--brass-soft); color: var(--felt-950); font-size: .6875rem; font-weight: 800; border-radius: 4px; padding: 0 3px; }
  .pen { flex: none; width: 44px; height: 44px; padding: 0; display: grid; place-items: center; background: transparent; }
  .seat-controls { display: inline-flex; align-items: center; }
  /* a narrow tile (a table of three or more beside the options on a phone) drops the avatar circle, as the opponent tiles do, so the edit button never covers the name */
  @container (width < 150px) {
    .seat:not(.free) { grid-template-columns: minmax(0, 1fr) auto; }
    .seat:not(.free) .avatar { display: none; }
    /* name and YOU side by side, status under them: two lines keep the tile at its 44 px height */
    .seat:not(.free) .name { display: inline-block; vertical-align: middle; max-width: calc(100% - 40px); }
    .seat:not(.free) .tag { vertical-align: middle; margin-left: 2px; }
  }
  .seat :global(.clip) { position: static; }
  .react { position: absolute; left: 50%; top: 50%; z-index: 4; pointer-events: none; font-size: 1rem; animation: bubble 2.4s ease-out forwards; }
  @keyframes bubble { 0% { opacity: 0; transform: translate(-50%, 0); } 12%, 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -20px); } }
  @media (prefers-reduced-motion: reduce) { .react { animation: none; } }
</style>
