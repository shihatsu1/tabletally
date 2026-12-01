<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { fmt } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { callouts } from '../lib/banners.svelte';
  import { session } from '../lib/session.svelte';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import VoiceClip from './VoiceClip.svelte';
  import Icon from './Icon.svelte';
  import TurnRing from './TurnRing.svelte';
  import { potContender } from '../games/tong-its/pot';

  let { room, youId, playerId }: { room: RoomView; youId: string | null; playerId: string } = $props();
  const p = $derived(room.players.find(player => player.id === playerId)!);

  const gameUi = $derived(gameUis[room.gameId]);
  const pending = $derived(new Set(session.play?.toAct === null ? [] : session.play?.pending ?? []));
  const view = $derived(session.play?.view ?? null);
  const leader = $derived.by(() => {
    const totals = room.players.map((p) => ({ id: p.id, v: room.totals[p.id] ?? 0 }));
    const top = Math.max(...totals.map((x) => x.v));
    const tied = totals.filter((x) => x.v === top);
    return top > 0 && tied.length === 1 ? tied[0]!.id : null;
  });

  const handWinner = $derived(session.play?.toAct === null && room.rounds.length ? gameUi?.winnerOf(room.rounds.at(-1)!, room.setup) : null);
  const crown = $derived(room.gameId === 'tong-its' ? potContender(room.rounds) : leader);

  // After a hand is recorded, show each seat's gain or loss for a moment.
  let deltas = $state<Record<string, number>>({});
  let seen: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const n = room.rounds.length;
    if (seen !== null && n === seen + 1 && room.history.at(-1)?.action === 'add') {
      deltas = { ...room.rounds[n - 1]!.delta };
      clearTimeout(timer);
      timer = setTimeout(() => (deltas = {}), 3500);
    }
    seen = n;
  });
  onDestroy(() => clearTimeout(timer));

  const initials = $derived(p.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? '').join(''));
  const doing = $derived.by(() => {
    if (room.gameId === 'tong-its') {
      const phase = (view as { phase?: string } | null)?.phase;
      return t(phase === 'draw' ? 'turn.drawing' : phase === 'fight' ? 'turn.deciding' : 'turn.discarding');
    }
    return t(room.gameId === 'pusoy-dos' ? 'turn.playing' : room.gameId === 'poker' ? 'turn.thinking' : 'turn.arranging');
  });
  const total = $derived(room.totals[p.id] ?? 0);
  const info = $derived(view ? gameUi?.seat?.(view, p.id, t) ?? null : null);
</script>


    <div class="seat" data-animation-seat={p.id} class:turn={pending.has(p.id)} class:mine={p.id === youId} class:out={info?.out} role="group"
      aria-label={`${p.name}${p.id === youId ? `, ${t('room.you')}` : ''}: ${fmt(total)} ${room.unit}${info?.cards !== undefined ? `, ${t('play.cardsLeft', { n: info.cards })}` : ''}${info?.text ? `, ${info.text}` : ''}${room.gameId === 'tong-its' && crown === p.id ? `, ${t('tong.streak', { name: p.name })}` : ''}`}>
      <span class="avatar" class:dimmed={pending.has(p.id)} ><span aria-hidden="true">{initials}</span>{#if pending.has(p.id)}<TurnRing label={doing} />{/if}</span>
      <span class="top">
        {#if crown === p.id}<span class="crown" title={room.gameId === 'tong-its' ? t('tong.streak', { name: p.name }) : undefined} aria-label={room.gameId === 'tong-its' ? t('tong.streak', { name: p.name }) : undefined}><Icon name="crown" size={12} /></span>{/if}
        <span class="name">{p.name}</span>
        {#if info?.dealer}<span class="dealer" title={t('poker.dealer')}>D</span>{/if}
        <span class="dot" class:on={p.connected}></span>
      </span>
      <span class="live" aria-hidden="true">
        {#if info?.cards !== undefined}
          <b class="cnt">{info.cards}</b>
        {/if}
        {#if info?.text}<small>{info.text}</small>{/if}
      </span>
      <span class="total num" class:pos={total > 0} class:neg={total < 0} aria-hidden="true"><AnimatedNumber value={total} /></span>
      {#if deltas[p.id]}<span class="delta num" class:pos={deltas[p.id]! > 0} class:neg={deltas[p.id]! < 0} aria-hidden="true">{fmt(deltas[p.id]!)} {room.unit}</span>{/if}
      {#if callouts.ante > 0}<span class="delta ante num">{t('callout.ante', { n: callouts.ante, unit: room.unit })}</span>{/if}
      {#if handWinner === p.id}<span class="winner-badge"><Icon name="crown" size={12} />{t('callout.winner')}</span>{/if}
      {#if callouts.tags[p.id]}<span class="answer-tag" class:challenged={callouts.tags[p.id] === 'challenge'}>{t(`callout.${callouts.tags[p.id]}`)}</span>{/if}
      <VoiceClip playerId={p.id} name={p.name} small />
      {#each session.reactions.filter((r) => r.from === p.id) as r (r.id)}<span class="react" class:phrase={!!r.phrase} role="status">{r.phrase ? t(`phrase.${r.phrase}`) : r.emoji}</span>{/each}
    </div>


<style>
  .avatar { grid-area: avatar; position: relative; width: 40px; height: 40px; display: grid; place-items: center; border: 1px solid var(--brass); border-radius: 50%; background: var(--felt-700); font-family: var(--font-display); font-weight: 800; }
  .avatar.dimmed > span { opacity: .3; }

  .seat { position: relative; display: grid; grid-template-columns: 44px minmax(0, 1fr) auto; grid-template-areas: 'avatar top top' 'avatar live total'; align-items: center; column-gap: 4px; padding: 4px 6px; border-radius: 10px; background: rgba(5, 30, 23, .9); border: 1px solid color-mix(in srgb, var(--brass) 40%, transparent); min-width: 0; min-height: 54px; width: 100%; color: var(--cream); }
  .seat.mine { border-color: var(--brass); }
  .seat.out { border-style: dashed; }
  .seat.turn { box-shadow: 0 0 0 2px var(--brass-soft, var(--brass)); animation: glow 1.4s var(--ease) 3; }
  .top { grid-area: top; display: flex; align-items: center; gap: 3px; min-width: 0; }
  .crown { color: var(--brass-soft); display: inline-flex; }
  .name { flex: 1; min-width: 0; font-size: .78rem; font-weight: 650; letter-spacing: .005em; color: var(--cream, #f3e9d2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dealer { flex: none; width: 15px; height: 15px; border-radius: 50%; background: var(--cream); color: #1d1608; font-size: .62rem; font-weight: 800; display: grid; place-items: center; }
  .dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: #777; }
  .dot.on { background: var(--mint, #6fd49a); }
  .live { grid-area: live; display: flex; align-items: center; gap: 4px; min-width: 0; height: 20px; }
  .cnt { font-family: var(--font-display); font-weight: 800; font-size: .75rem; color: var(--cream); padding: 0 3px; border: 1px solid var(--brass); border-radius: 3px; background: repeating-linear-gradient(45deg, #d4a54822 0 1px, transparent 1px 4px), var(--felt-800); min-width: 17px; min-height: 22px; text-align: center; font-variant-numeric: lining-nums tabular-nums; }
  .live small { font-size: .66rem; color: var(--cream-dim, #cfc4aa); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .total { grid-area: total; font-size: .9rem; color: var(--cream-dim); }
  .total.pos { color: #7fe0a8; }
  .total.neg { color: #ff9a78; }
  /* the seat chip stays dark in light mode, so the number inside keeps the chip's own bright colours */
  .total.pos :global(.num), .total.neg :global(.num) { color: inherit; }
  /* below the seat: seats sit at the top edge of a landscape table, so anything above them is cut off */
  .delta { position: absolute; left: 50%; top: calc(100% + 2px); transform: translateX(-50%); white-space: nowrap; padding: 0 8px; border-radius: 999px; background: rgba(5, 30, 23, .92); font-weight: 800; font-size: 1rem; animation: rise 3.5s ease-out forwards; pointer-events: none; z-index: 3; }
  .delta.ante { color: #d8d9e2; animation-duration: .75s; }
  .delta.pos { color: #ffe0a2; }
  .delta.neg { color: #d8d9e2; }
  .react { position: absolute; left: 50%; top: calc(100% + 4px); transform: translateX(-50%); display: grid; place-items: center; min-width: 38px; min-height: 38px; padding: 2px; border: 1px solid var(--brass-soft, #e3c77f); border-radius: 50%; background: var(--felt-800, #0b3b2e); box-shadow: 0 3px 8px #0009; font-size: 1.6rem; pointer-events: none; animation: bubble 2.4s ease-out forwards; z-index: 4; }
  .winner-badge { position: absolute; top: -16px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 3px; white-space: nowrap; padding: 1px 5px; border-radius: 6px; background: #efd08a; color: #251b09; font-size: .6rem; font-weight: 900; }
  .answer-tag { position: absolute; top: 100%; left: 0; border-radius: 3px; padding: 1px 4px; background: #d8d4e9; color: #302c48; font-size: .6rem; }
  .answer-tag.challenged { background: #9f232b; color: white; }
  .react.phrase { font-size: .8rem; border-radius: 10px 10px 10px 0; width: max-content; max-width: 160px; color: #fff1cf; padding: 4px 8px; z-index: 10; }
  @keyframes glow { 0%, 100% { box-shadow: 0 0 0 2px rgba(227,199,127,.9); } 50% { box-shadow: 0 0 0 5px rgba(227,199,127,0); } }
  @keyframes rise { 0% { opacity: 0; transform: translate(-50%, 8px); } 10% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -10px); } }
  @keyframes bubble { 0% { transform: translate(-50%, -4px) scale(.5); opacity: 0; } 12% { transform: translate(-50%, 2px) scale(1.1); opacity: 1; } 80% { opacity: 1; } 100% { transform: translate(-50%, 10px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .seat.turn, .delta, .react { animation: none; } }
</style>
