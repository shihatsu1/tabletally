import type { FinaleUpdate } from '../lib/finale.svelte';
import { makeRng } from '../../core/rng';
import { getEngine } from '../../games/engines';
import { advancePlay, applyMessage, buildView, createRoom, playEnvelope, type RoomState } from '../../worker/roomLogic';

interface Scene { id: string; game: string; players: number[]; label: string; predicate: (v: any, s: RoomState) => boolean; waiting?: boolean; naOrReason?: string; setup?: Record<string, unknown>; finaleStep?: (n: number) => number }
const scenes: Scene[] = [];
const add = (game: string, players: number[], entries: Record<string, (v: any, s: RoomState) => boolean>) => {
  for (const [id, predicate] of Object.entries(entries)) scenes.push({ id, game, players, label: id, predicate });
};
const pd = [2, 3, 4], ps = [2, 3, 4], ti = [3], pk = [2, 3, 4, 5, 6]; // the in-app Poker engine seats 2 to 6 (the score tracker allows up to 10, but those tables cannot be played in the app)
add('pusoy-dos', pd, {
  'pd-dealt-lead': v => v.turn === 'p1' && v.mustInclude !== null,
  'pd-my-turn-single': v => v.turn === 'p1' && v.lead?.cards.length === 1,
  'pd-my-turn-pair': v => v.turn === 'p1' && v.lead?.cards.length === 2,
  'pd-my-turn-triple': v => v.turn === 'p1' && v.lead?.cards.length === 3,
  'pd-my-turn-five': v => v.turn === 'p1' && v.lead?.cards.length === 5,
  'pd-other-turn': v => v.turn !== 'p1' && !v.done,
  'pd-all-passed-new-round': v => !v.lead && v.played.length > 0 && !v.done,
  'pd-result': v => v.done,
});
// the other two scoring systems keep the hand going after the first player is out, and show a different result
for (const [id, scoring, predicate] of [
  ['pd-player-out', 'placement', (v: any) => v.out.length > 0 && !v.done],
  ['pd-result-placement', 'placement', (v: any) => v.done],
  ['pd-result-cards-left', 'cards-left', (v: any) => v.done],
] as const) scenes.push({ id, game: 'pusoy-dos', players: pd, label: id, predicate, setup: { scoring } });
add('pusoy-dos', [3], { 'pd-max-hand': v => v.hand.length === 17 });
for (const [n, startingHand] of [[3, 17], [4, 13]] as const) {
  const id = `pd-result-long-${n}`;
  scenes.push({ id, game: 'pusoy-dos', players: [n], label: id, setup: { startingHand },
    predicate: v => v.done && v.out[0] === 'p1' && Object.values<number>(v.counts).filter(count => count === startingHand).length === n - 1 });
}
add('pusoy', ps, {
  'ps-arrange': v => !v.done && v.waiting.includes('p1'),
  // the order warning needs a rearranged hand: the driver clicks two cards after load (see DOM_STEPS in tools/coverage.mjs)
  'ps-foul-warning': v => !v.done && v.waiting.includes('p1'),
  'ps-ready-waiting-others': v => !v.done && !v.waiting.includes('p1'),
  'ps-result': v => v.done,
  'ps-natural': v => v.done && Object.values(v.reveal ?? {}).some((p: any) => p.natural),
  'ps-scoop': v => v.done && Object.values(v.outcome?.pairs ?? {}).some((r: any) => r.how === 'rows' && r.rows.every((x: number) => x === r.rows[0] && x !== 0)),
  // royalties pay more than the three rows alone, so a pair settled by rows whose units exceed the rows won
  'ps-royalty': v => v.done && v.royalties && Object.values(v.outcome?.pairs ?? {}).some((r: any) => r.how === 'rows' && Math.abs(r.units) > Math.abs(r.rows.reduce((a: number, b: number) => a + b, 0)) + (r.rows.every((x: number) => x === r.rows[0]) ? 3 : 0)),
  // the reveal is staged by CSS delays after the hand ends: the driver takes these two at fixed times after load
});
add('tong-its', ti, {
  'ti-dealt': (_, s) => s.play?.moves === 0,
  'ti-my-draw': v => v.toAct === 'p1' && v.phase === 'draw',
  'ti-my-discard': v => v.toAct === 'p1' && v.phase === 'play',
  'ti-after-meld': v => v.melds.length > 0,
  'ti-many-melds': v => v.players.some((id: string) => v.melds.filter((m: any) => m.owner === id).length >= 4),
  'ti-fight-pending': v => v.phase === 'fight',
  'ti-fight-response': v => v.phase === 'fight' && v.toAct === 'p1',
  'ti-tongits-win': v => v.end?.ending === 'tongits',
  'ti-stock-out': v => v.stockCount === 0,
  'ti-empty-discard': v => v.discards.length === 0,
  'ti-result': v => v.done,
  'ti-max-hand': v => v.hand.length >= 13,
  'ti-layoff': v => Object.values(v.sagasa ?? {}).some((n: any) => n > 0) || v.drawBlocked.length > 0,
  // burned = the hand ended while someone had not shown a meld (the engine's safeFromBurn rule)
  'ti-burned': v => v.done && v.players.some((id: string) => !v.opened.includes(id)),
  'ti-challenge-win': v => v.done && v.end?.ending === 'challenge',
});
add('poker', pk, {
  'pk-dealt': (_, s) => s.play?.moves === 0,
  'pk-preflop-my-turn': v => v.street === 'preflop' && v.toAct === 'p1',
  'pk-flop': v => v.street === 'flop', 'pk-turn': v => v.street === 'turn', 'pk-river': v => v.street === 'river',
  'pk-my-check': v => v.toAct === 'p1' && v.toCall === 0,
  'pk-facing-bet': v => v.toAct === 'p1' && v.toCall > 0,
  'pk-all-in': v => Object.values(v.seat).some((p: any) => p.allIn),
  'pk-folded-me': v => v.seat.p1.folded,
  'pk-showdown': v => v.done && v.board.length === 5,
  'pk-uncontested': v => v.done && v.board.length < 5,
  'pk-result': v => v.done,
  'pk-side-pot': v => v.done && (v.wins?.length ?? 0) > 1,
});
add('poker', [6], { 'pk-showdown-all': v => v.done && Object.values(v.seat).every((seat: any) => seat.shown?.length === 2) });
for (const [id, game, players, predicate, finaleStep] of [
  ['pd-finale-reveal', 'pusoy-dos', pd, (v: any) => v.done, () => 1],
  ['ti-finale-reveal', 'tong-its', ti, (v: any) => v.done && v.end?.ending !== 'tongits', () => 1],
  ['ti-finale-folded', 'tong-its', ti, (v: any) => v.done && v.end?.folded?.length > 0, () => 1],
  ['ti-finale-tongits', 'tong-its', ti, (v: any) => v.end?.ending === 'tongits', () => 1],
  ['pk-finale-reveal', 'poker', pk, (v: any) => v.done && v.best?.length > 0, () => 1],
  ['ps-reveal-row1', 'pusoy', ps, (v: any) => v.done, () => 2],
  ['ps-reveal-row3', 'pusoy', ps, (v: any) => v.done, () => 6],
] as const) {
  scenes.push({ id, game, players, label: id, predicate, finaleStep });
}
// These are UI-local states, or need a deliberate move strategy beyond the normal bot policy.
for (const [game, players, ids] of [
  ['poker', pk, ['pk-busted-rebuy']],
] as const) {
  for (const id of ids) scenes.push({ id, game, players: [...players], label: id, predicate: () => false, naOrReason: 'needs a multi-hand scripted sequence (a stack reaching 0 across hands); not built, listed as a gap' });
}
add('pusoy-dos', pd, {
  'waiting-full-before-deal': () => true, 'lobby-waiting': () => true,
  'result-large-totals': (_, s) => s.events.length > 0, 'history-open': (_, s) => s.events.length >= 3,
  'reconnecting': () => true,
});
for (const s of scenes) if (s.id === 'lobby-waiting' || s.id === 'waiting-full-before-deal' || s.id === 'reconnecting') s.waiting = true;
// Screens that need no hand: the home page, and what an unseated phone sees at the table door.
for (const id of ['home', 'home-more', 'lobby-join-open', 'lobby-join-full', 'lobby-join-started']) scenes.push({ id, game: 'shared', players: [4], label: id, predicate: () => true, waiting: true });
export const sceneList = scenes.map(({ id, game, players, label, naOrReason, finaleStep }) => ({ id, game, players, label, ...(finaleStep ? { finaleStep: true } : {}), ...(naOrReason ? { naOrReason } : {}) }));

export function reach(id: string, n: number, params: URLSearchParams): { room: ReturnType<typeof buildView>; play: ReturnType<typeof playEnvelope>; viewer: string; finale?: { update: FinaleUpdate; step?: number } } | null {
  const scene = scenes.find(s => s.id === id && s.players.includes(n));
  if (scene?.game === 'shared') return null; // handled in SceneRoute
  if (!scene || scene.naOrReason) return null;
  const engine = getEngine(scene.game)!;
  const requestedViewer = params.get('viewer');
  const viewer = Array.from({ length: n }, (_, i) => `p${i + 1}`).find(id => id === requestedViewer) ?? 'p1';
  const connected = new Set([viewer]);
  const stepParam = params.get('finale');
  const timed = stepParam === 'live';
  const frozenStep = stepParam !== null && /^\d+$/.test(stepParam) ? Number(stepParam) : scene.finaleStep?.(n);
  for (let seed = 1; seed <= 400; seed++) {
    let now = 1_700_000_000_000;
    const created = createRoom({ name: 'Table', gameId: scene.game, playerCount: n, unit: 'pts', hostName: params.get('names') === 'long' ? 'WWWWWWWWWWWWWWWWWWWWWWW1' : 'A' }, 'DEVFIX', 'host', now);
    if (!created.ok) return null;
    let state = created.value;
    const actor = { playerId: 'p1', isHost: true };
    const apply = (msg: Parameters<typeof applyMessage>[2], acting = actor) => {
      const result = applyMessage(state, acting, msg, now, seed, makeRng(seed));
      if (result.ok) state = result.value;
    };
    if (id !== 'lobby-waiting') for (let i = 1; i < n; i++) {
      apply({ t: 'addBot', level: 'normal' });
      if (params.get('names') === 'long') apply({ t: 'rename', playerId: `p${i + 1}`, name: `${'W'.repeat(23)}${i + 1}` });
    }
    if (scene.setup) apply({ t: 'setup', setup: { ...(state.setup as object), ...scene.setup } });
    if (id === 'pd-max-hand') apply({ t: 'setup', setup: { ...(state.setup as object), startingHand: 17 } });
    if (!scene.waiting) apply({ t: 'deal', stake: params.get('totals') === 'big' || params.get('totals') === 'neg' || id === 'result-large-totals' ? 10_000_000 : 1, turnSeconds: 0 });
    // totals=big / totals=neg: first play whole hands at the biggest stake so the totals are real (and, for neg, mine is below zero)
    const totalsMode = params.get('totals');
    if (!scene.waiting && (totalsMode === 'big' || totalsMode === 'neg')) {
      for (let hand = 0; hand < 8; hand++) {
        for (let step = 0; step < 600 && state.play && engine.toAct(state.play.state) !== null; step++) {
          const pending = engine.pending?.(state.play.state) ?? [engine.toAct(state.play.state)];
          if (pending.includes('p1')) apply({ t: 'move', move: engine.bot(engine.viewFor(state.play.state, 'p1'), 'normal', seed + step) });
          else { now = state.play.botAt ?? now; state = advancePlay(state, now); }
        }
        const mine = buildView(state, new Set(['p1'])).totals['p1'] ?? 0;
        if (state.events.length > 0 && (totalsMode === 'big' || mine < 0)) break;
        apply({ t: 'deal', stake: 10_000_000, turnSeconds: 0 });
      }
      apply({ t: 'deal', stake: 10_000_000, turnSeconds: 0 });
    }
    let previous: RoomState | null = null;
    for (let step = 0; step < 500; step++) {
      const view = state.play ? engine.viewFor(state.play.state, 'p1') : null;
      if ((scene.waiting || view) && scene.predicate(view, state)) {
        const room = buildView(state, connected);
        const play = playEnvelope(state, viewer);
        const before = previous && playEnvelope(previous, viewer);
        if (previous && before && play && (timed || frozenStep !== undefined)) {
          return { room, play, viewer, finale: { update: { before, after: play, beforeRoom: buildView(previous, connected), room }, step: timed ? undefined : frozenStep } };
        }
        return { room, play, viewer };
      }
      previous = state;
      if (!state.play) break;
      if (engine.toAct(state.play.state) === null) {
        if (id !== 'history-open') break;
        apply({ t: 'deal', stake: 1, turnSeconds: 0 });
        continue;
      }
      const pending = engine.pending?.(state.play.state) ?? [engine.toAct(state.play.state)];
      const turn = engine.toAct(state.play.state);
      if (turn && id === 'pk-showdown-all') {
        const v = engine.viewFor(state.play.state, turn) as { toCall: number };
        apply({ t: 'move', move: { t: v.toCall ? 'call' : 'check' } }, { playerId: turn, isHost: turn === 'p1' });
      } else if (turn && turn !== 'p1' && id.startsWith('pd-result-long-')) {
        const v = engine.viewFor(state.play.state, turn) as { lead: unknown };
        if (!v.lead) break;
        apply({ t: 'move', move: { t: 'pass' } }, { playerId: turn, isHost: false });
      } else if (pending.includes('p1')) {
        // my turn: the predicate above already had its chance to stop here, so now play my move
        const v = engine.viewFor(state.play.state, 'p1');
        apply({ t: 'move', move: engine.bot(v, 'normal', seed + step) });
      } else {
        now = state.play.botAt ?? now;
        state = advancePlay(state, now);
      }
    }
  }
  return null;
}
