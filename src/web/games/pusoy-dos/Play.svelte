<script lang="ts">
  import { session } from '../../lib/session.svelte';
  import { useFinale } from '../../lib/finale.svelte';
  import { reasoned } from '../../lib/reason';
  import { getContext, untrack } from 'svelte';
  import { CARD_RATIO, cardMinimum, stageBasis } from '../../lib/card-layout';
  import { orientation } from '../../lib/orientation.svelte';
  import PlayingCard from '../../components/PlayingCard.svelte';
  import { winnerLead } from './result';
  import type { PlayEnvelope } from '../../../shared/protocol';
  import Table from '../../components/Table.svelte';
  import type { PdMove, PdView } from '../../../games/pusoy-dos/engine';
  import { classify, legalPlays, playProblem } from '../../../games/pusoy-dos/engine';
  import { RANK_LABELS, rankOf } from '../../../games/cards';
  import { withSuitOrder } from '../../../games/pusoy-dos/hand';
  import { t } from '../../lib/i18n.svelte';
  import CardFan from '../../components/CardFan.svelte';
  import HowToPlay from '../../components/HowToPlay.svelte';

  import type { RoomView } from '../../../shared/protocol';
  interface Props {
    room: RoomView;
    view: PdView;
    nameOf: (id: string) => string;
    onmove: (move: PdMove) => void;
  }
  let { view, nameOf, onmove, room }: Props = $props();
  const finale = useFinale();
  const finished = $derived(view.done && finale?.phase !== 'lastPlay');


  const last = getContext<{ play: PlayEnvelope; pdLead?: PdView['lead'] }>('tt-in-sheet');
  const liveResult = getContext<{ pdLead: PdView['lead'] }>('tt-pd-result');
  const resultLead = $derived(last ? last.pdLead ?? winnerLead(last.play) : liveResult?.pdLead ?? winnerLead(session.play));
  const tallest = $derived(Math.max(cardMinimum(orientation.height, 'result', stageBasis(orientation)), Math.min(100, Math.ceil((orientation.height - 160) * .3))));
  /** The width of the table itself: the window also holds the notch margins. */
  let measured = $state(0);
  const width = $derived(measured || orientation.width);
  /** Hands sit side by side, so a card is also limited by the width each player has for a two-line hand. */
  const resultWidth = $derived.by(() => {
    const others = view.players.filter(id => id !== view.you);
    const perLine = Math.max(1, ...others.map(id => view.hands?.[id]?.length ?? 0).map(n => n > 8 ? Math.ceil(n / 2) : n));
    const slot = width * (others.length === 1 ? .76 : others.length === 2 ? .38 : .27);
    const floor = cardMinimum(orientation.height, 'result', stageBasis(orientation));
    return Math.floor(Math.max(floor, Math.min(tallest, slot / (1 + .5 * (perLine - 1)))));
  });
  let picked = $state<number[]>([]);
  // The play before the current one stays visible, dimmed, behind it until the trick ends.
  let prev = $state<number[]>([]);
  let seenLead: number[] | null = null;
  $effect(() => {
    const cur = view.lead?.cards ?? null;
    untrack(() => {
      if (cur === null) prev = [];
      else if (seenLead !== null && seenLead.join() !== cur.join()) prev = seenLead;
      seenLead = cur;
    });
  });
  // Drop any selection that is no longer in the hand (after a play or a new deal).
  $effect(() => {
    const have = new Set(view.hand);
    if (picked.some((c) => !have.has(c))) picked = picked.filter((c) => have.has(c));
  });

  const mine = $derived(view.you !== null && view.turn === view.you && !view.done);
  const chosen = $derived(view.hand.filter((c) => picked.includes(c)));
  const problem = $derived(chosen.length === 0 ? null : playProblem(view, chosen));
  const canPlay = $derived(mine && chosen.length > 0 && problem === null);
  const playReason = $derived(!mine ? t('reason.notTurn') : chosen.length === 0 ? t('reason.pickCards') : problem ? t(problem === 'cannotBeat' ? 'play.cannotBeat' : problem === 'mustInclude' ? 'play.leadFirst' : 'play.notPlay') : null);
  const passReason = $derived(!mine ? t('reason.notTurn') : view.lead === null ? t('reason.mustLead') : null);
  const leadKind = $derived(view.lead ? withSuitOrder(view.suits, () => classify(view.lead!.cards))?.kind : null);

  // Optional hints: the weakest legal play of each kind (up to three), one tap to select its cards.
  let hintsOn = $state(false);
  const hints = $derived.by(() => {
    if (!hintsOn || !mine) return [];
    return withSuitOrder(view.suits, () => {
      const lead = view.lead ? classify(view.lead.cards) : null;
      const seen = new Set<string>();
      const out: { kind: string; cards: number[] }[] = [];
      for (const p of [...legalPlays(view.hand, lead, view.mustInclude)].sort((a, b) => a.combo.rank - b.combo.rank)) {
        if (seen.has(p.combo.kind)) continue;
        seen.add(p.combo.kind);
        out.push({ kind: p.combo.kind, cards: p.cards });
        if (out.length === 3) break;
      }
      return out;
    });
  });
  const hintText = (h: { kind: string; cards: number[] }): string => `${t(`play.kind.${h.kind}`)} ${h.cards.map((c) => RANK_LABELS[rankOf(c) - 1]).join(' ')}`;

  function toggle(c: number) {
    if (!mine) return;
    picked = picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c];
  }
  function play() {
    if (!canPlay) return;
    onmove({ t: 'play', cards: chosen });
    picked = [];
  }
  function pass() {
    onmove({ t: 'pass' });
    picked = [];
  }
  const status = $derived.by(() => {
    if (finale?.pending) return t('play.revealing');
    if (view.done) return t(view.scoring === 'placement' ? 'play.handOverPlace' : 'play.handOver', { name: nameOf(view.out[0] ?? '') });
    if (problem && mine) return t(problem === 'cannotBeat' ? 'play.cannotBeat' : problem === 'mustInclude' ? 'play.leadFirst' : 'play.notPlay');
    if (mine) return '';
    return view.turn ? t('play.turnOf', { name: nameOf(view.turn) }) : '';
  });
  const RULES = ['pdos.rule.goal', 'pdos.rule.order', 'pdos.rule.first', 'pdos.rule.plays', 'pdos.rule.beat', 'pdos.rule.pass', 'pdos.rule.pick'];
  const passedNames = $derived(view.passed.map(nameOf).join(', '));
</script>

<div class="pd" bind:clientWidth={measured} style="--result-card-height: {resultWidth * CARD_RATIO}px">
  <Table {room} {finished} decision={hintsOn && mine}>
  {#snippet plaque()}
  <div class="status" class:mine aria-live="polite">
    <span class="msg">{#if !view.done && !mine && view.turn}<strong>{nameOf(view.turn)}</strong> <span class="phase-hint">{t('play.thinkingSuffix')}</span>{:else if mine && !problem}<strong>{t('play.yourTurn')}</strong>{#if status}<span class="phase-hint"> · {status}</span>{/if}{:else}{status}{/if}</span>
    <HowToPlay small title={t('play.howTo')} items={RULES.map((k) => t(k, { suits: t(`opt.suits.${view.suits}.help`) }))} />
  </div>
  {/snippet}
  {#snippet centre()}

  <div class="mat" aria-label={t('play.table')}>
    {#if view.lead}
      <span class="by">{nameOf(view.lead.by)} · {t(`play.kind.${leadKind ?? 'single'}`)}</span>
      <div class="stack">
        {#if prev.length > 0}<div class="prev" aria-hidden="true"><CardFan cards={prev} cardRole="table" maxW={110} label={t('play.table')} /></div>{/if}
        <div class="pile"><CardFan cards={view.lead.cards} cardRole="table" maxW={110} label={t('play.table')} /></div>
      </div>
      {#if passedNames}<span class="dim small">{t('play.passed')}: {passedNames}</span>{/if}
    {:else}
      <span class="dim">{t('play.nothing')}</span>
    {/if}
  </div>

  {#if finished && view.hands}
    <div class="reveal">
      {#each view.players.filter((id) => (view.hands?.[id]?.length ?? 0) > 0 || resultLead?.by === id) as id (id)}
        {@const lastPlay = resultLead?.by === id && !view.hands[id]?.length}
        {@const shown = lastPlay || finale?.shown(id) !== false}
        <div class="rv" data-animation-reveal={id}><span class="dim small who">{nameOf(id)}</span><div class="rvfan"><CardFan cards={lastPlay ? resultLead!.cards : view.hands[id] ?? []} faceDown={!shown} flip={!lastPlay && finale?.pending} cardRole="result" maxW={100} label={nameOf(id)} /></div></div>
      {/each}
    </div>
  {/if}

  {/snippet}
  {#snippet seatReveal(id)}
    {@const lastPlay = resultLead?.by === id}
    {@const cards = lastPlay ? resultLead.cards : view.hands?.[id] ?? []}
    {@const shown = lastPlay || finale?.shown(id) !== false}
    {#if cards.length}
      {@const own = id === view.you}
      <!-- my own cards have the whole bottom zone, which is one card tall: one line, overlapped as far as it must -->
      <div class="seat-result" data-animation-reveal={id} role="group" aria-label={nameOf(id)}
        style="--result-width: {resultWidth}px; --step: {own ? Math.min(resultWidth * .5, (width - Math.max(width * .12, 112) - Math.max(width * .12, 84) - resultWidth) / Math.max(1, cards.length - 1)) : resultWidth * .5}px">
        <!-- a long hand is held in two overlapped lines, so every rank and suit can be read -->
        {#each !own && cards.length > 8 ? [cards.slice(0, Math.ceil(cards.length / 2)), cards.slice(Math.ceil(cards.length / 2))] : [cards] as line, i (i)}
          <div class="seat-line">
            {#each line as card (card)}
              <PlayingCard card={shown ? card : null} size={resultWidth} flip={!lastPlay && finale?.pending} />
            {/each}
          </div>
        {/each}
      </div>
    {/if}
  {/snippet}
  {#snippet hand()}
  {#if view.you !== null && !finished}
    <div class="hand"><CardFan cards={view.hand} spread={0} selected={view.done ? [] : picked} onpick={view.done ? undefined : toggle} maxW={200} label={t('play.yourHand')} /></div>
  {/if}
  {/snippet}
  {#snippet tools()}
    {#if view.you !== null && !view.done && !(hintsOn && mine)}
      <button type="button" class="ghost hint-tool" aria-pressed={hintsOn} onclick={() => (hintsOn = !hintsOn)}>{t('play.hints')}</button>
    {/if}
  {/snippet}
  {#snippet actions()}
  {#if view.you !== null && !view.done}
    {#if hintsOn && mine}
      <div class="row hints" role="group" aria-label={t('play.hints')}>
        <button type="button" class="ghost" aria-pressed="true" onclick={() => (hintsOn = false)}>{t('play.hints')} ×</button>
        {#each hints as h (h.kind)}<button type="button" class="ghost hint" onclick={() => { picked = [...h.cards]; hintsOn = false; }}>{hintText(h)}</button>{:else}<span class="dim small">{t('play.nothing')}</span>{/each}
      </div>
    {:else}
      <div class="row">
        <button type="button" class="go" {...reasoned(playReason)} onclick={play}>{t('play.playBtn')}</button>
        <button type="button" class="ghost clear" {...reasoned(picked.length === 0 ? t('reason.nothingPicked') : null)} onclick={() => { if (picked.length === 0) return; picked = []; }}>{t('play.clear')}</button>
        <button type="button" class="stop" {...reasoned(passReason)} onclick={() => { if (passReason) return; pass(); }}>{t('play.passBtn')}</button>
      </div>
    {/if}
  {/if}
  {/snippet}
  </Table>
</div>

<style>
  .hint-tool { min-width: 44px; min-height: 44px; border-radius: 999px; }
  .status { display: flex; align-items: center; gap: 6px; }
  .status .msg { flex: 1; min-width: 0; }
  .pd { display: flex; flex-direction: column; gap: 8px; min-height: 0; flex: 1 1 auto; max-height: 100%; }
  .row, .status { flex: none; }
  .status { padding: 6px 10px; border-radius: 10px; border: 1px solid var(--line); font-size: var(--step--1); line-height: 1.3; }
  .status strong { font-family: var(--font-display); font-weight: 800; font-size: 1.05em; color: var(--accent); }
  .status.mine { border-color: var(--brass); background: color-mix(in srgb, var(--brass) 14%, transparent); }
  .mat { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 6px; border-radius: 12px; border: 1px dashed var(--line); min-height: 90px; justify-content: center; flex: 0 1 150px; overflow: hidden; }
  /* the fan fills the pile's height exactly, so the cards never run into the "passed" line below */
  .pile { position: relative; width: 70%; flex: 1 1 0; min-height: 48px; }
  .pile > :global(.fan) { position: absolute; inset: 0; min-height: 0; }
  .hand { flex: 1 1 0; min-height: 120px; max-height: 340px; }
  /* the stack takes the pile's place in the flow; the pile and the dimmed previous play both fill it */
  .stack { position: relative; width: 70%; flex: 1 1 0; min-height: 48px; }
  .stack .pile { position: absolute; inset: 0; width: auto; min-height: 0; z-index: 1; }
  .prev { position: absolute; inset: 0; transform: translate(-16px, 0); opacity: .45; filter: grayscale(.6); pointer-events: none; z-index: 0; }
  .prev > :global(.fan) { position: absolute; inset: 0; min-height: 0; }
  .hints { justify-content: center; gap: 6px; flex-wrap: nowrap; min-width: 0; }
  .row .hint { flex: 0 1 auto; min-width: 0; min-height: 44px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .by { font-size: .8rem; color: var(--text-dim); }
  .small { font-size: .75rem; }
  .reveal { display: flex; flex-direction: column; gap: 2px; }
  .rv { display: flex; align-items: center; gap: 6px; }
  .who { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rvfan { flex: 1; height: 58px; }
  .row { display: flex; gap: 8px; margin-top: auto; } /* buttons rest at the bottom edge */
  .row button { flex: 1; }
  .row .clear { flex: 0.7; }
  .hand { min-width: 0; min-height: 0; max-height: none; height: 100%; }
  .status { min-height: 44px; padding: 0 8px; background: var(--bg); }
  .mat { flex: 1; min-height: 0; max-height: 100%; }
  .reveal { min-height: 0; overflow: hidden; }
  :global(.stage[data-large]) .reveal { overflow: visible; }
  :global(.stage[data-large]) .pd { max-height: none; }
  .pd :global(.finished .centre > .mat) { display: none; }
  /* one full-width row per player, so every card of a long hand can be read */
  .reveal { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(0, 1fr); gap: 3px; padding: 0 3%; }
  /* above the felt art, which otherwise paints over the names in large text mode */
  .rv { position: relative; z-index: 1; min-width: 0; min-height: 0; flex-direction: row; align-items: center; gap: 8px; }
  .rv .who { flex: none; width: 4.5em; }
  .rvfan { flex: 1; align-self: stretch; min-height: 0; height: auto; }
  .row button { min-height: 44px; padding: 6px 12px; }
  @container stage (height <= 460px) {
    .mat { padding: 0; border: 0; gap: 0; overflow: visible; }
    .by, .mat > .small { font-size: .625rem; line-height: 1; }
    .by { margin-top: 6px; }
    /* four full-width rows do not fit a short screen: three or more hands go two to a row */
    .reveal:has(> .rv:nth-child(3)) { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 10px; }
  }
  @container stage (height > 460px) {
    /* rows stop growing so each name stays next to its own cards */
    .reveal { grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(0, 150px); align-content: center; flex: 1 1 0; gap: 8px; padding: 22px 14px 6px; }
    .rv .who { width: auto; max-width: none; }
    .rv { display: flex; flex-direction: column; min-height: 0; }
    .rvfan { flex: 1; min-height: 0; height: auto; }
  }
  .seat-result { display: flex; flex-direction: column; align-items: flex-start; width: max-content; max-width: 100%; }
  .seat-line { display: flex; }
  .seat-line > :global(.card + .card) { margin-inline-start: calc(var(--step) - var(--result-width)); }
  /* the second line lies over the first, leaving the rank and suit of the first showing */
  .seat-line + .seat-line { position: relative; margin-top: calc(var(--result-width) * .66 - var(--result-card-height)); }
  /* the same query that seats the players (Table.svelte), so the list and the seats never both show */
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    :global(.stage:not([data-large]) .seated-result) .reveal { display: none; }
  }
</style>
