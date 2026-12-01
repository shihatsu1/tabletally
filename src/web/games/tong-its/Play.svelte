<script lang="ts">
  import { untrack } from 'svelte';
  import AnimatedNumber from '../../components/AnimatedNumber.svelte';
  import Table from '../../components/Table.svelte';
  import { orientation } from '../../lib/orientation.svelte';
  import { getItem, setItem } from '../../lib/storage';
  import Melds from './Melds.svelte';
  import { session } from '../../lib/session.svelte';
  import { cardMinimum } from '../../lib/card-layout';
  import { selectHandCard, sortLooseCards } from '../../lib/hand-selection';
  import { foreignLayoffs } from '../../lib/table-layout';
  import type { RoomView } from '../../../shared/protocol';
  import type { TongItsSetup } from '../../../games/tong-its';
  import { potContender, potDealsSince } from './pot';
  import { canSapaw, keepsDiscardMeld, meldKind, meldsContaining, type TiMove, type TiView } from '../../../games/tong-its/engine';
  import { RANK_LABELS, bestDeadwood, organize, rankOf, resultArrangement, suitOf } from '../../../games/tong-its/hand';
  import { t } from '../../lib/i18n.svelte';
  import CardFan from '../../components/CardFan.svelte';
  import PlayingCard from '../../components/PlayingCard.svelte';
  import HowToPlay from '../../components/HowToPlay.svelte';

  interface Props {
    view: TiView;
    /** Points per chip for this hand. */
    stake?: number;
    nameOf: (id: string) => string;
    onmove: (move: TiMove) => void;
    room: RoomView;
  }
  let { view, stake = 1, nameOf, onmove, room }: Props = $props();

  // The pot on the table: one ante from each player for every deal since it was last collected, this deal included.
  // Only while the hand is on: once it is over the room history already holds it (and "Last hand" is an old view).
  const pot = $derived.by(() => {
    if (!room || view.done) return null;
    const ante = (room.setup as TongItsSetup).potAnte;
    if (!ante) return null;
    const chips = (potDealsSince(room.rounds) + 1) * ante * view.players.length;
    return { chips, value: chips * stake, unit: room.unit };
  });

  const contender = $derived(room ? potContender(room.rounds) : null);

  let picked = $state<number[]>([]);
  // Drop any selection that is no longer in the hand (after a move or a new deal).
  $effect(() => {
    const have = new Set(view.hand);
    if (picked.some((c) => !have.has(c))) picked = picked.filter((c) => have.has(c));
  });

  const me = $derived(view.you);
  const myTurn = $derived(me !== null && view.toAct === me && !view.done);
  const chosen = $derived(view.hand.filter((c) => picked.includes(c)));
  const top = $derived(view.discards[view.discards.length - 1]);
  const canDraw = $derived(myTurn && view.phase === 'draw' && view.stockCount > 0);
  const canTake = $derived(top !== undefined && meldsContaining(view.hand, top).length > 0);
  /** On your draw, when the top discard makes a meld with your cards: you may take it, and those cards light up. */
  const canTakeNow = $derived(myTurn && view.phase === 'draw' && canTake);
  const useWith = $derived(canTakeNow && top !== undefined ? [...new Set(meldsContaining(view.hand, top).flat())].filter((c) => c !== top) : []);
  let pileOpen = $state(false);
  const pileSize = $derived(cardMinimum(orientation.height, 'table'));
  const resultSize = $derived(cardMinimum(orientation.height, 'result'));
  let sortOrder = $state<'rank' | 'suit'>(getItem('tt.tong.sort') === 'suit' ? 'suit' : 'rank');
  function changeSort() {
    sortOrder = sortOrder === 'rank' ? 'suit' : 'rank';
    setItem('tt.tong.sort', sortOrder);
  }
  // View snapshots preserve observed sapaw attribution without changing engine or protocol data.
  let previous: TiView | null = null;
  let gold = $state<number[]>([]);
  let newest = $state<number | null>(null);
  $effect(() => {
    if (!view.melds.length) { previous = null; gold = []; newest = null; return; }
    const transitions = (session.play?.transitions ?? []) as { before: TiView; after: TiView }[];
    const added = transitions.flatMap(({ before, after }) => foreignLayoffs(before, after));
    if (previous) added.push(...foreignLayoffs(previous, view));
    const fresh = view.melds.filter(m => !previous?.melds.some(old => old.id === m.id));
    if (fresh.length) newest = fresh.at(-1)!.id;
    const known = untrack(() => gold);
    if (added.some(c => !known.includes(c))) gold = [...new Set([...known, ...added])];
    previous = view;
  });
  /**
   * Taking the top discard always lays its meld down at once. With only one way to meld it (two matching cards)
   * that happens on the tap; with more, you first tap the cards to meld it with, then Show meld.
   */
  let choosing = $state(false);
  $effect(() => {
    if (!canTakeNow) choosing = false;
  });
  const takeMeld = $derived(choosing && top !== undefined && picked.length >= 2 ? [...picked, top] : null);
  const takeOk = $derived(takeMeld !== null && meldKind(takeMeld) !== null);
  function takeAndMeld(cards: number[]) {
    onmove({ t: 'draw', from: 'discard' });
    onmove({ t: 'meld', cards });
    picked = [];
    choosing = false;
  }
  function tapDiscard() {
    if (!canTakeNow || top === undefined) return;
    if (useWith.length === 2) takeAndMeld([...useWith, top]);
    else {
      choosing = true;
      picked = [];
    }
  }
  const kind = $derived(chosen.length >= 3 ? meldKind(chosen) : null);
  const iAmOpen = $derived(me !== null && view.opened.includes(me));
  const canFight = $derived(myTurn && view.phase === 'draw' && iAmOpen && me !== null && !view.drawBlocked.includes(me));
  const one = $derived(chosen.length === 1 ? (chosen[0] as number) : null);
  // After taking a discard, do not allow moves that would use up the cards its meld needs.
  const allowed = (used: number[]): boolean => keepsDiscardMeld(view.mustMeld, view.hand, view.melds, used);
  const meldOk = $derived(kind !== null && allowed(chosen));

  function toggle(c: number) {
    if (choosing) {
      if (useWith.includes(c)) picked = picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c];
      return;
    }
    if (!myTurn || view.phase !== 'play') return;
    picked = selectHandCard(picked, c, held.melds);
  }
  function send(move: TiMove) {
    onmove(move);
    picked = [];
  }
  const status = $derived.by(() => {
    if (view.done) return t('tong.play.over', { name: nameOf(view.end?.winner ?? '') });
    if (view.phase === 'fight' && view.fight) {
      return view.toAct === me ? t('tong.play.answer', { name: nameOf(view.fight.caller) }) : t('tong.play.called', { name: nameOf(view.fight.caller) });
    }
    if (!myTurn) return t('play.turnOf', { name: nameOf(view.toAct ?? view.turn) });
    if (view.mustMeld !== null) return t('tong.play.mustMeld');
    return '';
  });
  const canAdd = (m: TiView['melds'][number]): boolean =>
    myTurn && view.phase === 'play' && one !== null && !m.hidden && canSapaw(m.kind, m.cards, one) && allowed([one]);
  const targets = $derived(view.melds.filter(canAdd));
  function layoff(id: number) { if (one !== null) send({ t: 'sapaw', meld: id, card: one }); }
  // Points the cards in hand would count if the hand ended now (the lowest after the best melds).
  const points = $derived(view.hand.length > 0 && view.hand.length <= 13 ? bestDeadwood(view.hand) : null);
  /**
   * Your hand as a player would hold it: the melds you could lay down first, each kept together with a gap
   * after it, then the other cards in order of rank (A, 2, 3 ... K), not by suit.
   */
  const byRank = (a: number, b: number): number => rankOf(a) - rankOf(b) || a - b;
  /** Cards you put back into your hand: they are never grouped into a suggested meld again while you hold them. */
  let loose = $state<number[]>([]);
  $effect(() => {
    const have = new Set(view.hand);
    if (loose.some((c) => !have.has(c))) loose = loose.filter((c) => have.has(c));
  });
  const held = $derived.by(() => {
    const plain = { cards: sortLooseCards(view.hand, sortOrder), gaps: [] as number[], melds: [] as number[][] };
    if (view.hand.length === 0 || view.hand.length > 14) return plain;
    const free = view.hand.filter((c) => !loose.includes(c));
    const best = free.length > 0 ? organize(free, 1)[0] : undefined;
    if (!best) return plain;
    const cards: number[] = [];
    const gaps: number[] = [];
    const melds: number[][] = [];
    for (const m of [...best.melds].sort((x, y) => Math.min(...x.cards.map(rankOf)) - Math.min(...y.cards.map(rankOf)))) {
      if (cards.length > 0) gaps.push(cards.length);
      const group = [...m.cards].sort(byRank);
      melds.push(group);
      cards.push(...group);
    }
    const rest = sortLooseCards([...best.deadwood, ...view.hand.filter((c) => loose.includes(c))], sortOrder);
    if (cards.length > 0 && rest.length > 0) gaps.push(cards.length);
    cards.push(...rest);
    return { cards, gaps, melds };
  });
  const SUIT_MARK = ['\u2660\uFE0E', '\u2665\uFE0E', '\u2666\uFE0E', '\u2663\uFE0E'];
  const short = (c: number): string => `${RANK_LABELS[rankOf(c) - 1]}${SUIT_MARK[suitOf(c)]}`;
  const RULES = ['tong.rule.draw', 'tong.rule.meld', 'tong.rule.sapaw', 'tong.rule.discard', 'tong.rule.draw2', 'tong.rule.stock', 'tong.rule.tongits', 'tong.rule.helper'];
  const selectedGroup = $derived(held.melds.find(m => m.every(c => picked.includes(c))));
  const byOwner = $derived(view.players.map((id) => ({ id, melds: view.melds.filter((m) => m.owner === id) })));
  const opponents = $derived(view.players.filter(id => id !== me));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (pileOpen = false)} />
<div class="ti" class:finished={view.done}>
  {#if pileOpen}
    <div class="pilelist" style="--result-size: {resultSize}px" role="dialog" aria-label={t('tong.play.pileTitle', { n: view.discards.length })}>
      <strong>{t('tong.play.pileTitle', { n: view.discards.length })}</strong>
      <p class="dim small">{t('tong.play.pileOrder')}</p>
      <div class="pilecards">{#each view.discards as c (c)}<PlayingCard card={c} size={resultSize} />{/each}</div>
      <button type="button" class="ghost" onclick={() => (pileOpen = false)}>{t('room.closeMenu')}</button>
    </div>
  {/if}
  {#if pot}
    <div class="potbox" class:hot={contender !== null} role="img" aria-label={`${t('tong.play.potIs', { n: pot.value, unit: pot.unit, chips: pot.chips })}. ${contender ? t('tong.streak', { name: nameOf(contender) }) : t('tong.noContender')}`}>
      <span class="potlid" aria-hidden="true"></span>
      <span class="potwindow"><strong><AnimatedNumber value={pot.value} initial={pot.value - (room.setup as TongItsSetup).potAnte * view.players.length * stake} signed={false} /></strong> <small>{pot.unit}</small></span>
      <span class="streak"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4M12 15v5m-4 1h8" fill="none" stroke="currentColor" stroke-width="2" /></svg>{contender ? 1 : 0}</span>
    </div>
    <span class="potdeals" role="img" aria-label={t('tong.play.potDeals', { n: potDealsSince(room.rounds) + 1 })}><span aria-hidden="true">★ ×{potDealsSince(room.rounds) + 1}</span></span>
  {/if}
  <Table {room} finished={view.done} straightHand>
  {#snippet plaque()}
  <div class="status" class:mine={myTurn} aria-live="polite">
    {#if view.done && points !== null}<span class="points over">{t('tong.play.pointBadge', { n: points })}</span>{/if}
    <span class="msg">{#if myTurn}<strong>{t('play.yourTurn')}</strong>{#if status}{' · '}{/if}{/if}{status}</span>
    <HowToPlay small title={t('play.howTo')} items={RULES.map((k) => t(k))} />
  </div>
  {/snippet}
  {#snippet centre()}

  <div class="mat">
    {#each byOwner as o (o.id)}
      <section class="owner-area melds" class:own={o.id === me} class:left-owner={o.id === opponents[0]} class:right-owner={o.id === opponents[1]} aria-label={nameOf(o.id)}>
        <Melds melds={o.melds} blocked={view.drawBlocked.includes(o.id)} {gold} {newest} {canAdd} {layoff} label={m => `${t('tong.play.layoff')}: ${nameOf(o.id)}, ${m.cards.map(short).join(' ')}`} />
      </section>
    {/each}
    <div class="piles" style="--ps: {pileSize}px">
      <!-- the stock is a real stack of face-down cards; on your draw you tap it to draw -->
      {#snippet stack()}
        {#each Array.from({ length: Math.min(view.stockCount, 4) }, (_, k) => k) as k (k)}
          <span class="layer" style="--k: {k}"><PlayingCard card={null} size={pileSize} /></span>
        {/each}
        <b class="count" aria-hidden="true">{view.stockCount}</b>
      {/snippet}
      <span class="pile" class:available={canDraw}><span class="dim small" aria-hidden="true">{t('tong.play.stock')}</span>
      {#if canDraw}
        <button type="button" class="stock live" aria-label={`${t('tong.play.drawStock')} (${view.stockCount})`} onclick={() => send({ t: 'draw', from: 'stock' })}>{@render stack()}</button>
      {:else}
        <span class="stock" role="img" aria-label={`${t('tong.play.stock')}: ${view.stockCount}`}>{@render stack()}</span>
      {/if}
      </span>
      <span class="pile" class:available={canTakeNow}><span class="dim small" aria-hidden="true">{t('tong.play.discard')}</span>
        {#if top !== undefined}
          <!-- the discard pile: the top card in front of the last few; tap it to take the card when you can, otherwise to see the whole pile -->
          <span class="dpile">
            {#each view.discards.slice(-3, -1) as c, k (c)}<span class="under" style="--k: {k}"><PlayingCard card={c} size={pileSize} /></span>{/each}
            {#if canTakeNow}
              <button type="button" class="dtop live" class:on={choosing} aria-label={t('tong.play.takeDiscard')} aria-pressed={choosing} onclick={tapDiscard}><PlayingCard card={top} size={pileSize} /></button>
            {:else}
              <button type="button" class="dtop unavailable" aria-label={t('tong.play.seePile', { n: view.discards.length })} onclick={() => (pileOpen = true)}><PlayingCard card={top} size={pileSize} /></button>
            {/if}
            <button type="button" class="dcount" aria-label={t('tong.play.seePile', { n: view.discards.length })} onclick={() => (pileOpen = true)}>{view.discards.length}</button>
          </span>
        {:else}<span class="dim">—</span>{/if}
      </span>

    </div>
  </div>

  {#if view.done && view.hands}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: keyboard users can focus the result region -->
    <div class="reveal" role="region" aria-label={t('tong.play.results')} tabindex="0">
      {#each view.players as id (id)}
        {@const cards = view.hands[id] ?? []}
        {@const tongitsWinner = view.end?.winner === id && view.end.ending === 'tongits'}
        {@const result = resultArrangement(cards, tongitsWinner)}
        {@const splitSecrets = tongitsWinner ? [] : RANK_LABELS.filter((_, i) => cards.filter((c) => rankOf(c) === i + 1).length === 4 && !result.melds.some((m) => m.kind === 'set' && m.cards.length === 4 && rankOf(m.cards[0]!) === i + 1))}
        <div class="rv">
          <div class="rvhead"><span class="who">{nameOf(id)}</span><span class="card-count">{t('tong.play.points', { n: result.points })}</span></div>
          {#if splitSecrets.length > 0}<p class="rvnote dim small">{t('tong.play.resultSplitSecrets', { ranks: splitSecrets.join(', ') })}</p>{/if}
          <div class="result-hand"><CardFan cardRole="result" maxW={110} cards={[...result.melds.flatMap(m => [...m.cards].sort(byRank)), ...result.deadwood]} groups={result.melds.map(m => m.cards)} label={`${nameOf(id)}: ${result.melds.map(m => t(m.kind === 'set' && m.cards.length === 4 ? 'tong.play.resultSecret' : 'tong.play.resultMeld')).join(', ')}`} /></div>
        </div>
      {/each}
    </div>
  {/if}

  {/snippet}
  {#snippet hand()}
  {#if me !== null}
    {#if !view.done}<div class="hand"><CardFan cards={held.cards} spread={0} groups={held.melds} selected={picked} hinted={choosing ? useWith : []} dimmed={choosing ? view.hand.filter(c => !useWith.includes(c)) : []} aceTag={(room.setup as TongItsSetup).aceChips > 0 ? t('tong.play.aceChip', { n: (room.setup as TongItsSetup).aceChips }) : undefined} onpick={toggle} maxW={200} label={t('play.yourHand')} /></div>{/if}
  {/if}
  {/snippet}
  {#snippet tools()}
    <div class="handtools">
      {#if points !== null}<span class="points" class:over={view.done} aria-live="polite">{t('tong.play.pointBadge', { n: points })}</span>{/if}
      <button type="button" class="sort" aria-label={t('tong.play.sortActive', { order: t(sortOrder === 'rank' ? 'tong.play.rankOrder' : 'tong.play.suitOrder') })} aria-pressed={sortOrder === 'suit'} onclick={changeSort}>{t('tong.play.sort')}<span class="sort-caption">{t(sortOrder === 'rank' ? 'tong.play.rankCaption' : 'tong.play.suitCaption')}</span></button>
    </div>
  {/snippet}
  {#snippet actions()}
  {#if me !== null}
    <div class="rail-controls">
    {#if myTurn && view.phase === 'play' && !choosing}
      {#if selectedGroup}<button type="button" class="again" aria-label={t('tong.play.ungroup', { cards: selectedGroup.map(short).join(' ') })} onclick={() => { loose = [...new Set([...loose, ...selectedGroup!])]; picked = []; }}>{t('tong.play.ungroupBtn')}</button>{/if}
    {/if}
    {#if !view.done && loose.length > 0}<button type="button" class="again" onclick={() => { loose = []; picked = []; }}>{t('tong.play.regroup')}</button>{/if}
    {#if myTurn && view.phase === 'draw' && choosing}
      <div class="row">
        <button type="button" class="primary" disabled={!takeOk} onclick={() => takeMeld && takeAndMeld(takeMeld)}>{t('tong.play.meld')}</button>
        <button type="button" class="ghost" onclick={() => { choosing = false; picked = []; }}>{t('tong.play.cancel')}</button>
      </div>
    {:else if myTurn && view.phase === 'draw'}
      <div class="row">
        <button type="button" class="ghost" disabled={!canFight} aria-label={t('tong.play.callDraw')} onclick={() => send({ t: 'fight' })}>{t('tong.play.drawFight')}</button>
        {#if canTakeNow}<button type="button" onclick={tapDiscard} aria-label={t('tong.play.takeDiscard')}>{t('tong.play.take')}</button>{/if}
      </div>
    {:else if myTurn && view.phase === 'play'}
      <div class="row">
        <button type="button" class="ghost" disabled={!canFight} aria-label={t('tong.play.callDraw')} onclick={() => send({ t: 'fight' })}>{t('tong.play.drawFight')}</button>
        {#if meldOk}<button type="button" class="primary" onclick={() => send({ t: 'meld', cards: chosen })}>{t('tong.play.meld')}</button>{/if}
        {#if kind === 'set' && chosen.length === 4 && meldOk}<button type="button" aria-label={t('tong.play.meldSecret')} onclick={() => send({ t: 'meld', cards: chosen, hidden: true })}>{t('tong.play.secretBtn')}</button>{/if}
        <!-- laying off is optional: a card that fits a meld can still be discarded -->
        {#if targets.length > 0}<button type="button" disabled={targets.length !== 1} onclick={() => targets[0] && layoff(targets[0].id)}>{t('tong.play.layOffBtn')}</button>{/if}
        <button type="button" disabled={one === null || view.mustMeld !== null} onclick={() => one !== null && send({ t: 'discard', card: one })}>{t('tong.play.discardBtn')}</button>
      </div>
    {/if}
    </div>
  {/if}
  {/snippet}
  </Table>
</div>

<style>
  .ti { position: relative; display: flex; flex-direction: column; min-height: 0; flex: 1; }
  .status { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 10px; border: 1px solid var(--line); background: var(--bg); font-size: .8rem; }
  .msg { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .status strong { color: var(--accent); }
  .hand { flex: 1; min-height: 0; height: 100%; }
  .rail-controls, .row { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .rail-controls { justify-content: flex-end; }
  .row { flex: 0 1 auto; }
  .row button { min-height: 44px; padding: 5px 10px; font-size: .78rem; }
  .again { min-height: 44px; padding: 4px 8px; font-size: .72rem; }
  .handtools { display: flex; flex-direction: column; align-items: end; gap: 4px; }
  .points { display: grid; place-items: center; width: 64px; height: 64px; padding: 6px; text-align: center; border: 2px solid var(--brass); border-radius: 50%; background: var(--felt-900); color: var(--cream); font-size: .85rem; line-height: 1.1; }
  .status .points { width: 44px; height: 44px; padding: 2px; font-size: .68rem; }
  .points.over { background: var(--brass-soft); color: #1d1608; }
  .sort-caption { display: block; font-size: .65rem; }
  .sort { min-height: 44px; border-radius: 999px; padding: 4px 8px; background: var(--felt-900); color: var(--cream); font-size: .72rem; }
  .mat { position: relative; height: 100%; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, .55fr); gap: 4px; }
  .owner-area { min-height: 0; min-width: 0; }
  .left-owner { grid-column: 1; grid-row: 1; }
  .right-owner { grid-column: 3; grid-row: 1; }
  .owner-area.own { grid-column: 1 / -1; grid-row: 2; background: #001c1633; border-radius: 8px; }
  .piles { grid-column: 2; grid-row: 1; display: flex; align-items: center; justify-content: center; gap: 12px; }
  .pile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .pile > .small { font-size: .65rem; }
  .available::before { content: ''; position: absolute; top: -12px; left: calc(50% - 7px); border: 7px solid transparent; border-top-color: #f3cf70; z-index: 6; pointer-events: none; }
  .stock { position: relative; display: block; width: calc(var(--ps) + 8px); height: calc(var(--ps) * 1.4536 + 8px); padding: 0; min-height: 44px; min-width: 44px; border: 0; background: none; }
  .layer { position: absolute; left: calc(var(--k) * 2px); top: calc(8px - var(--k) * 2px); }
  .count { position: absolute; inset: 6px 0 0 6px; z-index: 5; display: grid; place-items: center; color: #fff1c9; font-family: var(--font-display); font-size: clamp(24px, 4cqh, 42px); text-shadow: 0 2px 3px #000; pointer-events: none; }
  .count::before { content: ''; position: absolute; width: 80%; height: 50%; border-radius: 50%; background: #06241ce8; z-index: -1; }
  .dpile { position: relative; width: calc(var(--ps) + 58px); height: calc(var(--ps) * 1.4536 + 8px); }
  .under { position: absolute; left: calc(var(--k) * 5px); top: 3px; }
  .dtop { position: absolute; left: 10px; top: 0; padding: 0; min-width: 44px; min-height: 44px; border: 0; border-radius: 5px; background: none; }
  .unavailable :global(.card) { filter: brightness(.65); }
  .dtop.on { transform: translateY(-4px); }
  .dcount { position: absolute; bottom: 0; right: 0; z-index: 4; width: 44px; height: 44px; min-height: 44px; padding: 0; border-radius: 50%; color: var(--cream); background: var(--felt-900); border: 1px solid var(--brass); font-size: .75rem; }
  .potbox { position: absolute; z-index: 4; top: 48px; left: 50%; transform: translateX(-50%); display: grid; grid-template-columns: 1fr auto; align-items: center; width: 114px; padding: 8px 6px 4px; border: 2px solid #a97842; border-radius: 7px; background: repeating-linear-gradient(3deg, #79502f 0 3px, #684124 3px 6px); box-shadow: 0 3px 3px #0008; color: #ffe8a4; }
  .potlid { position: absolute; left: -3px; right: -3px; top: -6px; height: 10px; border: 1px solid #c69556; border-radius: 4px; background: #80552e; }
  .potlid::after { content: ''; display: block; width: 40%; height: 3px; margin: 2px auto; background: #21170d; border-radius: 50%; }
  .potwindow { background: #24180f; border: 1px solid #c69556; text-align: center; border-radius: 3px; }
  .potwindow :global(.num) { color: inherit; }
  .potwindow small { font-size: .65rem; }
  .streak { display: inline-flex; align-items: center; gap: 2px; padding-left: 4px; }
  .potbox.hot { border-color: #ff9a78; background: #772f24; box-shadow: 0 0 14px #f3654e88; }
  .potdeals { position: absolute; z-index: 2; right: 12px; top: 104px; color: #efce7a; font-weight: 800; }
  .pilelist { position: absolute; z-index: 25; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(540px, 90%); height: 95%; display: flex; flex-direction: column; padding: 12px; border-radius: 12px; border: 1px solid var(--brass); background: var(--felt-900); color: var(--cream); box-shadow: 0 8px 24px #0008; }
  .pilecards { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); justify-items: center; gap: 0 6px; margin: 4px 0; flex: 1; min-height: 0; grid-auto-rows: minmax(0, 1fr); padding-bottom: calc(var(--result-size) * 1.4536); }
  .pilelist > button { min-height: 44px; }
  .reveal { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); min-height: 0; gap: 4px; }
  .ti.finished :global(.centre > .mat) { display: none; }
  .rv { padding: 6px; border: 1px solid var(--line); border-radius: 10px; }
  .rvhead { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .rvnote { margin: 2px 0; }
  .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .8rem; }
  .card-count { flex: none; color: var(--accent); font-size: .75rem; white-space: nowrap; }

  .rv { min-width: 0; padding: 3px; display: flex; flex-direction: column; }
  .result-hand { flex: 1; min-height: 52px; }
  @container stage (height <= 460px) {
    .handtools { flex-direction: row; align-items: center; }
    .points { width: 44px; height: 44px; font-size: .68rem; padding: 2px; }
    .sort { width: 62px; padding-inline: 2px; }
    .ti :global(.straight .tools) { grid-column: 1; grid-row: 4; align-self: center; }
    .ti :global(.straight .mine) { display: none; }


    .mat { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 4px; }
    .owner-area.own { grid-column: 2; grid-row: 1; }
    .piles { grid-column: 3; gap: 2px; }
    .right-owner { grid-column: 4; }
    .potbox { top: 44px; left: 50%; width: 72px; padding: 2px 3px; font-size: .65rem; }
    .potbox .streak { font-size: .6rem; }
    .potdeals { top: 48px; right: 12px; font-size: .65rem; }
    .potlid { height: 5px; top: -3px; }
    .dpile { width: calc(var(--ps) + 44px); }
    .potwindow small { font-size: .55rem; }

    .rail-controls { gap: 3px; }
    .row button { font-size: .7rem; padding: 4px 6px; }
  }
  /* tall stages (tablets): one player per row, so the revealed cards are large instead of three thin columns */
  @container stage (height > 460px) {
    .reveal { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(3, minmax(0, 1fr)); flex: 1 1 0; gap: 8px; padding: 22px 14px 6px; }
  }
</style>
