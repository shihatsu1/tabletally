<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { PlayEnvelope, RoomView } from '../../shared/protocol';
  import { fightReplies } from '../lib/action-animations';
  import { callouts, pushBanners, resetCallouts } from '../lib/banners.svelte';
  import { session, send } from '../lib/session.svelte';
  import { t } from '../lib/i18n.svelte';
  import { cardMinimum, stageBasis } from '../lib/card-layout';
  import { orientation } from '../lib/orientation.svelte';
  import PlayingCard from './PlayingCard.svelte';

  let { room }: { room: RoomView } = $props();
  const view = $derived(session.play?.view as Record<string, any> | null);
  const fight = $derived(room.gameId === 'tong-its' && view?.phase === 'fight' ? view.fight : null);
  const answering = $derived(fight && session.play?.toAct === session.you?.playerId);
  const nameOf = (id: string) => room.players.find(p => p.id === id)?.name ?? id;
  const initials = (id: string) => nameOf(id).split(/\s+/).slice(0, 2).map(w => Array.from(w)[0]).join('');
  let challenge: HTMLButtonElement | undefined = $state();
  let lastCard = $state<number | null>(null);
  let medal = $state<string | null>(null);
  let medalCards = $state<number[]>([]);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms);
    timers.add(timer);
  }
  $effect(() => {
    if (answering) void tick().then(() => challenge?.focus());
  });
  function reset() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    lastCard = null; medal = null; medalCards = [];
    resetCallouts();
  }
  function respond(challenge: boolean) {
    const id = session.you?.playerId;
    if (id) {
      const answer = challenge ? 'challenge' : 'fold';
      callouts.tags = { ...callouts.tags, [id]: answer };
      pushBanners([{ text: `${t(`callout.${answer}`)} / ${nameOf(id)}`, tone: challenge ? 'bad' : 'info', reply: answer }]);
    }
    send({ t: 'move', move: { t: 'respond', challenge } });
  }
  function transition(before: Record<string, any>, after: Record<string, any>) {
    if (room.gameId === 'tong-its') {
      for (const [id, answer] of Object.entries(fightReplies(before, after))) {
        if (before.fight?.replies?.[id] === answer || callouts.tags[id] === answer) continue;
        callouts.tags = { ...callouts.tags, [id]: answer };
        pushBanners([{ text: `${t(`callout.${answer}`)} / ${nameOf(id)}`, tone: answer === 'challenge' ? 'bad' : 'info', reply: answer }]);
      }
      if (!before.done && after.done && after.end?.ending === 'tongits') {
        medal = after.end.winner;
        lastCard = before.turn === before.you ? before.hand?.find((c: number) => !after.hand.includes(c)) ?? before.hand?.at(-1) ?? null : after.discards?.length > before.discards?.length ? after.discards.at(-1) : null;
        lastCard ??= after.hands?.[medal!]?.at(-1) ?? null;
        medalCards = after.melds.filter((m: Record<string, any>) => m.owner === medal).flatMap((m: Record<string, any>) => m.cards);
        later(() => { medal = null; lastCard = null; medalCards = []; }, 2600);
      }
    } else if (room.gameId === 'poker') {
      if (!before.done && after.done && after.reveal?.some((r: Record<string, any>) => r.cat !== null)) pushBanners([{ text: t('callout.showdown'), tone: 'info' }]);
      else if (after.players.some((id: string) => !before.seat[id]?.allIn && after.seat[id]?.allIn)) pushBanners([{ text: t('callout.allin'), tone: 'bad' }]);
    } else if (room.gameId === 'pusoy-dos') {
      for (const id of after.players) if (before.counts[id] !== 1 && after.counts[id] === 1) pushBanners([{ text: `${nameOf(id)} / ${t('callout.lastCard')}`, tone: 'info' }]);
    }
  }
  onMount(() => {
    const update = (event: Event) => {
      const { before, after } = (event as CustomEvent<{ before: PlayEnvelope | null; after: PlayEnvelope }>).detail;
      if (!before || before.handNo !== after.handNo) {
        reset();
        callouts.splash = true;
        callouts.ante = room.gameId === 'tong-its' ? ((room.setup as { potAnte?: number }).potAnte ?? 0) * after.stake : 0;
        later(() => { callouts.splash = false; callouts.ante = 0; }, 750);
        return;
      }
      if (document.querySelector('.lastview')) return;
      const transitions = (after.transitions ?? []).filter(entry => entry.revision > (before.revision ?? 0));
      if (transitions.length) for (const entry of transitions) transition(entry.before as Record<string, any>, entry.after as Record<string, any>);
      else if (before.revision !== after.revision || before.revision === undefined) transition(before.view as Record<string, any>, after.view as Record<string, any>);
    };
    window.addEventListener('tt:play-update', update);
    window.addEventListener('tt:animation-reset', reset);
    return () => { window.removeEventListener('tt:play-update', update); window.removeEventListener('tt:animation-reset', reset); reset(); };
  });
</script>

<div class="callout-layer">
  {#if callouts.splash}<div class="start" role="status">{t('callout.start')}</div>{/if}
  {#if fight}
    <section class="fight" aria-label={t('callout.fight')} aria-live="polite">
      <span class="disc" aria-hidden="true">{initials(fight.caller)}</span>
      <strong class="fight-title">{t('callout.fight')}</strong>
      <span>{nameOf(fight.caller)}</span>
      {#if session.play?.turnEndsAt}
        {#key session.play.turnEndsAt}<span class="drain" style="--drain-ms: {Math.max(0, session.play.turnEndsAt - Date.now() - session.clockOffset)}ms" aria-hidden="true"></span>{/key}
      {/if}
      {#if answering}
        <div class="answers">
          <button type="button" class="challenge" aria-label={t('tong.play.challenge')} bind:this={challenge} onclick={() => respond(true)}>{t('tong.play.challenge')}</button>
          <button type="button" class="fold" aria-label={t('tong.play.fold')} onclick={() => respond(false)}>{t('tong.play.fold')}</button>
        </div>
      {/if}
    </section>
  {/if}
  {#if medal}
    <section class="medal" aria-label={t('banner.tongits')}>
      {#if lastCard !== null}<div class="last-card"><PlayingCard card={lastCard} size={cardMinimum(orientation.height, 'hand', stageBasis(orientation)) * 1.5} /></div>{/if}
      <span class="sunburst">★ {initials(medal)} ★</span>
      <strong>{t('banner.tongits')}</strong><span class="name-ribbon">{nameOf(medal)}</span>
      <div class="winner-melds">{#each medalCards as card (card)}<PlayingCard {card} size={cardMinimum(orientation.height, 'result', stageBasis(orientation))} />{/each}</div>
    </section>
  {:else if callouts.result && !callouts.result.details}
    <section class="result" role="status">
      <strong class="ribbon" class:loss={!callouts.result.mine}>
        {#if !callouts.result.mine}<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><path d="M9 23a7 7 0 0 1-1-14 10 10 0 0 1 19-1 8 8 0 0 1 2 15z" fill="#c2bed8" /><path d="m10 27-2 5m12-5-2 5m12-5-2 5" stroke="#c2bed8" stroke-width="2" /></svg>{/if}
        {t(callouts.result.mine ? 'callout.winner' : 'callout.lose')}
      </strong>
      {#if callouts.special}<span class="special">{callouts.special}</span>{/if}

      <button type="button" onclick={() => { if (callouts.result) callouts.result.details = true; }}>{t('callout.details')}</button>
    </section>
  {/if}
</div>

<style>
  .callout-layer { position: absolute; inset: 0 0 74px; pointer-events: none; z-index: 20; display: grid; place-items: center; color: #fff1cf; }
  @container stage (height <= 460px) { .callout-layer { inset: 0 0 104px; } }
  .fight, .medal, .result { display: flex; flex-direction: column; align-items: center; gap: 3px; max-width: 90%; text-align: center; }
  .fight { background: #092e25f5; border: 2px solid #e3c77f; border-radius: 20px; padding: 8px 24px; box-shadow: 0 0 24px #e3c77f66; }
  .fight-title { font-family: var(--font-display); font-size: clamp(24px, 6cqh, 48px); font-style: italic; transform: skew(-8deg); animation: zoom .4s ease-out both; color: #ffdc83; }
  .disc { width: 44px; height: 44px; border-radius: 50%; border: 2px solid #ffe5a0; background: #73521c; box-shadow: 0 0 18px #e3c77f; display: grid; place-items: center; font-weight: 800; }
  .answers { display: flex; gap: 8px; pointer-events: auto; }
  .answers button { min-width: 90px; min-height: 44px; color: white; border-radius: 999px; }
  .challenge { background: #a5262d; border-color: #eaa9aa; }
  .fold { background: #164b91; border-color: #92b4ed; }
  .drain { width: 100%; height: 4px; background: #ffda7d; transform-origin: left; animation: drain var(--drain-ms) linear both; }
  .start { font: 900 clamp(28px, 8cqh, 64px) var(--font-display); color: #ffe0a2; text-shadow: var(--sign-shadow); animation: start .75s ease both; }
  .ribbon { display: flex; align-items: center; padding: 4px 24px; background: #e9c779; color: #251b09; font: 900 clamp(24px, 6cqh, 48px) var(--font-display); clip-path: polygon(0 0, 100% 0, 96% 50%, 100% 100%, 0 100%, 4% 50%); animation: enter .3s ease-out both; }
  .ribbon.loss { background: #3a3655; color: #f4f0ff; }
  .special { padding: 1px 10px; border-radius: 6px; color: #ffe0a2; background: #082a22; font-weight: 800; }
  .result button { pointer-events: auto; min-height: 44px; background: #103e31; color: #fff0c4; border-color: #e3c77f; }
  .sunburst { display: grid; place-items: center; min-width: 110px; min-height: 100px; background: repeating-conic-gradient(#f4d383 0deg 10deg, #b3802c 10deg 20deg); color: #251b09; border-radius: 50%; font: 900 24px var(--font-display); border: 5px double #ffe6a6; }
  .medal { animation: medal 2.6s ease both; background: #082a22ed; border-radius: 20px; padding: 8px; }
  .medal > strong { font: 900 clamp(24px, 6cqh, 42px) var(--font-display); }
  .name-ribbon { background: #e9c779; color: #251b09; padding: 1px 24px; font-weight: 800; }
  .last-card { position: absolute; left: 12%; top: 20%; animation: zoom .4s ease-out both; }
  .winner-melds { display: flex; animation: enter .5s ease-out both; }
  .winner-melds :global(.card + .card) { margin-left: -20px; }
  @keyframes drain { to { transform: scaleX(0); } }
  @keyframes zoom { from { transform: scale(2.5) skew(-8deg); opacity: 0; } to { transform: scale(1) skew(-8deg); opacity: 1; } }
  @keyframes enter { from { transform: translateX(-24px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
  @keyframes start { 0% { transform: scale(1.8); opacity: 0; } 25%, 75% { transform: scale(1); opacity: 1; } 100% { opacity: 0; } }
  @keyframes medal { 0% { transform: scale(.3); opacity: 0; } 15%, 85% { transform: scale(1); opacity: 1; } 100% { transform: scale(.2); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .fight-title, .drain, .start, .ribbon, .medal, .last-card, .winner-melds { animation: none; } }
</style>
