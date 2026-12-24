<script lang="ts">
  import { finale } from '../lib/finale.svelte';
  import { displayName } from '../lib/format';
  import { onDestroy, onMount } from 'svelte';
  import type { TiView } from '../../games/tong-its/engine';
  import type { PdView } from '../../games/pusoy-dos/engine';
  import type { PkView } from '../../games/poker/engine';
  import type { PsView } from '../../games/pusoy/engine';
  import { isPlayRunning } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { showResult, resetCallouts, callouts } from '../lib/banners.svelte';
  import { celebrateRound, playTurn } from '../lib/effects.svelte';
  import { t } from '../lib/i18n.svelte';
  import { leaveRoomIfCurrent, openRoom, roomGeneration, session } from '../lib/session.svelte';
  import { keepScreenAwake } from '../lib/wake-lock.svelte';
  import { setItem } from '../lib/storage';
  import PlayScreen from './PlayScreen.svelte';
  import Banners from './Banners.svelte';
  import JoinTable from './JoinTable.svelte';
  import WaitingTable from './WaitingTable.svelte';

  let { code }: { code: string } = $props();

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
  let seenConnection = 0;
  $effect(() => {
    const r = room;
    if (!r || finale.pending) return;
    const n = r.rounds.length;
    if (r.history.at(-1)?.action === 'undo') resetCallouts();
    if (seenConnection === session.connection && seenRounds !== null && n === seenRounds + 1 && r.history.at(-1)?.action === 'add') {
      const last = r.rounds[n - 1];
      const winner = last ? gameUis[r.gameId]?.winnerOf(last, r.setup) ?? null : null;
      const id = session.you?.playerId ?? '';
      const won = r.gameId === 'poker' ? (session.play?.view as PkView | undefined)?.seat[id]?.winner === true : winner === id;
      celebrateRound(won);
      const nameOf = (id: string) => displayName(r.players.find((p) => p.id === id)?.name ?? id);
      if (last) showResult({ handNo: session.play?.handNo ?? n, mine: won });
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
    seenConnection = session.connection;
  });

  $effect(() => {
    const update = finale.update;
    if (finale.phase !== 'verdict' || !update?.after.unscored) return;
    const { after, room } = update;
    const id = session.you?.playerId ?? '';
    let won = false;
    if (room.gameId === 'tong-its') won = (after.view as TiView).end?.winner === id;
    else if (room.gameId === 'pusoy-dos') won = (after.view as PdView).out[0] === id;
    else if (room.gameId === 'poker') won = (after.view as PkView).seat[id]?.winner === true;
    else if (room.gameId === 'pusoy') {
      const units = (after.view as PsView).outcome?.units ?? {};
      won = (units[id] ?? 0) > 0 && units[id] === Math.max(...Object.values(units));
    }
    celebrateRound(won);
    showResult({ handNo: after.handNo, mine: won });
  });

  const room = $derived(finale.showRoom(session.room));
  const isHost = $derived(session.you?.isHost ?? false);
  const live = $derived(session.status === 'live');
  const full = $derived(room ? room.players.length >= room.playerCount : false);
  // the felt screen lasts until the first hand is dealt; after that (even a voided one) it is the playing screen
  const playing = $derived(room !== null && full && (session.play !== null || room.history.length > 0));
  const errorText = $derived(session.error ? t(`error.${session.error.code}`) !== `error.${session.error.code}` ? t(`error.${session.error.code}`) : session.error.message || t('error.generic') : '');

  // remembered for "Back to your table" on the home page; only once this phone has a seat
  $effect(() => {
    if (room && room.code === code && session.you?.playerId) setItem('tt.lastRoom', JSON.stringify({ code, name: room.name, gameId: room.gameId }));
  });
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

</script>

<Banners />

{#if session.status === 'closed'}
  <section class="card">
    <h1>{t('room.status.closed')}</h1>
    <p>{t('room.expired')}</p>
    <a class="btn primary" href="#/">{t('room.home')}</a>
  </section>
{:else if !room && session.lobby}
  <JoinTable lobby={session.lobby} />
{:else if !room}
  <section class="card">
    <h1 class="sr-only">{t('app.name')}</h1>
    <p>{t(session.status === 'reconnecting' ? 'room.status.reconnecting' : 'room.status.connecting')}</p>
    {#if errorText}<p class="error" role="alert">{errorText}</p>{/if}
  </section>
{:else if playing}
  <PlayScreen {room} {isHost} />
{:else}
  <WaitingTable {room} {isHost} />
{/if}
