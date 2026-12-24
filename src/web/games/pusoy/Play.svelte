<script lang="ts">
  import { useFinale } from '../../lib/finale.svelte';
  import { CARD_RATIO, cardMinimum, stageBasis } from '../../lib/card-layout';
  import { reasoned } from '../../lib/reason';
  import { tick } from 'svelte';
  import Table from '../../components/Table.svelte';
  import type { RoomView } from '../../../shared/protocol';
  import { orientation, toStage } from '../../lib/orientation.svelte';
  import { arrangementProblem, eval3, eval5, middleCoversFront, royaltiesOf, type Arrangement, type PsMove, type PsView } from '../../../games/pusoy/engine';
  import PlayingCard from '../../components/PlayingCard.svelte';
  import { pairFor, type PusoySetup, type RoyaltyKey } from '../../../games/pusoy';
  import { fmt } from '../../lib/format';
  import { t } from '../../lib/i18n.svelte';
  import { getItem, setItem } from '../../lib/storage';
  import CardFan from '../../components/CardFan.svelte';
  import HeldRows from '../../components/HeldRows.svelte';
  import HowToPlay from '../../components/HowToPlay.svelte';
  import Icon from '../../components/Icon.svelte';

  interface Props {
    room: RoomView;
    view: PsView;
    /** The hand's stake, so the reveal can show points in the table's unit. */
    stake?: number;
    nameOf: (id: string) => string;
    onmove: (move: PsMove) => void;
  }
  let { room, view, stake = 1, nameOf, onmove }: Props = $props();
  const finale = useFinale();
  const finished = $derived(view.done && finale?.phase !== 'lastPlay');


  type Row = 'front' | 'middle' | 'back';
  // Held like a hand of cards: the top row (3) at the back, the bottom row (5) in front.
  const ROWS: Row[] = ['front', 'middle', 'back'];
  const SPAN: Record<Row, [number, number]> = { front: [0, 3], middle: [3, 8], back: [8, 13] };
  const KINDS = ['high', 'pair', 'twoPair', 'trips', 'straight', 'flush', 'fullHouse', 'quads', 'straightFlush'];

  /** All 13 cards, always in the hand: slots 0-2 are the top row, 3-7 the middle, 8-12 the bottom. */
  let layout = $state<number[]>([]);
  let sel = $state<number | null>(null);
  const RULES = ['pusoy.play.rule.layout', 'pusoy.play.rule.swap', 'pusoy.play.rule.swapRows', 'pusoy.play.rule.order', 'pusoy.play.rule.ranks', 'pusoy.play.rule.secret'];
  /** The order warning only appears once you have started rearranging (a fresh deal is never in order). */
  let touched = $state(false);

  // The layout survives a refresh, but only for the hand now being played (one key, overwritten on each deal).
  const STORE = 'tt.pusoy.layout';
  const shuffled = (hand: readonly number[]): number[] => {
    const a = [...hand];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j] as number, a[i] as number];
    }
    return a;
  };
  function restore(hand: readonly number[]): number[] | null {
    try {
      const raw = JSON.parse(getItem(STORE) ?? 'null') as { hand?: string; layout?: unknown } | null;
      const saved = raw?.layout;
      return raw?.hand === hand.join(',') && Array.isArray(saved) && saved.length === 13 && hand.every((c) => (saved as number[]).includes(c)) ? (saved as number[]) : null;
    } catch {
      return null;
    }
  }
  const save = (hand: readonly number[], next: readonly number[]): void => setItem(STORE, JSON.stringify({ hand: hand.join(','), layout: next }));

  // A new deal arrives already held in a 3-5-5 split, in no particular order, like picking up your cards.
  let dealt = '';
  $effect(() => {
    const key = view.hand.join(',');
    if (key !== dealt && view.hand.length === 13) {
      dealt = key;
      const saved = restore(view.hand);
      layout = saved ?? shuffled(view.hand);
      if (!saved) save(view.hand, layout);
      sel = null;
      touched = false;
    }
  });

  const rows = $derived<Record<Row, number[]>>({
    front: layout.slice(...SPAN.front),
    middle: layout.slice(...SPAN.middle),
    back: layout.slice(...SPAN.back),
  });
  const problem = $derived(layout.length === 13 ? arrangementProblem(rows as Arrangement, view.hand) : 'sizes');
  const kindOf = (a: Record<Row, readonly number[]>, row: Row): string => {
    const e = row === 'front' ? eval3(a.front as number[]) : eval5(a[row] as number[]);
    return t(`pusoy.play.hand.${KINDS[e.cat]}`);
  };
  /** Once you start moving cards, each row says whether it stands in a legal place: ✓ or ✗ (the row below must be at least as strong). */
  const markOf = (a: Record<Row, readonly number[]>, row: Row): string => {
    if (!touched || a.back.length !== 5 || a.middle.length !== 5 || a.front.length !== 3) return '';
    const [b, m, f] = [eval5(a.back as number[]), eval5(a.middle as number[]), eval3(a.front as number[])];
    const fine = row === 'back' ? b.key >= m.key : row === 'middle' ? b.key >= m.key && middleCoversFront(m, f) : middleCoversFront(m, f);
    return fine ? '✓ ' : '✗ ';
  };
  const labelsOf = (a: Record<Row, readonly number[]>): string[] => ROWS.map((r) => `${markOf(a, r)}${t(`pusoy.play.row.${r}`)} · ${kindOf(a, r)}`);

  function animateRearrangement(update: () => void) {
    const before = new Map([...document.querySelectorAll<HTMLElement>('.ps [data-held-card]')].map(el => [el.dataset.heldCard, toStage(el.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth)]));
    update();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void tick().then(() => {
      for (const el of document.querySelectorAll<HTMLElement>('.ps [data-held-card]')) {
        const old = before.get(el.dataset.heldCard);
        if (!old) continue;
        const now = toStage(el.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth);
        if (old.left !== now.left || old.top !== now.top) el.animate([{ transform: `translate(${old.left - now.left}px, ${old.top - now.top}px)` }, { transform: 'translate(0, 0)' }], { duration: 300, easing: 'ease-out' });
      }
    });
  }
  function pick(card: number) {
    const i = layout.indexOf(card);
    if (i < 0) return;
    if (sel === null) sel = card;
    else if (sel === card) sel = null;
    else {
      const j = layout.indexOf(sel);
      const next = [...layout];
      [next[i], next[j]] = [next[j] as number, next[i] as number];
      animateRearrangement(() => (layout = next));
      sel = null;
      touched = true;
      save(view.hand, next);
    }
  }
  /** Move the whole middle row to the bottom and the bottom row to the middle (both hold 5 cards). */
  function swapRows() {
    if (layout.length !== 13) return;
    const next = [...rows.front, ...rows.back, ...rows.middle];
    animateRearrangement(() => (layout = next));
    sel = null;
    touched = true;
    save(view.hand, next);
  }
  function confirm() {
    if (problem !== null) return;
    onmove({ t: 'set', back: rows.back, middle: rows.middle, front: rows.front });
  }
  const waiting = $derived(view.waiting.filter((id) => id !== view.you));
  const settled = $derived(view.mine !== null || view.myNatural !== null);
  const revealing = $derived(finished && view.reveal !== undefined && view.reveal !== null);
  const active = $derived(finale?.step?.kind === 'row' || finale?.step?.kind === 'marks' ? finale.step.row : null);
  const order = $derived(view.you ? [view.you, ...view.players.filter((id) => id !== view.you)] : view.players);
  const MARK: Record<number, string> = { 1: '✓', [-1]: '✗', 0: '=' };
  const markName: Record<number, string> = { 1: 'pusoy.play.rowWon', [-1]: 'pusoy.play.rowLost', 0: 'pusoy.play.rowTie' };
  const resultWidth = $derived(Math.max(cardMinimum(orientation.height, 'result', stageBasis(orientation)), Math.min(100, (orientation.height - 150) / 6)));
  const resultAmount = (id: string) => finale?.pending || !view.outcome ? undefined : (view.outcome.units[id] ?? 0) * stake;
  function rowMark(id: string, k: number): number | undefined {
    const outcome = view.outcome;
    if (!outcome || !view.you) return undefined;
    if (id !== view.you) {
      const pair = pairFor(outcome, id, view.you);
      return pair?.how === 'rows' ? pair.rows[k] : undefined;
    }
    const rows = view.players.filter(other => other !== id)
      .map(other => pairFor(outcome, id, other))
      .filter(pair => pair?.how === 'rows');
    return rows.length ? Math.sign(rows.reduce((sum, pair) => sum + (pair?.rows[k] ?? 0), 0)) : undefined;
  }
  function royalty(arrangement: Arrangement, row: Row): number {
    if (!view.royalties) return 0;
    const kind = royaltiesOf(arrangement)[row];
    return kind ? (room.setup as PusoySetup).royalty[`${row}.${kind}` as RoyaltyKey] ?? 0 : 0;
  }
</script>

{#snippet legend()}
  <p class="legend" aria-live="polite">{active !== null ? t('pusoy.play.comparing', { row: t(`pusoy.play.row.${active}`) }) : ''}</p>
{/snippet}
{#snippet help(corner: boolean)}
  <span class="help-slot" class:corner><HowToPlay title={t('pusoy.play.rulesTitle')} items={RULES.map((k) => t(k))} /></span>
{/snippet}
<!-- The help button sits in a row of its own controls while your hand is on screen, so it never covers the row labels. -->
<div class="ps" style="--card-ratio: {CARD_RATIO}; --result-card-height: {resultWidth * CARD_RATIO}px; --row-peek: {resultWidth * .63}px">
  <Table {room} finished={revealing} expandedHand={!revealing} {resultAmount} after={revealing && active !== null ? legend : undefined}>
    {#snippet plaque()}
      <div class="status">
        {@render help(false)}
        {#if finale?.pending}<p class="dim small">{t('play.revealing')}</p>
        {:else if settled && !view.done}<p class="dim small">{view.myNatural ? t('pusoy.play.declared', { name: t(`pusoy.n.${view.myNatural}`) }) : t('pusoy.play.setDone')}</p>{/if}
        {#if !view.done && waiting.length > 0}<p class="dim small" title={t('pusoy.play.waiting', { names: waiting.map(nameOf).join(', ') })}>{t('pusoy.play.waitingN', { n: waiting.length })}</p>{/if}
        {#if !view.done && touched && problem === 'order' && !settled}<span class="warn" role="alert" aria-label={t('pusoy.play.order')} title={t('pusoy.play.order')}><Icon name="alert" size={18} /></span>{/if}
      </div>
    {/snippet}
    {#snippet centre()}
  {#if revealing && view.reveal}
    <div class="reveal" class:stack={order.length <= 2} style="--players: {order.length}">
      {#each order as id (id)}
        {@const r = view.reveal[id]}
        {@const pr = view.you && id !== view.you && view.outcome ? pairFor(view.outcome, view.you, id) : null}
        {@const units = view.outcome?.units[id] ?? 0}
        <div class="player" class:me={id === view.you} data-animation-reveal={id}>
          <div class="phead">
            <strong class="pn">{id === view.you ? t('room.you') : nameOf(id)}</strong>
            {#if pr && !finale?.pending}<span class="vs dim">{t('pusoy.play.vsYou', { n: fmt(pr.units * stake) })}</span>{/if}
            {#if !finale?.pending}<b class="num total" class:pos={units > 0} class:neg={units < 0}>{fmt(units * stake)}</b>{/if}
          </div>
          {#if r?.natural}
            <span class="nat">{finale?.shown(id) !== false ? t('pusoy.play.natural', { name: t(`pusoy.n.${r.natural}`) }) : t('card.back')}</span>
          {:else if r?.arrangement}
            {@const arr = r.arrangement}
            <div class="rows3">
              {#each ROWS as row, k (row)}
                {@const shown = finale?.shown(id, row) !== false}
                {@const compared = finale?.compared(row) !== false && shown}
                <div class="cell" class:active={active === row && shown} style="--k: {k}">
                  <span class="mk" class:w={compared && pr?.how === 'rows' && pr.rows[k] === 1} class:l={compared && pr?.how === 'rows' && pr.rows[k] === -1}>
                    {#if compared && pr?.how === 'rows'}
                      <!-- marks are from your side: ✓ your row beat theirs -->
                      <span aria-hidden="true">{MARK[pr.rows[k] ?? 0]}</span><span class="sr-only">{t(markName[pr.rows[k] ?? 0] ?? '')}</span>
                    {/if}
                    {shown ? kindOf(arr, row) : t(`pusoy.play.row.${row}`)}
                  </span>
                  <div class="mini"><CardFan cards={arr[row]} faceDown={!shown} flip={finale?.pending} cardRole="result" maxW={100} label={`${nameOf(id)}: ${t(`pusoy.play.row.${row}`)}`} /></div>
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
    {/snippet}
    {#snippet seatReveal(id)}
      {@const r = view.reveal?.[id]}
      {#if r?.natural}
        <div class="seat-result nat" data-animation-reveal={id}>
          {finale?.shown(id) !== false ? t('pusoy.play.natural', { name: t(`pusoy.n.${r.natural}`) }) : t('card.back')}
        </div>
      {:else if r?.arrangement}
        {@const arr = r.arrangement}
        <div class="seat-result seat-stack" data-animation-reveal={id} role="group" aria-label={nameOf(id)}
          style="--row-width: {resultWidth * 2.36}px; --card-overlap: {-resultWidth * .66}px">
          {#each ROWS as row, k (row)}
            {@const shown = finale?.shown(id, row) !== false}
            {@const compared = finale?.compared(row) !== false && shown}
            {@const mark = compared ? rowMark(id, k) : undefined}
            {@const bonus = compared ? royalty(arr, row) : 0}
            <div class="seat-row" class:active={active === row}>
              <div class="seat-cards" role="group" aria-label={t(`pusoy.play.row.${row}`)}>
                {#each arr[row] as card (card)}
                  <PlayingCard card={shown ? card : null} size={resultWidth} flip={finale?.pending} />
                {/each}
              </div>
              <div class="row-note">
                {#if mark !== undefined}<b class:pos={mark > 0} class:neg={mark < 0} aria-label={t(markName[mark]!)}>{MARK[mark]}</b>{/if}
                {#if active === row && compared}<span>{t(`pusoy.play.row.${row}`)} · {kindOf(arr, row)}</span>{/if}
                {#if bonus}<span title={t('pusoy.royaltyLine', { names: kindOf(arr, row) })} aria-label={t('pusoy.play.rowRoyalty', { n: bonus })}>★{bonus}</span>{/if}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    {/snippet}
    {#snippet hand()}
      {#if !revealing}
        {#if settled && view.mine}
          {@const mine = view.mine as Arrangement}
          <div class="hand"><HeldRows maxW={orientation.height >= 700 ? orientation.height * .25 / CARD_RATIO : undefined} rows={[mine.front, mine.middle, mine.back]} labels={labelsOf(mine)} label={t('play.yourHand')} /></div>
        {:else if !settled && view.you !== null && layout.length === 13}
          <div class="hand"><HeldRows maxW={orientation.height >= 700 ? orientation.height * .25 / CARD_RATIO : undefined} rows={[rows.front, rows.middle, rows.back]} labels={labelsOf(rows)} selected={sel} onpick={pick} bad={touched && problem === 'order'} label={t('play.yourHand')} /></div>
        {/if}
      {/if}
    {/snippet}
    {#snippet actions()}
      {#if !view.done && !revealing && !settled && view.you !== null && layout.length === 13}
        <div class="acts" class:has-natural={view.eligible.length > 0}>
          {#each view.eligible as key (key)}<button type="button" class="nat-btn" onclick={() => onmove({ t: 'natural', key })}>{t('pusoy.play.declare', { name: t(`pusoy.n.${key}`), n: view.naturalValues[key] ?? 0 })}</button>{/each}
          <button type="button" class="go" {...reasoned(problem === null ? null : t(problem === 'order' ? 'pusoy.play.order' : 'reason.placeCards'))} onclick={confirm}>{t('pusoy.play.confirm')}</button>
          <button type="button" class="swap-tool" onclick={swapRows}>{t('pusoy.play.swapRows')}</button>
        </div>
      {/if}
    {/snippet}
  </Table>
</div>

<style>
  .swap-tool { min-height: 44px; border-radius: 999px; }
  .ps { position: relative; display: flex; flex-direction: column; gap: 6px; min-height: 0; flex: 1 1 auto; max-height: 100%; }
  .help-slot { flex: none; display: grid; place-items: center; }
  .help-slot.corner { position: absolute; right: 0; top: -4px; z-index: 6; }
  .status { flex: none; display: flex; align-items: center; gap: 6px; }
  .status .small { flex: 1; }
  .hand { flex: 1 1 0; padding-right: 2px; }
  .nat-btn { width: 100%; }
  .acts { flex: 1 1 auto; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; min-width: 0; }
  .acts.has-natural .nat-btn { flex: 1 0 100%; }
  .acts button { flex: 1 1 0; min-width: 44px; min-height: 44px; padding: 6px 8px; line-height: 1.15; font-size: .8125rem; white-space: normal; overflow-wrap: anywhere; }
  /* wrong row order: one red mark instead of a sentence (the rows are outlined and the full rule is its tooltip and the ? help) */
  .warn { flex: none; display: inline-grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: #9f232b; color: #fff; animation: warn-shake var(--pace-rearrange) ease-out; }
  @keyframes warn-shake { 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
  @media (prefers-reduced-motion: reduce) { .warn { animation: none; } }
  .small { margin: 0; font-size: .78rem; text-align: center; }
  .reveal { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: 5px; overflow: hidden; }
  .player { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; padding: 4px 6px; border: 1px solid var(--line); border-radius: 10px; }
  .player.me { border-color: var(--brass); background: color-mix(in srgb, var(--brass) 8%, transparent); }
  .phead { display: flex; align-items: baseline; gap: 8px; font-size: .8rem; line-height: 1.15; }
  .pn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .vs { font-size: .72rem; }
  .rows3 { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-evenly; gap: 2px; isolation: isolate; }
  /* the showdown, one row at a time for everyone: a row stays hidden until its turn, then is lit while it is compared */
  .cell.active { background: color-mix(in srgb, var(--brass) 18%, transparent); box-shadow: 0 0 0 2px var(--brass); border-radius: 8px; }
  .mk > span[aria-hidden] { display: inline-block; animation: mark-pop var(--pace-rearrange) var(--ease) both;  }
  @keyframes mark-pop { from { transform: scale(1.8); opacity: 0; } to { transform: none; opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .mk > span[aria-hidden] { animation: none; } }
  .cell { display: flex; flex-direction: column; align-items: stretch; min-height: 0; min-width: 0; position: relative; z-index: var(--k); }
  /* the hand name sits on its own line above the cards and wraps instead of clipping */
  .mk { flex: none; width: auto; padding-inline: 6px; font-size: .72rem; line-height: 1.15; color: var(--text-dim); white-space: normal; overflow-wrap: anywhere; }
  .mk.w { color: var(--pos); }
  .mk.l { color: var(--neg); }
  .mk > span[aria-hidden] { font-weight: 800; width: 1em; text-align: center; margin-right: 3px; }
  /* the fan fills whatever height is left in the box, so the cards always stay inside it */
  :global(.stage[data-large]) .reveal { overflow: visible; grid-template-rows: auto; }
  :global(.stage[data-large]) .ps { max-height: none; }
  :global(.stage[data-large]) .player { min-height: max-content; }
  :global(.stage[data-large]) .rows3 { flex: none; }
  /* two players, upright phone: front, middle and back stack as three wide rows with bigger cards */
  @container stage (aspect-ratio <= 1) {
    .reveal.stack .rows3 { grid-template-columns: minmax(0, 1fr); grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 3px; }
    .reveal.stack .cell { flex-direction: row; align-items: center; gap: 8px; }
    .reveal.stack .mk { flex: none; width: 5.6rem; }
    .reveal.stack .mini { align-self: stretch; }
  }
  .mini { flex: none; height: calc(clamp(30px, 8cqh, 56px) * var(--card-ratio) + 2px); min-width: 0; position: relative; }
  .mini > :global(.fan) { position: absolute; inset: 0; min-height: 0; }
  .nat { color: var(--brass-soft, var(--brass)); font-size: .85rem; }
  .hand { min-height: 0; height: 100%; }
  .status { min-height: 44px; background: var(--bg); border-radius: 10px; }
  .reveal { display: grid; grid-template-columns: repeat(var(--players), minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr); }
  @container stage (height <= 460px) { .player { padding: 3px; } .vs { display: none; } }
  .reveal.stack { grid-template-rows: minmax(0, 1fr); }
  :global(.stage[data-large]) .reveal, :global(.stage[data-large]) .reveal.stack { grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); grid-template-rows: auto; flex: none; }
  :global(.stage[data-large]) .player { min-height: max-content; }
  /* the line can sit above the felt, so it carries its own dark backing */
  .legend { margin: 0; padding: 0 12px; min-height: 44px; display: grid; place-items: center; border-radius: 999px; background: var(--felt-900); color: var(--cream); font-size: .85rem; }
  /* tall stages (tablets): the row name goes above its cards, and the cards take the height that is free */
  @container stage (height > 460px) {
    .reveal { padding: 10px 8px 6px; }
    .player { display: flex; flex-direction: column; min-height: 0; }
    /* tall stages: three equal rows that share the height; each row's card box takes what its label leaves (a card box with height:auto collapses to nothing) */
    .rows3 { display: grid; grid-template-rows: repeat(3, minmax(0, 1fr)); justify-content: stretch; gap: 8px; }
    .cell { flex-direction: column; align-items: stretch; justify-content: flex-end; min-height: 0; }
    .mk { width: auto; }
    /* a row's cards are at most 100 px wide (145 px tall): the card box is that tall, so the hand name sits right above its cards */
    .mini { flex: 0 1 150px; height: 150px; min-height: 40px; }
  }
  .seat-result { min-width: 0; }
  .seat-stack { display: grid; grid-template-rows: repeat(2, var(--row-peek)) var(--result-card-height); }
  .seat-row { display: grid; grid-template-columns: var(--row-width) minmax(0, 1fr); gap: 4px; }
  .seat-cards { display: flex; align-items: flex-start; }
  .seat-cards > :global(.card + .card) { margin-inline-start: var(--card-overlap); }
  .seat-row.active .seat-cards > :global(.card) { outline: 1px solid var(--brass-soft); outline-offset: -1px; }
  .row-note {
    position: relative; z-index: 1; display: flex; gap: 3px; align-items: flex-start;
    color: var(--cream); font-size: clamp(.68rem, calc(var(--result-card-height) * .17), 1.05rem); line-height: 1; overflow-wrap: anywhere;
  }
  .seat-row.active .row-note { color: var(--brass-soft); }
  /* the same query that seats the players (Table.svelte), so the list and the seats never both show */
  @container stage (width >= 560px) or (aspect-ratio > 1) {
    :global(.stage:not([data-large]) .seated-result) .reveal { display: none; }
  }
</style>
