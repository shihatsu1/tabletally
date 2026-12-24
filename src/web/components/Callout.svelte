<script lang="ts">
  import { pace } from '../lib/pace';
  import { finale } from '../lib/finale.svelte';
  import { displayName } from '../lib/format';
  import { onMount } from 'svelte';
  import type { PlayEnvelope, RoomView } from '../../shared/protocol';
  import { fightReplies } from '../lib/action-animations';
  import { callouts, pushBanners, resetCallouts } from '../lib/banners.svelte';
  import { t } from '../lib/i18n.svelte';

  let { room }: { room: RoomView } = $props();
  const nameOf = (id: string) => displayName(room.players.find(p => p.id === id)?.name ?? id);
  /** Everyone who took the hand, read from the finished view, for the big declaration. */
  const winners = $derived.by((): string[] => {
    const update = finale.update;
    if (finale.phase !== 'verdict' || !update) return [];
    const after = update.after.view as Record<string, any>;
    if (room.gameId === 'tong-its') return after.end?.winner ? [after.end.winner] : [];
    if (room.gameId === 'pusoy-dos') return after.out?.[0] ? [after.out[0]] : [];
    if (room.gameId === 'poker') return after.players.filter((id: string) => after.seat[id]?.winner);
    const units = (after.outcome?.units ?? {}) as Record<string, number>;
    const best = Math.max(0, ...Object.values(units));
    return best > 0 ? Object.keys(units).filter(id => units[id] === best) : [];
  });
  const tongits = $derived(room.gameId === 'tong-its' && (finale.update?.after.view as Record<string, any> | undefined)?.end?.ending === 'tongits');
  const timers = new Set<ReturnType<typeof setTimeout>>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms);
    timers.add(timer);
  }
  function reset() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    resetCallouts();
  }
  function transition(before: Record<string, any>, after: Record<string, any>) {
    if (room.gameId === 'tong-its') {
      for (const [id, answer] of Object.entries(fightReplies(before, after))) {
        if (before.fight?.replies?.[id] === answer || callouts.tags[id] === answer) continue;
        callouts.tags = { ...callouts.tags, [id]: answer };
        pushBanners([{ text: `${t(`callout.${answer}`)} / ${nameOf(id)}`, tone: answer === 'challenge' ? 'bad' : 'info', reply: answer }]);
      }
    } else if (room.gameId === 'poker') {
      if (after.players.some((id: string) => !before.seat[id]?.allIn && after.seat[id]?.allIn)) pushBanners([{ text: t('callout.allin'), tone: 'bad' }]);
    } else if (room.gameId === 'pusoy-dos') {
      for (const id of after.players) if (before.counts[id] !== 1 && after.counts[id] === 1) pushBanners([{ text: `${nameOf(id)} / ${t('callout.lastCard')}`, tone: 'info' }]);
    }
  }
  $effect(() => {
    if (finale.phase === 'reveal' || finale.phase === 'verdict') callouts.tags = {};
  });
  onMount(() => {
    const update = (event: Event) => {
      const { before, after } = (event as CustomEvent<{ before: PlayEnvelope | null; after: PlayEnvelope }>).detail;
      if (!before || before.handNo !== after.handNo) {
        reset();
        callouts.splash = true;
        callouts.ante = room.gameId === 'tong-its' ? ((room.setup as { potAnte?: number }).potAnte ?? 0) * after.stake : 0;
        later(() => { callouts.splash = false; callouts.ante = 0; }, pace.splash);
        return;
      }
      if (document.querySelector('.lastview') && !finale.pending) return;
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
  {#if winners.length}
    <div class="declare" role="status">
      {#if tongits}<span>{t('banner.tongits')}</span>{/if}
      <strong>{t('banner.wins', { name: winners.map(nameOf).join(' · ') })}</strong>
    </div>
  {/if}
</div>

<style>
  .callout-layer { position: absolute; inset: 0; pointer-events: none; z-index: 20; display: grid; place-items: center; color: #fff1cf; }
  .start { font: 900 clamp(28px, 8cqh, 64px) var(--font-display); color: #ffe0a2; text-shadow: var(--sign-shadow); animation: start var(--pace-splash) ease both; }
  .declare { display: flex; flex-direction: column; align-items: center; gap: 2px; max-width: 90%; padding: .25em .9em .35em; border: 3px solid #fff1c2; border-radius: 6px; background: linear-gradient(180deg, #f6dc98, #d4a548 70%, #b98a2e); color: #1d1608; box-shadow: 5px 5px 0 var(--felt-950), 0 14px 40px rgba(0,0,0,.5); font: 900 clamp(28px, 11cqh, 64px)/1.1 var(--font-display); text-align: center; animation: declare var(--pace-declare) ease both; }
  .declare span { font-size: .6em; }
  @keyframes declare { 0% { transform: scale(.6); opacity: 0; } 15%, 85% { transform: scale(1); opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .declare { animation: none; } }
  @keyframes start { 0% { transform: scale(1.8); opacity: 0; } 25%, 75% { transform: scale(1); opacity: 1; } 100% { opacity: 0; } }
</style>
