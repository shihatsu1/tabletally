<script lang="ts">
  import { displayName } from '../lib/format';
  import { onDestroy } from 'svelte';
  import type { RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { fmt, formatCompact } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { callouts } from '../lib/banners.svelte';
  import { session } from '../lib/session.svelte';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import VoiceClip from './VoiceClip.svelte';
  import Icon from './Icon.svelte';
  import TurnRing from './TurnRing.svelte';
  import { potContender } from '../games/tong-its/pot';

  let { room, youId, playerId, tableBadge = false }: { room: RoomView; youId: string | null; playerId: string; tableBadge?: boolean } = $props();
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

  const initials = $derived(displayName(p.name).trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? '').join(''));
  const doing = $derived.by(() => {
    if (room.gameId === 'tong-its') {
      const phase = (view as { phase?: string } | null)?.phase;
      return t(phase === 'draw' ? 'turn.drawing' : phase === 'fight' ? 'turn.deciding' : 'turn.discarding');
    }
    return t(room.gameId === 'pusoy-dos' ? 'turn.playing' : room.gameId === 'poker' ? 'turn.thinking' : 'turn.arranging');
  });
  const total = $derived(room.totals[p.id] ?? 0);
  /** The turn timer lives inside the avatar circle (no limit: just the bright ring and the initial). */
  const counting = $derived(pending.has(p.id) && session.play?.turnEndsAt != null);
  const info = $derived(view ? gameUi?.seat?.(view, p.id, t) ?? null : null);
</script>


    <div class="seat" data-animation-seat={p.id} class:poker={room.gameId === 'poker'} class:badge={tableBadge} class:turn={pending.has(p.id)} class:mine={p.id === youId} class:out={info?.out} role="group"
      aria-label={`${displayName(p.name)}${p.id === youId ? `, ${t('room.you')}` : ''}: ${fmt(total)} ${room.unit}${info?.cards !== undefined ? `, ${t('play.cardsLeft', { n: info.cards })}` : ''}${info?.text ? `, ${info.text}` : ''}${room.gameId === 'tong-its' && crown === p.id ? `, ${t('tong.streak', { name: displayName(p.name) })}` : ''}`}>
      <span class="avatar" class:turn={pending.has(p.id)} class:counting><span class="initial" aria-hidden="true">{initials}</span>{#if pending.has(p.id)}<TurnRing label={doing} inside />{/if}</span>
      <span class="top">
        {#if crown === p.id && handWinner !== p.id}<span class="crown" role={room.gameId === 'tong-its' ? 'img' : undefined} title={room.gameId === 'tong-its' ? t('tong.streak', { name: displayName(p.name) }) : undefined} aria-label={room.gameId === 'tong-its' ? t('tong.streak', { name: displayName(p.name) }) : undefined} aria-hidden={room.gameId === 'tong-its' ? undefined : 'true'}><Icon name="crown" size={12} /></span>{/if}
        <span class="name">{displayName(p.name)}</span>{#if p.id === youId}<i class="you">{t('room.you')}</i>{/if}
        <span class="dot" class:on={p.connected}></span>
      </span>
      <span class="live" class:tagged={!!info?.tag} aria-hidden="true">
        {#if info?.dealer}<span class="dealer" title={t('poker.dealer')}>D</span>{/if}
        {#if handWinner === p.id}<span class="winner-tag"><Icon name="crown" size={12} />{t('callout.winner')}</span>{/if}
        {#if info?.cards !== undefined && handWinner !== p.id}<span class="sub">{t('seat.cards', { n: info.cards })}</span>{/if}
        {#if info?.text && handWinner !== p.id}<small class="live-text">{info.text}</small>{/if}
        {#if info?.tag}<small class="state-tag">{info.tag}</small>{/if}
      </span>
      <span class="total num" class:pos={total > 0} class:neg={total < 0} aria-hidden="true">{#if Math.abs(total) > 9999}<span class="big">{formatCompact(Math.abs(total))}</span>{:else}<AnimatedNumber value={Math.abs(total)} signed={false} />{/if}<small class="cap">{t('seat.score')}</small></span>
      {#if deltas[p.id]}<span class="delta num" class:pos={deltas[p.id]! > 0} class:neg={deltas[p.id]! < 0} aria-hidden="true">{fmt(deltas[p.id]!)} {room.unit}</span>{/if}
      {#if callouts.ante > 0}<span class="delta ante num">{t('callout.ante', { n: callouts.ante, unit: room.unit })}</span>{/if}
      {#if callouts.tags[p.id]}<span class="answer-tag" class:challenged={callouts.tags[p.id] === 'challenge'}>{t(`callout.${callouts.tags[p.id]}`)}</span>{/if}
      <VoiceClip playerId={p.id} name={displayName(p.name)} small />
      {#each session.reactions.filter((r) => r.from === p.id) as r (r.id)}<span class="react" class:phrase={!!r.phrase} role="status">{r.phrase ? t(`phrase.${r.phrase}`) : r.emoji}</span>{/each}
    </div>


<style>
  /* one tile for every player: [avatar] name / sub-line  |  score. Same component for opponents and for me. */
  .avatar { grid-area: avatar; position: relative; width: 34px; height: 34px; display: grid; place-items: center; border: 2px solid var(--brass); border-radius: 50%; background: var(--felt-700); font-family: var(--font-display); font-weight: 800; font-size: .8rem; }
  .avatar .initial { position: relative; z-index: 1; color: var(--cream, #f3e9d2); }
  .avatar.counting .initial { visibility: hidden; }
  /* whose turn it is: a bright, steady beacon around the avatar (the ring inside drains with the time) */
  .avatar.turn { border-color: #ffe08a; background: #1d6248; box-shadow: inset 0 0 8px 2px rgba(255, 224, 138, .6), 0 0 5px 2px rgba(255, 214, 100, .9); animation: beacon 1.1s ease-in-out infinite; }
  @keyframes beacon { 0%, 100% { box-shadow: inset 0 0 6px 1px rgba(255, 224, 138, .4), 0 0 3px 1px rgba(255, 214, 100, .6); } 50% { box-shadow: inset 0 0 12px 4px rgba(255, 232, 160, .9), 0 0 7px 3px rgba(255, 214, 100, 1); } }

  .seat { position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; grid-template-areas: 'avatar top total' 'avatar live total'; align-items: center; column-gap: 6px; padding: 3px 8px 3px 5px; border-radius: 10px; background: rgba(5, 30, 23, .92); border: 1px solid color-mix(in srgb, var(--brass) 40%, transparent); min-width: 0; min-height: 44px; }
  .seat.mine { border: 2px solid var(--brass); }
  .seat.out { border-style: dashed; opacity: .88; }
  .seat.turn { box-shadow: 0 0 0 2px var(--brass-soft, var(--brass)); animation: glow 1.4s var(--ease) 3; }
  .top { grid-area: top; display: flex; align-items: center; gap: 4px; min-width: 0; align-self: end; }
  .crown { color: var(--brass-soft); display: inline-flex; }
  .name { flex: 0 1 auto; min-width: 0; font-size: .7rem; font-weight: 700; letter-spacing: .005em; color: var(--cream, #f3e9d2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .you { flex: none; font-style: normal; font-size: .6875rem; line-height: 1.1; font-weight: 800; text-transform: uppercase; color: var(--felt-950); background: var(--brass-soft); border-radius: 6px; padding: 1px 4px; }
  .dealer { flex: none; width: 15px; height: 15px; border-radius: 50%; background: var(--cream); color: #1d1608; font-size: .62rem; font-weight: 800; display: grid; place-items: center; }
  .dot { flex: none; margin-left: auto; width: 7px; height: 7px; border-radius: 50%; background: #777; }
  .dot.on { background: var(--mint, #6fd49a); }
  .live { grid-area: live; display: flex; align-items: center; gap: 4px; min-width: 0; align-self: start; }
  .sub, .live small { font-size: .72rem; line-height: 1.15; color: var(--cream-dim, #cfc4aa); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .state-tag { flex: none; color: var(--cream); font-weight: 700; }
  .total { grid-area: total; text-align: right; font-size: 1.05rem; line-height: 1; color: var(--cream-dim); }
  .total .cap { display: block; margin-top: 2px; font: 500 .6875rem/1.1 var(--font-ui); color: var(--cream-dim); }
  .total.pos { color: #7fe0a8; }
  .total.neg { color: #ff9a78; }
  /* the seat chip stays dark in light mode, so the number inside keeps the chip's own bright colours */
  .total.pos :global(.num), .total.neg :global(.num) { color: inherit; }
  /* a narrow tile (five opponents on a phone) drops the avatar circle and gives the name the whole width */
  @container (width < 160px) {
    .seat { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'top top' 'live total'; row-gap: 2px; padding: 4px 8px; }
    .avatar { display: none; }
    .total { font-size: 1rem; }
    .total .cap { display: none; }
    .live.tagged .live-text { display: none; }
  }
  .seat.mine .live.tagged .live-text { display: inline; }
  .seat.mine .live { flex-wrap: wrap; gap: 1px 4px; }
  /* a Poker tile can hold the dealer disc, the chips and the state (Fold): let them wrap onto a second line rather than cut the chips off */
  .seat.poker .live { flex-wrap: wrap; gap: 0 4px; }
  .seat.poker .live-text { flex: none; overflow: visible; text-overflow: clip; }
  .seat.mine .live-text, .seat.mine .state-tag { display: inline; overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }
  :global(.stage[data-large]) .seat { min-height: calc(44px * 1.5); grid-template-columns: 34px minmax(0, 1fr); grid-template-areas: 'avatar top' 'live live' 'total total'; row-gap: 4px; }
  :global(.stage[data-large]) .avatar { display: grid; }
  :global(.stage[data-large]) .top, :global(.stage[data-large]) .live { flex-wrap: wrap; align-self: auto; }
  :global(.stage[data-large]) .name { flex: 1 0 100%; }
  :global(.stage[data-large]) .total { text-align: left; }
  :global(.stage[data-large]) .total .cap { display: block; }
  :global(.stage[data-large]) .live.tagged .live-text { display: inline; }
  /* below the seat: seats sit at the top edge of a landscape table, so anything above them is cut off */
  .delta { position: absolute; left: 50%; top: calc(100% + 2px); transform: translateX(-50%); white-space: nowrap; padding: 0 8px; border-radius: 999px; background: rgba(5, 30, 23, .92); font-weight: 800; font-size: 1rem; animation: rise 3.5s ease-out forwards; pointer-events: none; z-index: 3; }
  .delta.ante { color: #d8d9e2; animation-duration: .75s; }
  .delta.pos { color: #ffe0a2; }
  .delta.neg { color: #d8d9e2; }
  .react { position: absolute; left: 50%; top: calc(100% + 4px); transform: translateX(-50%); display: grid; place-items: center; min-width: 38px; min-height: 38px; padding: 2px; border: 1px solid var(--brass-soft, #e3c77f); border-radius: 50%; background: var(--felt-800, #0b3b2e); box-shadow: 0 3px 8px #0009; font-size: 1.6rem; pointer-events: none; animation: bubble 2.4s ease-out forwards; z-index: 4; }
  .winner-tag { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 6px; background: #efd08a; color: #251b09; font-size: .6875rem; font-weight: 800; white-space: nowrap; }
  .answer-tag { position: absolute; top: 100%; left: 0; border-radius: 3px; padding: 1px 4px; background: #d8d4e9; color: #302c48; font-size: .6rem; }
  .answer-tag.challenged { background: #9f232b; color: white; }
  .react.phrase { font-size: .8rem; border-radius: 10px 10px 10px 0; width: max-content; max-width: 160px; color: #fff1cf; padding: 4px 8px; z-index: 10; }
  @keyframes glow { 0%, 100% { box-shadow: 0 0 0 2px rgba(227,199,127,.9); } 50% { box-shadow: 0 0 0 5px rgba(227,199,127,0); } }
  @keyframes rise { 0% { opacity: 0; transform: translate(-50%, 8px); } 10% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -10px); } }
  @keyframes bubble { 0% { transform: translate(-50%, -4px) scale(.5); opacity: 0; } 12% { transform: translate(-50%, 2px) scale(1.1); opacity: 1; } 80% { opacity: 1; } 100% { transform: translate(-50%, 10px); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .seat.turn, .avatar.turn, .delta, .react { animation: none; } }
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    /* a corner badge: avatar on the left, name, status and score beside it (about 44 px tall, so the felt keeps its height) */
    :global(.stage:not([data-large])) .seat.badge { display: grid; grid-template-columns: 42px minmax(0, 1fr); grid-template-areas: 'av top' 'av live' 'av total'; column-gap: 8px; row-gap: 0; align-items: center; padding: 0; border: 0; border-radius: 0; background: transparent; min-height: 0; text-align: left; box-shadow: none; }
    :global(.stage:not([data-large])) .badge .avatar { grid-area: av; display: grid; width: 42px; height: 42px; flex: none; }
    :global(.stage:not([data-large])) .seat.badge.turn { border-color: transparent; box-shadow: none; background: transparent; animation: none; outline: 0; }
    :global(.stage:not([data-large])) .badge .top { grid-area: top; min-width: 0; justify-content: flex-start; align-self: auto; }
    :global(.stage:not([data-large])) .badge .name { font-size: .72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
    :global(.stage:not([data-large])) .badge .dot { display: none; }
    :global(.stage:not([data-large])) .badge .live { grid-area: live; align-self: center; justify-content: flex-start; max-width: 100%; min-height: 0; }
    :global(.stage:not([data-large])) .badge .live:not(.tagged) .live-text { display: none; }
    :global(.stage:not([data-large])) .badge .sub { position: static; background: none; border: 0; padding: 0; font-size: .68rem; color: var(--cream-dim); }
    :global(.stage:not([data-large])) .badge .total { grid-area: total; display: flex; gap: 3px; font-size: .75rem; justify-content: flex-start; }
    :global(.stage:not([data-large])) .badge .total .cap { display: inline; margin: 0; }
    :global(.stage:not([data-large])) .seat.badge.poker:not(.mine) { grid-template-areas: 'av top' 'live live' 'total total'; }
    :global(.stage:not([data-large])) .badge.poker:not(.mine) .live-text { display: inline; flex: none; overflow: visible; text-overflow: clip; }
    :global(.stage:not([data-large])) .badge.poker:not(.mine) .total { white-space: nowrap; }
    :global(.stage:not([data-large])) .badge.poker:not(.mine) .state-tag { display: none; }
    /* my own badge is only the avatar, a YOU tag and my score: the hand sits right beside it */
    :global(.stage:not([data-large])) .seat.badge.mine { grid-template-columns: 42px; grid-template-areas: 'av' 'total'; text-align: center; position: relative; }
    :global(.stage:not([data-large])) .badge.mine .top { position: absolute; top: -6px; left: 24px; width: auto; }
    :global(.stage:not([data-large])) .badge.mine .name, :global(.stage:not([data-large])) .badge.mine .live { display: none; }
    :global(.stage:not([data-large])) .badge.mine .total { justify-content: center; font-size: .7rem; }
  }
</style>
