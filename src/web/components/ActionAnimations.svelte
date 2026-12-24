<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { cardBackSvg, cardFaceSvg } from '../lib/card-art';
  import { cardMinimum, CARD_RATIO, stageBasis } from '../lib/card-layout';
  import { orientation, toStage } from '../lib/orientation.svelte';
  import { dealMovements, movements, payoutMovements, type Movement } from '../lib/action-animations';
  import { finale, type FinaleUpdate as Update } from '../lib/finale.svelte';
  import { pace } from '../lib/pace';
  import type { PkView } from '../../games/poker/engine';
  import { t } from '../lib/i18n.svelte';

  let root: HTMLDivElement;
  let active = true;
  let sequence = 0;
  let queue = 0;
  const hidden = new Map<HTMLElement, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const effects = new Set<Animation>();
  function later(fn: () => void, ms: number) {
    const timer = setTimeout(() => { timers.delete(timer); fn(); }, ms);
    timers.add(timer);
  }
  function conceal(el: HTMLElement): () => void {
    const generation = sequence;
    hidden.set(el, (hidden.get(el) ?? 0) + 1);
    el.classList.add('animation-arriving');
    return () => {
      if (generation !== sequence) return;
      const remaining = (hidden.get(el) ?? 1) - 1;
      if (remaining <= 0) { hidden.delete(el); el.classList.remove('animation-arriving'); }
      else hidden.set(el, remaining);
    };
  }
  function destination(m: Movement): Element | null {
    const viewer = finale.update?.after.view as { you?: string } | undefined;
    const container = find(m.to) ?? (m.deal && m.to === 'hand' && viewer?.you ? find(`seat:${viewer.you}`) : null);
    if (!container) return null;
    if (m.card == null) return container.querySelector('[data-animation-card]') ?? container;
    return container.querySelector(`[data-animation-card="${m.card}"]`) ?? container;
  }
  const selectors: Record<string, string> = {
    stock: '.ti .stock, .pk .board, .pd .mat, .ps',
    discard: '.ti .dpile, .ti .piles',
    hand: '.ti .hand, .pd .hand, .ps .hand, .pk .hole',
    melds: '.ti .melds', played: '.pd .mat', board: '.pk .board',
    pot: '.potbox, .pk .pot, .pd .mat, .ps .reveal',
    reveal: '.ps .reveal, .ti .reveal, .pd .reveal',
  };
  function find(name: string): Element | null {
    if (name.startsWith('meld:')) return [...document.querySelectorAll('[data-animation-meld]')].find(el => el.getAttribute('data-animation-meld') === name.slice(5)) ?? null;
    if (name.startsWith('seat:')) return [...document.querySelectorAll('[data-animation-seat]')].find(el => el.getAttribute('data-animation-seat') === name.slice(5)) ?? null;
    if (name.startsWith('reveal:')) return [...document.querySelectorAll('[data-animation-reveal]')].find(el => el.getAttribute('data-animation-reveal') === name.slice(7)) ?? null;
    return document.querySelector(selectors[name] ?? '');
  }
  const isReveal = (to: string) => to === 'reveal' || to.startsWith('reveal:');
  function center(el: Element | null): { x: number; y: number } | null {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return toStage({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, orientation.rotated, orientation.viewportWidth);
  }
  function fly(m: Movement, from: {x: number; y: number}, to: {x: number; y: number}, delay: number, target: Element) {
    if (!root || !active) return;
    if (m.action) {
      const node = document.createElement('span');
      node.className = 'action-cue';
      node.textContent = t(`poker.${m.action === 'allin' ? 'allinBtn' : m.action === 'call' ? 'actionCall' : m.action}`);
      root.append(node);
      // just below the seat, so the player's name and chips stay readable while the action shows
      const rect = toStage(target.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth);
      const below = rect.top + rect.height + 15;
      const anim = node.animate([
        { transform: `translate(${to.x}px, ${below}px) translate(-50%, -50%) scale(.8)`, opacity: 0 },
        { opacity: 1, offset: .2 },
        { transform: `translate(${to.x}px, ${below + 6}px) translate(-50%, -50%) scale(1)`, opacity: 0 },
      ], { duration: pace.cue, delay, fill: 'both', easing: 'ease-out' });
      effects.add(anim);
      void anim.finished.catch(() => undefined).then(() => { effects.delete(anim); node.remove(); });
      return;
    }
    if (m.pulse) {
      const pulse = find(m.to)?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: pace.play, delay });
      if (pulse) { effects.add(pulse); void pulse.finished.catch(() => undefined).then(() => effects.delete(pulse)); }
      return;
    }
    const node = document.createElement('span');
    const coin = m.coin !== undefined;
    node.className = coin ? 'moving-coin' : 'moving-card';
    if (coin) node.textContent = String(m.coin);
    else {
      const role = m.to === 'hand' || m.to.startsWith('seat:') ? 'hand' : isReveal(m.to) || m.to === 'melds' ? 'result' : 'table';
      const width = toStage(target.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth).width;
      node.style.width = `${target.hasAttribute('data-animation-card') ? width : cardMinimum(orientation.height, role, stageBasis(orientation))}px`;
      node.style.height = `${parseFloat(node.style.width) * CARD_RATIO}px`;
    }
    // Cards turned over at a showdown or on the board travel face-down and flip half-way.
    const draw = m.from === 'stock' && m.to === 'hand' && !m.deal;
    const flip = !coin && m.card != null && (draw || m.deal || m.to === 'board' || isReveal(m.to));
    const svg = (art: string) => {
      const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 134" width="100%" height="100%">${art}</svg>`;
      return document.importNode(new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement, true);
    };
    if (!coin) node.append(svg(m.card != null && !flip ? cardFaceSvg(m.card % 13 + 1, Math.floor(m.card / 13)) : cardBackSvg()));
    root.append(node);
    const release = !coin && m.card != null && target instanceof HTMLElement && target.hasAttribute('data-animation-card') ? conceal(target) : () => {};
    const duration = m.deal ? pace.deal : draw ? pace.draw : coin ? pace.coin : flip ? pace.flip : pace.play;
    const peakOpacity = m.from.startsWith('seat:') && !coin ? .65 : 1;
    if (m.to.startsWith('seat:') && !coin) {
      const rect = toStage(target.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth);
      const half = parseFloat(node.style.height) / 2;
      to = { x: to.x, y: rect.top + rect.height + half + 4 <= orientation.height ? rect.top + rect.height + half + 4 : Math.max(half, rect.top - half - 4) };
    }
    const at = (p: number) => ({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p });
    const mid = at(.5);
    const transform = (x: number, y: number, scale = '1') => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`;
    const arrive = draw ? .19 : m.deal ? .35 : .5;
    const edge = draw ? .74 : m.deal ? .75 : .5;
    const hand = find('hand');
    const handRect = hand ? toStage(hand.getBoundingClientRect(), orientation.rotated, orientation.viewportWidth) : null;
    const cardWidth = parseFloat(node.style.width);
    const landing = handRect && m.to === 'hand' && (draw || m.deal) ? {
      x: draw ? handRect.left + handRect.width - cardWidth / 2 : handRect.left + cardWidth / 2 + (handRect.width - cardWidth) * (m.dealIndex ?? 0) / Math.max(1, (m.dealCount ?? 1) - 1),
      y: to.y,
    } : to;
    const frames: Keyframe[] = draw || m.deal ? [
      { transform: transform(from.x, from.y), opacity: 0 },
      { transform: transform(landing.x, landing.y), opacity: peakOpacity, offset: arrive },
      { transform: transform(landing.x, landing.y), opacity: peakOpacity, offset: draw ? .62 : .6 },
      { transform: transform(landing.x, landing.y, '0, 1'), opacity: peakOpacity, offset: edge },
      { transform: transform(landing.x, landing.y), opacity: peakOpacity, offset: .86 },
      { transform: transform(to.x, to.y), opacity: peakOpacity },
    ] : [
      { transform: transform(from.x, from.y), opacity: 0 },
      { opacity: peakOpacity, offset: .12 },
      // a played card swells to about 1.25x half-way, then settles onto the table
      ...(coin ? [{ transform: transform(mid.x, mid.y - 45), opacity: 1, offset: .5 }] : flip ? [{ transform: transform(mid.x, mid.y, '0, 1'), offset: .5 }] : m.to === 'played' ? [{ transform: transform(mid.x, mid.y, '1.25'), opacity: 1, offset: .55 }] : []),
      { transform: transform(to.x, to.y), opacity: peakOpacity },
    ];
    if (!coin && m.to === 'discard') {
      for (let k = 0; k < 5; k++) {
        const spark = document.createElement('span');
        spark.className = 'gold-spark';
        root.append(spark);
        const point = at(.2 + k * .15);
        const sparkle = spark.animate([
          { transform: transform(point.x, point.y), opacity: 0 },
          { opacity: 1, offset: .3 },
          { transform: transform(point.x - 9, point.y + 12, '.2'), opacity: 0 },
        ], { duration: pace.play / 2, delay: delay + k * 45, fill: 'both' });
        effects.add(sparkle);
        void sparkle.finished.catch(() => undefined).then(() => { effects.delete(sparkle); spark.remove(); });
      }
    }
    if (!coin && (m.to === 'discard' || m.to.startsWith('meld:'))) {
      const shimmer = node.animate([{ boxShadow: '0 0 0 transparent' }, { boxShadow: '0 0 14px 5px #e3c77f', offset: .55 }, { boxShadow: '0 0 0 transparent' }], { duration: pace.play, delay, fill: 'both' });
      effects.add(shimmer);
      void shimmer.finished.catch(() => undefined).then(() => effects.delete(shimmer));
    }
    if (flip) {
      // The face appears at the half-way point as part of the same clock as the movement (not a timer), so a paused or
      // seeked animation always shows the right side of the card.
      const layer = document.createElement('span');
      layer.className = 'face-layer';
      layer.append(svg(cardFaceSvg(m.card! % 13 + 1, Math.floor(m.card! / 13))));
      node.append(layer);
      const swap = layer.animate([{ opacity: 0 }, { opacity: 0, offset: edge - .001 }, { opacity: 1, offset: edge }, { opacity: 1 }], { duration, delay, fill: 'both' });
      effects.add(swap);
      void swap.finished.catch(() => undefined).then(() => effects.delete(swap));
    }
    const anim = node.animate(frames, { duration, delay, easing: draw ? 'linear' : 'ease-in-out', fill: 'both' });
    effects.add(anim);
    void anim.finished.catch(() => undefined).then(() => { effects.delete(anim); release(); node.remove(); });
  }
  function onUpdate(event: Event) {
    const { before, after, room } = (event as CustomEvent<Update>).detail;
    if (document.querySelector('.lastview')) return;
    const items: Movement[] = [];
    if (!before || before.handNo !== after.handNo) {
      const view = after.view as { players: string[]; you: string | null; hand?: number[]; hole?: number[] };
      if (room.gameId === 'poker') {
        const seats = (after.view as { seat: Record<string, { bet: number }> }).seat;
        for (const id of view.players) if ((seats[id]?.bet ?? 0) > 0) items.push({ from: `seat:${id}`, to: 'pot', coin: seats[id]!.bet });
      }
      const ante = room.gameId === 'tong-its' ? ((room.setup as { potAnte?: number }).potAnte ?? 0) * after.stake : 0;
      if (ante > 0) for (const id of view.players) items.push({ from: `seat:${id}`, to: 'pot', coin: ante });
      items.push(...dealMovements(view));
    } else {
      const transitions = (after.transitions ?? []).filter(entry => entry.revision > (before.revision ?? 0));
      if (transitions.length) {
        for (const entry of transitions) items.push(...movements(room.gameId, entry.before as Record<string, unknown>, entry.after as Record<string, unknown>));
      } else if (after.revision === undefined || before.revision === undefined) {
        items.push(...movements(room.gameId, before.view as Record<string, unknown>, after.view as Record<string, unknown>));
      }
    }
    if (!before || before.handNo !== after.handNo) clearEffects();
    const finishing = finale.pending;
    animate(finishing ? items.filter(m => !isReveal(m.to) && m.from !== 'pot' && m.to !== 'board') : items);
  }

  function payouts({ after, beforeRoom, room }: Update): Movement[] {
    if (room.gameId === 'poker') {
      return ((after.view as PkView).wins ?? []).filter(win => win.amount > 0)
        .map(win => ({ from: 'pot', to: `seat:${win.id}`, coin: win.amount }));
    }
    if (room.rounds.length !== beforeRoom.rounds.length + 1 || room.history.at(-1)?.action !== 'add') return [];
    const round = room.rounds.at(-1)!;
    const { winner, potDeals } = round.input as { winner?: string; potDeals?: number };
    const setup = room.setup as { potAnte?: number };
    const pot = room.gameId === 'tong-its' ? (potDeals ?? 0) * (setup.potAnte ?? 0) * room.players.length * after.stake : 0;
    const delta = { ...round.delta };
    if (winner && pot > 0) {
      // Antes have already reached the pot. Charge each remaining movement only once.
      for (const id of Object.keys(delta)) delta[id] = delta[id]! + pot / room.players.length - (id === winner ? pot : 0);
      return [{ from: 'pot', to: `seat:${winner}`, coin: pot }, ...payoutMovements(delta)];
    }
    return payoutMovements(delta);
  }

  // Capture the pot's position before the verdict removes the Tong-its pot from the header.
  function onVerdict(event: Event) {
    animate(payouts((event as CustomEvent<Update>).detail));
  }

  function animate(items: Movement[]) {
    if (!items.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sources = items.map(m => {
      const origin = find(m.from);
      const card = m.card != null ? origin?.querySelector(`[data-animation-card="${m.card}"]`) : null;
      return center(card ?? origin);
    });
    const generation = sequence;
    void tick().then(() => {
      if (!active || generation !== sequence) return;
      items.forEach((m, i) => {
        const from = sources[i] ?? center(find(m.from));
        const target = destination(m);
        const to = center(target);
        if (from && to && target) fly(m, from, to, m.deal ? pace.splash + i * Math.min(pace.dealStagger, pace.dealSpread / items.length) : Math.min(pace.play, queue + i * 35), target);
      });
      queue = Math.min(pace.play, queue + items.length * 55);
      later(() => { queue = 0; }, pace.coin);
    });
  }
  function clearEffects() {
    sequence++;
    for (const effect of effects) effect.cancel();
    for (const timer of timers) clearTimeout(timer);
    for (const el of hidden.keys()) el.classList.remove('animation-arriving');
    for (const el of document.querySelectorAll('.animation-highlight')) el.classList.remove('animation-highlight');
    hidden.clear(); timers.clear(); effects.clear(); queue = 0;
    root?.replaceChildren();
  }
  onMount(() => {
    active = true;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const onPreference = () => { if (reduced.matches) clearEffects(); };
    reduced.addEventListener('change', onPreference);
    window.addEventListener('tt:play-update', onUpdate);
    window.addEventListener('tt:finale-verdict', onVerdict);
    window.addEventListener('tt:animation-reset', clearEffects);
    return () => {
      active = false;
      reduced.removeEventListener('change', onPreference);
      window.removeEventListener('tt:play-update', onUpdate);
      window.removeEventListener('tt:finale-verdict', onVerdict);
      window.removeEventListener('tt:animation-reset', clearEffects);
      clearEffects();
    };
  });
</script>

<div class="motion-layer" bind:this={root} aria-hidden="true"></div>
<style>
  :global(.animation-arriving) { opacity: 0 !important; }
  :global(.animation-highlight) { outline: 3px solid var(--brass-soft, #e3c77f) !important; outline-offset: 2px; }
  .motion-layer { position: absolute; inset: 0; pointer-events: none; z-index: 40; overflow: hidden; }
  .motion-layer :global(.action-cue) { position: absolute; left: 0; top: 0; white-space: nowrap; padding: 3px 9px; font-size: .8rem; line-height: 1.2; border: 1px solid var(--brass-soft); border-radius: 999px; background: var(--felt-950); color: var(--cream); font-weight: 800; box-shadow: 0 3px 12px #0009; }
  .motion-layer :global(.moving-card) { position: absolute; left: 0; top: 0; border-radius: 8%; overflow: hidden; box-shadow: 0 2px 6px #0008; }
  .motion-layer :global(.moving-card .face-layer) { position: absolute; inset: 0; opacity: 0; }
  .motion-layer :global(.gold-spark) { position: absolute; left: 0; top: 0; width: 5px; height: 5px; background: #ffe2a0; box-shadow: 0 0 6px #ffce65; clip-path: polygon(50% 0, 65% 35%, 100% 50%, 65% 65%, 50% 100%, 35% 65%, 0 50%, 35% 35%); }
  .motion-layer :global(.moving-coin) { position: absolute; left: 0; top: 0; min-width: 32px; height: 32px; padding: 0 4px; background: url(/art/coin.webp) center / 100% 100% no-repeat; color: #1d1608; display: grid; place-items: center; font-size: 11px; font-weight: 900; text-shadow: 0 0 2px #ffeeb7, 0 0 3px #ffeeb7, 0 0 4px #ffeeb7; pointer-events: none; user-select: none; }
</style>
