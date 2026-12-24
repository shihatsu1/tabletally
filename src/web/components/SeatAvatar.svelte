<script lang="ts">
  import { useFinale } from '../lib/finale.svelte';
  import { pace } from '../lib/pace';
  import PlayingCard from './PlayingCard.svelte';
  import { cardMinimum, stageBasis } from '../lib/card-layout';
  import { orientation } from '../lib/orientation.svelte';
  import type { PkView } from '../../games/poker/engine';
  import { displayName } from '../lib/format';
  import { getContext, onDestroy } from 'svelte';
  import { isPlayRunning, type PlayEnvelope, type RoomView } from '../../shared/protocol';
  import { gameUis } from '../games';
  import { fmt, formatCompact } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { callouts } from '../lib/banners.svelte';
  import { session } from '../lib/session.svelte';
  import AnimatedNumber from './AnimatedNumber.svelte';
  import VoiceClip from './VoiceClip.svelte';
  import TurnRing from './TurnRing.svelte';
  import { potContender } from '../games/tong-its/pot';

  let { room, youId, playerId, tableBadge = false, resultAmount }: { room: RoomView; youId: string | null; playerId: string; tableBadge?: boolean; resultAmount?: number } = $props();
  const finale = useFinale();
  const inSheet = getContext<{ play: PlayEnvelope } | undefined>('tt-in-sheet');
  const play = $derived(inSheet?.play ?? session.play);
  const p = $derived(room.players.find(player => player.id === playerId)!);

  const gameUi = $derived(gameUis[room.gameId]);
  const pending = $derived(new Set(play?.toAct === null ? [] : play?.pending ?? []));
  const view = $derived(play?.view ?? null);
  const leader = $derived.by(() => {
    const totals = room.players.map((p) => ({ id: p.id, v: room.totals[p.id] ?? 0 }));
    const top = Math.max(...totals.map((x) => x.v));
    const tied = totals.filter((x) => x.v === top);
    return top > 0 && tied.length === 1 ? tied[0]!.id : null;
  });

  const handWinner = $derived(!finale?.pending && play !== null && !play.unscored && !isPlayRunning(play) && room.history.at(-1)?.action !== 'undo' && room.rounds.length ? gameUi?.winnerOf(room.rounds.at(-1)!, room.setup) : null);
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
      timer = setTimeout(() => (deltas = {}), pace.delta);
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
  const counting = $derived(pending.has(p.id) && play?.turnEndsAt != null);
  const pokerView = $derived(room.gameId === 'poker' ? view as PkView | null : null);
  const pokerSeat = $derived.by(() => {
    const seat = pokerView?.seat[playerId];
    if (!seat || !finale?.pending) return seat;
    const update = finale.update;
    const before = update?.before;
    const previous = before && before.handNo === update?.after.handNo ? (before.view as PkView).seat[playerId] : undefined;
    return { ...seat, stack: previous?.stack ?? seat.stack, winner: false, handName: null };
  });
  const pokerResult = $derived(pokerView?.done ? pokerSeat : undefined);
  const resultSize = $derived(cardMinimum(orientation.height, 'result', stageBasis(orientation)));
  const kinds = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush'];
  const info = $derived.by(() => {
    if (pokerView && pokerSeat && finale?.pending) {
      const info = gameUi?.seat?.({ ...pokerView, seat: { [playerId]: pokerSeat } }, playerId, t);
      return info && finale.update?.before?.handNo !== finale.update?.after.handNo ? { ...info, text: undefined } : info ?? null;
    }
    if (finale?.pending) return null;
    return view ? gameUi?.seat?.(view, p.id, t) ?? null : null;
  });
</script>


    <div class="seat" data-animation-seat={p.id} class:pokerResult={!!pokerResult} class:poker={room.gameId === 'poker'} class:badge={tableBadge} class:turn={pending.has(p.id)} class:mine={p.id === youId} class:out={info?.out} role="group"
      aria-label={`${displayName(p.name)}${p.id === youId ? `, ${t('room.you')}` : ''}: ${fmt(total)} ${room.unit}${info?.cards !== undefined ? `, ${t('play.cardsLeft', { n: info.cards })}` : ''}${info?.text ? `, ${info.text}` : ''}${info?.tag ? `, ${info.tag}` : ''}${room.gameId === 'tong-its' && crown === p.id ? `, ${t('tong.streak', { name: displayName(p.name) })}` : ''}${pokerResult?.winner ? `, ${t('callout.winner')}${pokerResult.handName != null ? `: ${t(`pusoy.play.hand.${kinds[pokerResult.handName]}`)}` : ''}` : ''}`}>
      <span class="avatar" class:turn={pending.has(p.id)} class:counting><span class="initial" aria-hidden="true">{initials}</span><img src={`/art/avatar-${1 + room.players.findIndex(player => player.id === p.id) % 8}.webp`} alt="" width="160" height="160" loading="eager" decoding="async" onload={(e) => e.currentTarget.classList.add('loaded')} />{#if info?.dealer}<span class="dealer" title={t('poker.dealer')}>D</span>{/if}{#if pending.has(p.id)}<TurnRing label={doing} inside />{/if}</span>
      <span class="top">
        {#if crown === p.id && handWinner !== p.id}<span class="crown" role={room.gameId === 'tong-its' ? 'img' : undefined} title={room.gameId === 'tong-its' ? t('tong.streak', { name: displayName(p.name) }) : undefined} aria-label={room.gameId === 'tong-its' ? t('tong.streak', { name: displayName(p.name) }) : undefined} aria-hidden={room.gameId === 'tong-its' ? undefined : 'true'}><img src={room.gameId === 'tong-its' ? '/art/crown.webp' : '/art/trophy.webp'} alt="" aria-hidden="true" width="18" height="18" decoding="async" /></span>{/if}
        <span class="compact-initial" aria-hidden="true">{initials}</span><span class="name">{displayName(p.name)}</span>{#if p.id === youId}<i class="you">{t('room.you')}</i>{/if}{#if info?.dealer}<span class="dealer compact-dealer" title={t('poker.dealer')}>D</span>{/if}
        <span class="dot" class:on={p.connected}></span>
      </span>
      <span class="live" class:tagged={!!info?.tag} aria-hidden="true">
        {#if pokerResult?.winner || (!pokerResult && handWinner === p.id)}<span class="winner-tag"><img src="/art/crown.webp" alt="" aria-hidden="true" width="18" height="18" decoding="async" /><span class="wl">{t('callout.winner')}</span>{#if pokerResult?.handName != null}<span class="wsep"> · </span>{t(`pusoy.play.hand.${kinds[pokerResult.handName]}`)}{/if}</span>{/if}
        {#if info?.cards !== undefined && handWinner !== p.id}<span class="sub" title={t('seat.cards', { n: info.cards })}><img src="/art/cards-left.webp" alt="" aria-hidden="true" width="22" height="22" decoding="async" />{info.cards}</span>{/if}
        {#if info?.text && handWinner !== p.id}<small class="live-text" title={info.text}>{#if pokerView?.seat[playerId]?.sittingOut}{t('poker.sittingOut')}{:else if room.gameId === 'poker'}<img src="/art/chips-1.webp" alt="" aria-hidden="true" width="20" height="20" decoding="async" /><span class="chip-label">{t('poker.opt.chips')} </span>{pokerSeat?.stack}{:else}{info.text}{/if}</small>{/if}
        {#if info?.tag}<small class="state-tag" title={info.tag}>{#if room.gameId === 'poker' && pokerView?.seat[playerId]?.bet && !pokerView.seat[playerId].folded && !pokerView.seat[playerId].allIn}<img src="/art/chips-1.webp" alt="" aria-hidden="true" width="20" height="20" decoding="async" />{/if}{info.tag}</small>{/if}
      </span>
      {#if pokerResult && !pokerResult.folded && pokerResult.shown?.length}
        <span class="result-cards" data-animation-reveal={p.id} aria-label={t('poker.allHands')}>
          {#each [0, 1] as i (i)}
            {@const card = finale?.shown(playerId) === false ? null : pokerResult.shown?.[i] ?? null}
            <PlayingCard {card} flip={finale?.pending} size={resultSize} hint={!finale?.pending && card !== null && (pokerView?.best?.includes(card) ?? false)} />
          {/each}
        </span>
      {/if}
      <span class="total num" class:pos={total > 0} class:neg={total < 0} aria-hidden="true">{#if Math.abs(total) > 9999}<span class="big">{formatCompact(Math.abs(total))}</span>{:else}<AnimatedNumber value={Math.abs(total)} signed={false} />{/if}<small class="cap">{t('seat.score')}</small></span>
      {#if resultAmount !== undefined}<span class="round-amount num" class:pos={resultAmount > 0} class:neg={resultAmount < 0} aria-label={`${t('room.roundTotals')}: ${fmt(resultAmount)} ${room.unit}`}>{fmt(resultAmount)} {room.unit}</span>{/if}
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
  .avatar:has(img:global(.loaded)) .initial, .avatar.counting .initial { visibility: hidden; }
  .avatar img { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; opacity: 0; }
  .avatar img:global(.loaded) { opacity: 1; }
  .avatar.counting img { filter: brightness(.55); }
  .avatar .dealer { position: absolute; right: -4px; bottom: -4px; z-index: 3; }
  .compact-dealer { display: none !important; }
  /* whose turn it is: a bright, steady beacon around the avatar (the ring inside drains with the time) */
  .avatar.turn { border-color: #ffe08a; background: #1d6248; box-shadow: inset 0 0 8px 2px rgba(255, 224, 138, .6), 0 0 5px 2px rgba(255, 214, 100, .9); animation: beacon 1.1s ease-in-out infinite; }
  @keyframes beacon { 0%, 100% { box-shadow: inset 0 0 6px 1px rgba(255, 224, 138, .4), 0 0 3px 1px rgba(255, 214, 100, .6); } 50% { box-shadow: inset 0 0 12px 4px rgba(255, 232, 160, .9), 0 0 7px 3px rgba(255, 214, 100, 1); } }

  .seat { position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; grid-template-areas: 'avatar top total' 'avatar live total'; align-items: center; column-gap: 6px; padding: 3px 8px 3px 5px; border-radius: 10px; background: rgba(5, 30, 23, .92); border: 1px solid color-mix(in srgb, var(--brass) 40%, transparent); min-width: 0; min-height: 44px; }
  .seat.pokerResult { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'top total' 'live total' 'cards cards'; row-gap: 2px; }
  .pokerResult .avatar { display: none; }
  .result-cards { grid-area: cards; display: flex; justify-content: center; gap: 3px; padding: 3px; }
  .pokerResult .live { flex-wrap: wrap; }
  /* short stages: name, cards and score share one band so the tile is only as tall as its cards */
  @container stage (height <= 360px) {
    .seat.pokerResult { grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: 'top cards total' 'live cards total'; column-gap: 6px; }
    .pokerResult .result-cards { padding: 0; align-self: center; }
    .pokerResult .live { flex-wrap: nowrap; }
    .pokerResult .winner-tag { font-size: .62rem; line-height: 1.05; white-space: normal; }
    .pokerResult .winner-tag img { width: 14px; height: 14px; }
    .pokerResult .winner-tag .wsep { display: none; }
    .pokerResult .winner-tag:has(.wsep) .wl { display: none; } /* the crown says winner; the hand name is the news */
    .pokerResult .delta { display: none; } /* the score beside it already shows the change; the pill would cover the winner tag */
  }
  .pokerResult .winner-tag { flex: 0 1 auto; min-width: 0; max-width: 100%; white-space: normal; overflow-wrap: normal; word-break: keep-all; line-height: 1.1; }
  /* my tile shares its row with the score and cards, so "Winner · Two pair" does not fit: the crown says winner */
  .pokerResult.mine .winner-tag .wsep, .pokerResult.mine .winner-tag:has(.wsep) .wl { display: none; }
  .round-amount { display: none; }
  .seat.mine { border: 2px solid var(--brass); }
  .seat.out { border-style: solid; opacity: .88; }
  .seat.turn { box-shadow: 0 0 0 2px var(--brass-soft, var(--brass)); animation: glow 1.4s var(--ease) 3; }
  .top { grid-area: top; display: flex; align-items: center; gap: 4px; min-width: 0; align-self: end; }
  .crown { color: var(--brass-soft); display: inline-flex; }
  .compact-initial { display: none; color: var(--cream); font-weight: 800; font-size: .7rem; }
  .name { flex: 0 1 auto; min-width: 0; font-size: .7rem; font-weight: 700; letter-spacing: .005em; color: var(--cream, #f3e9d2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .you { flex: none; font-style: normal; font-size: .6875rem; line-height: 1.1; font-weight: 800; text-transform: uppercase; color: var(--felt-950); background: var(--brass-soft); border-radius: 6px; padding: 1px 4px; }
  .dealer { flex: none; width: 20px; height: 20px; background: url(/art/dealer.webp) center / contain no-repeat; color: #1d1608; font-size: .62rem; font-weight: 800; display: grid; place-items: center; }
  .dot { flex: none; margin-left: auto; width: 7px; height: 7px; border-radius: 50%; background: #777; }
  .dot.on { background: var(--mint, #6fd49a); }
  .live { grid-area: live; display: flex; align-items: center; gap: 4px; min-width: 0; align-self: start; }
  .sub, .live small { font-size: .72rem; line-height: 1.15; color: var(--cream-dim, #cfc4aa); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .sub, .live-text, .state-tag { display: inline-flex; align-items: center; gap: 2px; }
  .sub img, .live-text img, .state-tag img, .crown img, .winner-tag img { flex: none; width: 18px; height: 18px; object-fit: contain; pointer-events: none; user-select: none; }
  /* a 18px picture must not make its text line taller than the text (it would push the tile's rows down and shift baselines between tiles) */
  .sub img, .live-text img, .state-tag img { margin-block: -3px; }
  .chip-label { margin-right: .25em; }
  .state-tag { flex: none; color: var(--cream); font-weight: 700; }
  .total { grid-area: total; text-align: right; font-size: 1.05rem; line-height: 1; color: var(--cream-dim); }
  .total.pos::before, .total.neg::before { content: ""; display: inline-block; margin-right: 3px; border-inline: 4px solid transparent; vertical-align: middle; }
  .total.pos::before { border-bottom: 6px solid var(--pos); }
  .total.neg::before { border-top: 6px solid var(--neg); }
  .total .cap { display: block; margin-top: 2px; font: 500 .6875rem/1.1 var(--font-ui); color: var(--cream-dim); }
  .total.pos { color: var(--pos); }
  .total.neg { color: var(--neg); }
  /* the seat chip stays dark in light mode, so the number inside keeps the chip's own bright colours */
  .total.pos :global(.num), .total.neg :global(.num) { color: inherit; }
  /* a narrow tile (five opponents on a phone) drops the avatar circle and gives the name the whole width */
  @container (width < 160px) {
    .seat { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'top top' 'live total'; row-gap: 2px; padding: 4px 8px; }
    .avatar { display: none; }
    .compact-initial { display: inline; }
    .compact-dealer { display: grid !important; }
    .total { font-size: 1rem; }
    .total .cap { display: none; }
    .live.tagged .live-text { display: none; }
    .chip-label { display: none; }
    .seat.poker .live.tagged .live-text { display: inline-flex; }
  }
  .pokerResult .compact-dealer { display: grid !important; }
  .seat.pokerResult { grid-template-areas: 'top total' 'live total' 'cards cards'; }
  .seat.pokerResult.mine { grid-template-columns: minmax(0, 1fr) auto auto; grid-template-areas: 'top total cards' 'live total cards'; }
  .seat.mine .live.tagged .live-text { display: inline; }
  .seat.mine .live { flex-wrap: wrap; gap: 1px 4px; }
  /* a Poker tile can hold the dealer disc, the chips and the state (Fold): let them wrap onto a second line rather than cut the chips off */
  .seat.poker .live { flex-wrap: wrap; gap: 0 4px; }
  .seat.poker .live-text { flex: none; overflow: visible; text-overflow: clip; }
  .seat.mine .live-text, .seat.mine .state-tag { display: inline; overflow: visible; text-overflow: clip; white-space: normal; overflow-wrap: anywhere; }
  :global(.stage[data-large]) .seat { min-height: calc(44px * 1.5); grid-template-columns: 34px minmax(0, 1fr); grid-template-areas: 'avatar top' 'live live' 'total total'; row-gap: 4px; }
  :global(.stage[data-large]) .avatar { display: grid; }
  :global(.stage[data-large]) .compact-initial { display: none; }
  :global(.stage[data-large]) .top, :global(.stage[data-large]) .live { flex-wrap: wrap; align-self: auto; }
  :global(.stage[data-large]) .name { flex: 1 0 100%; }
  :global(.stage[data-large]) .total { text-align: left; }
  :global(.stage[data-large]) .total .cap { display: block; }
  :global(.stage[data-large]) .live.tagged .live-text { display: inline; }
  :global(.stage[data-large]) .winner-tag { flex-wrap: wrap; max-width: 100%; height: auto; white-space: normal; }
  :global(.stage[data-large]) .winner-tag .wsep { display: none; }
  /* below the seat: seats sit at the top edge of a landscape table, so anything above them is cut off */
  .delta { position: absolute; left: 50%; bottom: 2px; transform: translateX(-50%); white-space: nowrap; padding: 0 8px; border-radius: 999px; background: rgba(5, 30, 23, .92); font-weight: 800; font-size: 1rem; animation: rise var(--pace-delta) ease-out forwards; pointer-events: none; z-index: 3; }
  .pokerResult .delta:not(.ante) { position: static; grid-area: total; align-self: end; justify-self: end; transform: none; font-size: .72rem; padding: 0 5px; animation: result-rise var(--pace-delta) ease-out forwards; }
  .pokerResult:has(.delta:not(.ante)) .total { align-self: start; padding-bottom: 1.3em; }
  .pokerResult:has(.delta:not(.ante)) .total .cap { visibility: hidden; }
  @keyframes result-rise { 0% { opacity: 0; } 10%, 80% { opacity: 1; } 100% { opacity: 0; } }
  .delta.ante { color: #d8d9e2; animation-duration: var(--pace-splash); }
  .delta.pos { color: var(--pos); }
  .delta.neg { color: var(--neg); }
  .react { position: absolute; left: 50%; top: calc(100% + 4px); transform: translateX(-50%); display: grid; place-items: center; min-width: 38px; min-height: 38px; padding: 2px; border: 1px solid var(--brass-soft, #e3c77f); border-radius: 50%; background: var(--felt-800, #0b3b2e); box-shadow: 0 3px 8px #0009; font-size: 1.6rem; pointer-events: none; animation: bubble 2.4s ease-out forwards; z-index: 4; }
  .winner-tag { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 6px; background: #efd08a; color: #251b09; font-size: .6875rem; font-weight: 800; white-space: nowrap; }
  .answer-tag { position: absolute; top: 100%; left: 0; border-radius: 3px; padding: 1px 4px; background: #d8d4e9; color: #302c48; font-size: .6rem; }
  .answer-tag.challenged { background: #9f232b; color: white; }
  .react.phrase { font-size: .8rem; border-radius: 10px 10px 10px 0; width: max-content; max-width: 160px; color: #fff1cf; padding: 4px 8px; z-index: 10; }
  @keyframes glow { 0%, 100% { box-shadow: 0 0 0 2px rgba(227,199,127,.9); } 50% { box-shadow: 0 0 0 5px rgba(227,199,127,0); } }
  @keyframes rise { 0% { opacity: 0; transform: translate(-50%, 2px); } 10% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -3px); } }
  @keyframes bubble { 0% { transform: translate(-50%, -4px) scale(.5); opacity: 0; } 12% { transform: translate(-50%, 2px) scale(1.1); opacity: 1; } 80% { opacity: 1; } 100% { transform: translate(-50%, 10px); opacity: 0; } }
  @keyframes badge-rise { 0%, 100% { opacity: 0; } 10%, 80% { opacity: 1; } from { transform: translateY(2px); } to { transform: translateY(-3px); } }
  @media (prefers-reduced-motion: reduce) { .seat.turn, .avatar.turn, .delta, .react { animation: none; } }
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    /* a corner badge: avatar on the left, name, status and score beside it (about 44 px tall, so the felt keeps its height) */
    :global(.stage:not([data-large])) .seat.badge { display: grid; grid-template-columns: 42px minmax(0, 1fr); grid-template-areas: 'av top' 'av live' 'av total'; column-gap: 8px; row-gap: 0; align-items: center; padding: 0; border: 0; border-radius: 0; background: transparent; min-height: 0; text-align: left; box-shadow: none; }
    :global(.stage:not([data-large])) .badge .avatar { grid-area: av; display: grid; width: 42px; height: 42px; flex: none; }
    :global(.stage:not([data-large])) .seat.badge.turn { border-color: transparent; box-shadow: none; background: transparent; animation: none; outline: 0; }
    :global(.stage:not([data-large])) .badge .top { grid-area: top; min-width: 0; justify-content: flex-start; align-self: auto; }
    :global(.stage:not([data-large])) .badge .name { font-size: .72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
    :global(.stage:not([data-large])) .badge .dot { display: none; }
    :global(.stage:not([data-large])) .badge .compact-initial { display: none; }
    :global(.stage:not([data-large])) .badge .compact-dealer { display: none !important; }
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
    :global(.stage:not([data-large])) :global(.seated-result) .badge .delta:not(.ante) {
      left: calc(100% + 4px); bottom: 0; transform: none;
    }
    :global(.stage:not([data-large])) :global(.seated-result [data-edge='right']) .badge .delta:not(.ante) {
      left: auto; right: calc(100% + 4px);
    }
    :global(.stage:not([data-large])) :global(.seated-result) .badge.mine .delta:not(.ante) {
      left: 0; bottom: calc(100% + 7px);
    }
    :global(.stage:not([data-large])) :global(.seated-result) .badge.mine:has(.winner-tag) .delta:not(.ante) {
      bottom: calc(100% + 30px);
    }
    @media (prefers-reduced-motion: no-preference) {
      :global(.stage:not([data-large])) :global(.seated-result) .badge .delta:not(.ante) { animation-name: badge-rise; }
    }
    :global(.stage:not([data-large])) :global(.seated-result) .badge.mine .live:has(.winner-tag) { display: block; position: absolute; bottom: calc(100% + 7px); left: 0; }
    :global(.stage:not([data-large])) .badge.mine .total { justify-content: center; font-size: .7rem; }
    :global(.stage:not([data-large])) .badge.pokerResult .result-cards { display: none; }
    :global(.stage:not([data-large])) .badge.pokerResult .winner-tag .wsep,
    :global(.stage:not([data-large])) .badge.pokerResult .winner-tag:has(.wsep) .wl { display: none; }
    :global(.stage:not([data-large])) .badge.pokerResult .winner-tag { overflow-wrap: anywhere; }
    :global(.stage:not([data-large])) .badge.pokerResult.mine .live:has(.winner-tag) {
      bottom: calc(100% + 7px); width: max-content; max-width: 115px;
    }
    :global(.stage:not([data-large])) .badge .round-amount {
      display: block; grid-column: 2; font-size: .7rem; line-height: 1.15;
    }
    :global(.stage:not([data-large])) .seat.badge.mine:has(.round-amount) { grid-template-columns: minmax(0, 1fr); }
    :global(.stage:not([data-large])) .badge.mine:has(.round-amount) .top { grid-area: auto; }
    :global(.stage:not([data-large])) .badge.mine .round-amount { grid-column: 1; }
  }
</style>
