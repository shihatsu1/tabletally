<script lang="ts">
  import { pace } from '../../lib/pace';
  import { useFinale } from '../../lib/finale.svelte';
  import { reasoned } from '../../lib/reason';
  import { untrack, tick } from 'svelte';
  import AnimatedNumber from '../../components/AnimatedNumber.svelte';
  import Table from '../../components/Table.svelte';
  import { orientation } from '../../lib/orientation.svelte';
  import { getItem, setItem } from '../../lib/storage';
  import Melds from './Melds.svelte';
  import { session } from '../../lib/session.svelte';
  import { CARD_RATIO, cardMinimum, stageBasis } from '../../lib/card-layout';
  import { selectHandCard, sortLooseCards } from '../../lib/hand-selection';
  import { foreignLayoffs } from '../../lib/table-layout';
  import type { RoomView } from '../../../shared/protocol';
  import type { TongItsSetup } from '../../../games/tong-its';
  import { potContender, potDealsSince } from './pot';
  import { canSapaw, keepsDiscardMeld, meldKind, meldsContaining, type TiMove, type TiView } from '../../../games/tong-its/engine';
  import { RANK_LABELS, bestDeadwood, organize, rankOf, resultArrangement, suitOf, isSecretMeld, concealedSecrets, secretMelds } from '../../../games/tong-its/hand';
  import { t } from '../../lib/i18n.svelte';
  import { callouts, pushBanners } from '../../lib/banners.svelte';
  import CardFan from '../../components/CardFan.svelte';
  import { seatPlacement } from '../../lib/seat-placement';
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
  const finale = useFinale();
  const finished = $derived(view.done && finale?.phase !== 'lastPlay');


  // The pot on the table: one ante from each player for every deal since it was last collected, this deal included.
  // Only while the hand is on: once it is over the room history already holds it (and "Last hand" is an old view).
  const pot = $derived.by(() => {
    if (!room || (view.done && !finale?.pending)) return null;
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
  let fightFlash = $state(false);
  $effect(() => {
    if (!fightDecision) { fightFlash = false; return; }
    fightFlash = true;
    const timer = setTimeout(() => (fightFlash = false), pace.cue);
    return () => clearTimeout(timer);
  });
  const fightDecision = $derived(view.phase === 'fight' && !!view.fight && !view.done);
  let challengeButton: HTMLButtonElement | undefined = $state();
  $effect(() => { if (fightDecision && myTurn) void tick().then(() => challengeButton?.focus()); });
  function respond(challenge: boolean) {
    if (me) {
      const answer = challenge ? 'challenge' : 'fold';
      callouts.tags = { ...callouts.tags, [me]: answer };
      pushBanners([{ text: `${t(`callout.${answer}`)} / ${nameOf(me)}`, tone: challenge ? 'bad' : 'info', reply: answer }]);
    }
    onmove({ t: 'respond', challenge });
  }

  const chosen = $derived(view.hand.filter((c) => picked.includes(c)));
  const top = $derived(view.discards[view.discards.length - 1]);
  const canDraw = $derived(myTurn && view.phase === 'draw' && view.stockCount > 0);
  const canTake = $derived(top !== undefined && meldsContaining(view.hand, top).length > 0);
  /** On your draw, when the top discard makes a meld with your cards: you may take it, and those cards light up. */
  const canTakeNow = $derived(myTurn && view.phase === 'draw' && canTake);
  const useWith = $derived(canTakeNow && top !== undefined ? [...new Set(meldsContaining(view.hand, top).flat())].filter((c) => c !== top) : []);
  let pileOpen = $state(false);
  /** Width a pile row needs at the hand's card floor and strip; wider than the dialog means it scrolls. */
  const pileNeed = $derived.by(() => { const w = cardMinimum(orientation.height, 'hand', stageBasis(orientation)); return Math.ceil(w + Math.max(0, view.discards.length - 1) * w * .24 + 4); });
  function newestInView(node: HTMLElement) { const box = node.parentElement; if (box) box.scrollLeft = box.scrollWidth; }
  const pileSize = $derived(cardMinimum(orientation.height, 'table', stageBasis(orientation)));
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
    if (finale?.pending) return t('play.revealing');
    if (view.done) return t('tong.play.over', { name: nameOf(view.end?.winner ?? '') });
    if (view.phase === 'fight' && view.fight) {
      return myTurn ? '' : t('tong.play.called', { name: nameOf(view.fight.caller) });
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
  // the same seats the table draws (counter-clockwise: the player after me is on my right)
  const edgeOf = $derived(new Map(seatPlacement(view.players, me, true).map(p => [p.id, p.edge])));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (pileOpen = false)} />
<div class="ti" class:finished style="--card-ratio: {CARD_RATIO}">
  {#if pileOpen}
    <div class="pilelist" role="dialog" aria-label={t('tong.play.pileTitle', { n: view.discards.length })}>
      <div class="pilehead"><strong>{t('tong.play.pileTitle', { n: view.discards.length })} <span class="dim small">· {t('tong.play.pileOrder')}</span></strong><button type="button" class="ghost" onclick={() => (pileOpen = false)}>{t('room.closeMenu')}</button></div>
      <!-- the same big, overlapped row as my hand (oldest left, newest right) -->
      <div class="pilefan" style="--floor: {Math.ceil(cardMinimum(orientation.height, 'hand', stageBasis(orientation)) * CARD_RATIO) + 6}px"><div class="pilescroll" use:newestInView style="min-width: {pileNeed}px"><CardFan cards={view.discards} maxW={200} label={t('tong.play.pileTitle', { n: view.discards.length })} /></div></div>
    </div>
  {/if}
  <Table {room} {finished} decision={fightDecision} hideTools={fightDecision && myTurn}>
  {#snippet plaque()}
  <div class="status" class:yourturn={myTurn} aria-live="polite">
    {#if pot}
      <span class="potbox" class:hot={contender !== null} role="img" aria-label={`${t('tong.play.potIs', { n: pot.value, unit: pot.unit, chips: pot.chips })}. ${contender ? t('tong.streak', { name: nameOf(contender) }) : t('tong.noContender')}. ${t('tong.play.potDeals', { n: potDealsSince(room.rounds) + 1 })}`}>
        <img class="pot-art" src="/art/pot.webp" alt="" aria-hidden="true" width="34" height="34" decoding="async" />
        <span class="potwindow"><strong><AnimatedNumber value={pot.value} initial={pot.value - (room.setup as TongItsSetup).potAnte * view.players.length * stake} signed={false} /></strong> <small>{pot.unit}</small></span>
      </span>
    {/if}
    <span class="msg">{#if !view.done && !myTurn && view.phase !== 'fight'}<strong>{nameOf(view.toAct ?? view.turn)}</strong> <span class="phase-hint">{t('play.thinkingSuffix')}</span>{:else if myTurn}<strong>{t('play.yourTurn')}</strong>{#if status}<span class="phase-hint"> · {status}</span>{/if}{:else}{status}{/if}</span>
    <HowToPlay small title={t('play.howTo')} items={RULES.map((k) => t(k))} />
  </div>
  {/snippet}
  {#snippet centre()}

  <div class="mat">
    {#each byOwner as o (o.id)}
      <section class="owner-area melds" class:own={o.id === me} class:left-owner={edgeOf.get(o.id) === 'left'} class:right-owner={edgeOf.get(o.id) === 'right'} aria-label={nameOf(o.id)}>
        <Melds melds={o.melds} blocked={view.drawBlocked.includes(o.id)} {gold} {newest} {canAdd} {layoff} label={m => `${t('tong.play.layoff')}: ${nameOf(o.id)}, ${m.cards.map(short).join(' ')}`} />
      </section>
    {/each}
    <div class="piles" style="--ps: {pileSize}px">
      <!-- the stock is a real stack of face-down cards; on your draw you tap it to draw -->
      {#snippet stack()}
        {#each Array.from({ length: Math.min(view.stockCount, 4) }, (_, k) => k) as k (k)}
          <span class="layer" style="--k: {k}"><PlayingCard card={null} size={pileSize} /></span>
        {/each}
      {/snippet}
      <span class="pile" class:available={canDraw}><span class="cap" aria-hidden="true">{t('tong.play.stock')} <b>{view.stockCount}</b></span>
      {#if canDraw}
        <button type="button" class="stock live" aria-label={`${t('tong.play.drawStock')} (${view.stockCount})`} onclick={() => send({ t: 'draw', from: 'stock' })}>{@render stack()}</button>
      {:else}
        <span class="stock" role="img" aria-label={`${t('tong.play.stock')}: ${view.stockCount}`}>{@render stack()}</span>
      {/if}
      </span>
      <span class="pile" class:available={canTakeNow}><span class="cap" aria-hidden="true">{t('tong.play.discard')} <b>{view.discards.length}</b></span>
        {#if top !== undefined}
          <!-- the discard pile: the top card in front of the last few; tap it to take the card when you can, otherwise to see the whole pile -->
          <span class="dpile">
            {#each view.discards.slice(-3, -1) as c, k (c)}<span class="under" style="--k: {k}"><PlayingCard card={c} size={pileSize} /></span>{/each}
            {#if canTakeNow}
              <button type="button" class="dtop live" class:on={choosing} aria-label={t('tong.play.takeDiscard')} aria-pressed={choosing} onclick={tapDiscard}><PlayingCard card={top} size={pileSize} /></button>
            {:else}
              <button type="button" class="dtop unavailable" aria-label={t('tong.play.seePile', { n: view.discards.length })} onclick={() => (pileOpen = true)}><PlayingCard card={top} size={pileSize} /></button>
            {/if}
          </span>
        {:else}<span class="dpile slot" role="img" aria-label={t('tong.play.discard') + ': 0'}></span>{/if}
      </span>

    </div>
  </div>

  {#if finished && view.hands}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: keyboard users can focus the result region -->
    <div class="reveal" role="region" aria-label={t('tong.play.results')} tabindex="0">
      {#each view.players as id (id)}
        {@const shown = finale?.shown(id) !== false}
        {#if !view.hands[id]}
          <div class="rv"><div class="rvhead"><span class="who">{nameOf(id)}</span></div><p class="rvnote dim small">{shown ? t(view.end?.folded?.includes(id) ? 'tong.play.hiddenHand' : 'tong.play.hiddenToYou') : ''}</p></div>
        {:else}
        {@const cards = view.hands[id]}
        {@const tongitsWinner = view.end?.winner === id && view.end.ending === 'tongits'}
        {@const result = resultArrangement(cards, true)}
        {@const splitSecrets = tongitsWinner ? [] : RANK_LABELS.filter((_, i) => cards.filter((c) => rankOf(c) === i + 1).length === 4 && !result.melds.some((m) => m.kind === 'set' && m.cards.length === 4 && rankOf(m.cards[0]!) === i + 1))}
        <div class="rv">
          <div class="rvhead"><span class="who">{nameOf(id)}</span><span class="card-count">{shown ? t('tong.play.points', { n: result.points }) : '\u00a0'}</span></div>
          {#if splitSecrets.length > 0}<p class="rvnote dim small" aria-hidden={!shown}>{shown ? t('tong.play.resultSplitSecrets', { ranks: splitSecrets.join(', ') }) : '\u00a0'}</p>
          {:else if !tongitsWinner && concealedSecrets(cards) > secretMelds(result)}<p class="rvnote dim small" aria-hidden={!shown}>{shown ? t('tong.play.resultSplitRun') : '\u00a0'}</p>{/if}
          <div class="result-hand"><CardFan cardRole="result" maxW={110} faceDown={!shown} flip={finale?.pending} cards={[...result.melds.flatMap(m => [...m.cards].sort(byRank)), ...result.deadwood]} groups={shown ? result.melds.map(m => m.cards) : []} label={!shown ? nameOf(id) : `${nameOf(id)}: ${result.melds.map(m => t(isSecretMeld(m.kind, m.cards.length) ? 'tong.play.resultSecret' : 'tong.play.resultMeld')).join(', ')}`} /></div>
        </div>
        {/if}
      {/each}
    </div>
  {/if}

  {/snippet}
  {#snippet hand()}
  {#if me !== null}
    {#if !finished}<div class="hand"><CardFan cards={held.cards} spread={0} groups={held.melds} selected={view.done ? [] : picked} hinted={choosing ? useWith : []} dimmed={choosing ? view.hand.filter(c => !useWith.includes(c)) : []} aceTag={(room.setup as TongItsSetup).aceChips > 0 ? t('tong.play.aceChip', { n: (room.setup as TongItsSetup).aceChips }) : undefined} onpick={view.done ? undefined : toggle} maxW={200} label={t('play.yourHand')} /></div>{/if}
  {/if}
  {/snippet}
  {#snippet tools()}
    <div class="handtools">
      {#if points !== null && !view.done}<span class="points" role="img" aria-label={t('tong.play.pointBadge', { n: points })}><small aria-hidden="true">{t('tong.play.handChip')}</small><b aria-hidden="true">{points}</b></span>{/if}
      <button type="button" class="sort" aria-label={t('tong.play.sortActive', { order: t(sortOrder === 'rank' ? 'tong.play.rankOrder' : 'tong.play.suitOrder') })} aria-pressed={sortOrder === 'suit'} onclick={changeSort}>{t('tong.play.sort')}<span class="sort-caption">{t(sortOrder === 'rank' ? 'tong.play.rankCaption' : 'tong.play.suitCaption')}</span></button>
    </div>
  {/snippet}
  {#snippet actions()}
  {#if fightDecision && view.fight}
    <div class="fight-actions">
      {#if myTurn}<span class="fight-text">{t('tong.play.calledShort', { name: nameOf(view.fight.caller) })}{#if fightFlash}<strong class="fight-flash">{t('callout.fight')}</strong>{/if}</span><button type="button" class="stop fold" onclick={() => respond(false)}>{t('tong.play.fold')}</button><button type="button" class="go challenge" bind:this={challengeButton} onclick={() => respond(true)}>{t('tong.play.challenge')}</button>
      {:else}<span class="fight-text">{view.toAct === null ? t('tong.play.waitingReplies') : t('tong.play.waitingAnswer', { name: nameOf(view.toAct) })}{#if fightFlash}<strong class="fight-flash">{t('callout.fight')}</strong>{/if}</span>{/if}
    </div>
  {:else if me !== null}
    <div class="rail-controls">
    {#if myTurn && view.phase === 'play' && !choosing}
      {#if selectedGroup}<button type="button" class="again" aria-label={t('tong.play.ungroup', { cards: selectedGroup.map(short).join(' ') })} onclick={() => { loose = [...new Set([...loose, ...selectedGroup!])]; picked = []; }}>{t('tong.play.ungroupBtn')}</button>{/if}
    {/if}
    {#if !view.done && loose.length > 0}<button type="button" class="again" onclick={() => { loose = []; picked = []; }}>{t('tong.play.regroup')}</button>{/if}
    {#if myTurn && view.phase === 'draw' && choosing}
      <div class="row">
        <button type="button" class="primary" {...reasoned(takeOk ? null : t('reason.pickCards'))} onclick={() => { if (!takeOk || !takeMeld) return; takeAndMeld(takeMeld); }}>{t('tong.play.meld')}</button>
        <button type="button" class="ghost" onclick={() => { choosing = false; picked = []; }}>{t('tong.play.cancel')}</button>
      </div>
    {:else if myTurn && view.phase === 'draw'}
      <!-- Draw / Fight only exists when it can be called (you have shown a meld and nobody laid off onto it); Take only when the top discard makes a meld -->
      {#if canFight || canTakeNow}<div class="row">
        {#if canFight}<button type="button" class="ghost" aria-label={t('tong.play.callDraw')} onclick={() => send({ t: 'fight' })}>{t('tong.play.drawFight')}</button>{/if}
        {#if canTakeNow}<button type="button" onclick={tapDiscard} aria-label={t('tong.play.takeDiscard')}>{t('tong.play.take')}</button>
        <button type="button" class="ghost" aria-label={t('tong.play.seePile', { n: view.discards.length })} onclick={() => (pileOpen = true)}>{t('tong.play.pileBtn')}</button>{/if}
      </div>{/if}
    {:else if myTurn && view.phase === 'play'}
      <div class="row">
        {#if meldOk}<button type="button" class="primary" onclick={() => send({ t: 'meld', cards: chosen })}>{t('tong.play.meld')}</button>{/if}
        {#if kind !== null && isSecretMeld(kind, chosen.length) && meldOk}<button type="button" aria-label={t('tong.play.meldSecret')} onclick={() => send({ t: 'meld', cards: chosen, hidden: true })}>{t('tong.play.secretBtn')}</button>{/if}
        <!-- laying off is optional: a card that fits a meld can still be discarded -->
        {#if targets.length > 0}<button type="button" {...reasoned(targets.length === 1 ? null : t('reason.pickMeld'))} onclick={() => { if (targets.length !== 1) return; layoff(targets[0]!.id); }}>{t('tong.play.layOffBtn')}</button>{/if}
        <button type="button" {...reasoned(view.mustMeld !== null ? t('reason.layMeld') : one === null ? t('reason.pickOne') : null)} onclick={() => { if (one === null || view.mustMeld !== null) return; send({ t: 'discard', card: one }); }}>{t('tong.play.discardBtn')}</button>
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
  .status.yourturn { border-color: var(--brass); background: color-mix(in srgb, var(--brass) 14%, var(--bg)); }
  .hand { flex: 1; min-height: 0; height: 100%; }
  .fight-actions { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .fight-text { position: relative; }
  .fight-flash { position: absolute; inset: 0; background: var(--felt-800); display: block; text-align: center; pointer-events: none; color: #ffdc83; animation: fight-flash var(--pace-cue) ease both; }
  @keyframes fight-flash { 0%, 100% { opacity: 0; } 25%, 75% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .fight-flash { animation: none; } }
  .fight-actions span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fight-actions button { min-height: 44px; min-width: 44px; }
  .rail-controls, .row { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .rail-controls { justify-content: center; }
  .row { flex: 0 1 auto; }
  .row button { min-height: 44px; padding: 5px 10px; font-size: .78rem; }
  .again { min-height: 44px; padding: 4px 8px; font-size: .72rem; }
  .handtools { display: flex; flex-direction: row; align-items: center; gap: 6px; }
  .points { display: grid; place-items: center; align-content: center; min-width: 56px; min-height: 44px; padding: 0 8px; text-align: center; border: 2px solid var(--brass); border-radius: 22px; background: var(--felt-900); color: var(--cream); line-height: 1; }
  .points { row-gap: 1px; }
  .points small { font-size: .6875rem; font-weight: 600; color: var(--cream-dim); }
  .points b { font: 800 1.05rem/1 var(--font-display); color: var(--brass-soft); }
  .sort-caption { display: block; font-size: .65rem; }
  .sort { min-height: 44px; border-radius: 999px; padding: 4px 8px; background: var(--felt-900); color: var(--cream); font-size: .72rem; }
  .mat { position: relative; height: 100%; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, .55fr); gap: 4px; }
  .owner-area { min-height: 0; min-width: 0; }
  .left-owner { grid-column: 1; grid-row: 1; }
  .right-owner { grid-column: 3; grid-row: 1; }
  .owner-area.own { grid-column: 1 / -1; grid-row: 2; border-radius: 8px; }
  .owner-area.own:has(:global(.meld)) { background: #001c1633; }
  .piles { grid-column: 2; grid-row: 1; display: flex; align-items: center; justify-content: center; gap: 12px; }
  .pile { position: relative; display: flex; flex: none; flex-direction: column; align-items: center; gap: 2px; }
  /* a pile you can act on glows in brass; nothing is drawn over the cards or past the rim */
  .available > :global(.stock), .available .dtop { filter: drop-shadow(0 0 5px #f3cf70); }
  .pile { flex-direction: column-reverse; gap: 1px; }
  .dpile { flex: none; }
  .cap { font: 600 .72rem/1 var(--font-ui); color: var(--cream); white-space: nowrap; }
  .cap b { font-weight: 800; }
  .stock { position: relative; display: block; width: calc(var(--ps) + 8px); height: calc(var(--ps) * var(--card-ratio) + 8px); padding: 0; min-height: 44px; min-width: 44px; border: 0; background: none; }
  .layer { position: absolute; left: calc(var(--k) * 2px); top: calc(8px - var(--k) * 2px); }
  .dpile { position: relative; width: calc(var(--ps) + 14px); height: calc(var(--ps) * var(--card-ratio) + 8px); }
  .under { position: absolute; left: calc(var(--k) * 5px); top: 5px; }
  /* an empty discard pile is an empty slot (dashed), the size and place of a real card so the caption lines up with the stock */
  .dpile.slot::after { content: ''; position: absolute; left: 10px; top: 2px; width: var(--ps); height: calc(var(--ps) * var(--card-ratio)); box-sizing: border-box; border: 2px dashed color-mix(in srgb, var(--cream) 45%, transparent); border-radius: calc(var(--ps) * .08); }
  .dtop { position: absolute; left: 10px; top: 2px; padding: 0; min-width: 44px; min-height: 44px; border: 0; border-radius: 5px; background: none; }
  .unavailable :global(.card) { filter: brightness(.65); }
  .dtop.on { transform: translateY(-4px); }
  .potbox { flex: none; display: inline-flex; align-items: center; gap: 4px; color: #ffe8a4; font-size: .72rem; line-height: 1.2; }
  .pot-art { width: clamp(30px, 9cqh, 34px); height: clamp(30px, 9cqh, 34px); flex: none; object-fit: contain; pointer-events: none; user-select: none; }
  .potwindow { text-align: center; }
  .potwindow :global(.num) { color: inherit; }
  .potwindow small { font-size: .6rem; }
  @container (width < 120px) { .status .msg { display: none; } }
  .pilelist { position: absolute; z-index: 25; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(86%, 980px); display: flex; flex-direction: column; align-items: stretch; gap: 2px; padding: 10px 12px; border-radius: 12px; border: 1px solid var(--brass); background: var(--felt-900); color: var(--cream); box-shadow: 0 8px 24px #0008; }
  .pilelist p { margin: 0; }
  .pilehead { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .pilehead strong { min-width: 0; }
  .pilefan { flex: none; height: max(var(--hand, 150px), var(--floor)); position: relative; overflow-x: auto; overflow-y: hidden; }
  .pilescroll { height: 100%; position: relative; }
  .pilelist button { min-height: 44px; flex: none; }
  .reveal { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); min-height: 0; gap: 4px; }
  .ti.finished :global(.centre > .mat) { display: none; }
  .rv { padding: 6px; border: 1px solid var(--line); border-radius: 10px; }
  .rvhead { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 8px; }
  .rvhead .who { flex: 1 1 100%; }
  .rvnote { margin: 2px 0; }
  .who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .8rem; }
  .card-count { flex: none; color: var(--accent); font-size: .75rem; white-space: nowrap; }

  .rv { min-width: 0; padding: 3px; display: flex; flex-direction: column; }
  .result-hand { flex: 1; min-height: 52px; }
  @container stage (height <= 460px) {
    .sort { min-width: 44px; padding-inline: 8px; }


    .mat { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 4px; }
    .owner-area.own { grid-column: 2; grid-row: 1; }
    .piles { grid-column: 3; gap: 2px; }
    .right-owner { grid-column: 4; }
    .dpile { width: calc(var(--ps) + 14px); }

    .rail-controls { gap: 3px; }
    .row button { font-size: .7rem; padding: 4px 6px; }
  }
  @container stage (height <= 400px) {
    .stock { height: calc(var(--ps) * var(--card-ratio)); }
    .layer { top: 0; left: calc(var(--k) * 2px); }
    .dpile { height: calc(var(--ps) * var(--card-ratio)); }
    .under { top: 0; }
    .dtop { top: 0; }
    .dpile.slot::after { top: 0; }
    .piles { gap: 6px; }
  }
  /* tall stages (tablets): one player per row, so the revealed cards are large instead of three thin columns */
  @container stage (height > 460px) {
    .reveal { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(3, minmax(0, 1fr)); flex: 1 1 0; gap: 8px; padding: 22px 14px 6px; }
  }
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    :global(.stage:not([data-large])) .ti:not(.finished) .mat { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, .6fr); }
    :global(.stage:not([data-large])) .ti:not(.finished) .left-owner { grid-column: 1; grid-row: 1; }
    :global(.stage:not([data-large])) .ti:not(.finished) .right-owner { grid-column: 3; grid-row: 1; }
    /* my melds get the whole row under the piles, so they sit in one row instead of piling up in a corner */
    :global(.stage:not([data-large])) .ti:not(.finished) .owner-area.own { grid-column: 1 / -1; grid-row: 2; }
    :global(.stage:not([data-large])) .ti:not(.finished) .piles { grid-column: 2; grid-row: 1; }
  }
</style>
