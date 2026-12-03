import { describe, expect, it } from 'vitest';
import type { GameModule, Net } from '../src/core/game';
import { pusoyDos } from '../src/games/pusoy-dos';
import { tongIts, PRESETS } from '../src/games/tong-its';
import { pusoy, defaultSetup as pusoySetup } from '../src/games/pusoy';
import { poker, defaultSetup as pokerSetup } from '../src/games/poker';
import { explained } from '../src/worker/roomLogic';

const P4 = ['A', 'B', 'C', 'D'];
const P3 = ['A', 'B', 'C'];

/** The lines of a round's explanation must add up to exactly what the scorer recorded, for every player. */
function check<S, I>(game: GameModule<S, I>, setup: S, players: string[], input: I): void {
  expect(game.validate(setup, players, input)).toEqual([]);
  const delta: Net = game.score(setup, players, input);
  const ex = game.explain!(setup, players, input);
  const sum: Record<string, number> = Object.fromEntries(players.map((p) => [p, 0]));
  for (const line of ex.lines) for (const [id, v] of Object.entries(line.net)) sum[id] = (sum[id] ?? 0) + v;
  for (const id of players) expect(sum[id] ?? 0).toBe(delta[id]);
  expect(ex.rules.length).toBeGreaterThan(0);
  expect(ex.lines.length).toBeGreaterThan(0);
  const keys = [...ex.rules, ...ex.lines].map((x) => x.key);
  expect(keys.every((k) => k.startsWith('ex.'))).toBe(true);
}

describe('points breakdown adds up to the recorded result', () => {
  it('Pusoy Dos: winner takes all, with and without 2s', () => {
    const s = { ...pusoyDos.defaultSetup(4) };
    check(pusoyDos, s, P4, { winner: 'B', stake: 50 });
    check(pusoyDos, { ...s, deuce: 'pow2' as const }, P4, { winner: 'C', stake: 20, deuces: 2 });
  });
  it('Pusoy Dos: cards left (current and older tables) and placement', () => {
    const base = pusoyDos.defaultSetup(4);
    const cl = { ...base, scoring: 'cards-left' as const };
    check(pusoyDos, cl, P4, { winner: 'A', stake: 10, cardsLeft: { B: 3, C: 9, D: 13 } });
    const legacy = { ...cl, scoringVersion: undefined };
    check(pusoyDos, legacy, P4, { winner: 'A', stake: 10, cardsLeft: { B: 3, C: 10, D: 13 } });
    check(pusoyDos, { ...legacy, settlement: 'pairwise' as const }, P4, { winner: 'A', stake: 10, cardsLeft: { B: 3, C: 10, D: 13 } });
    check(pusoyDos, { ...base, scoring: 'placement' as const }, P4, { stake: 5, order: ['C', 'A', 'D', 'B'] });
  });
  it('Tong-its: every ending, burned players, extras and the pot', () => {
    const s = { ...PRESETS['tongits-go'] };
    check(tongIts, s, P3, { winner: 'A', ending: 'normal', stake: 10 });
    check(tongIts, s, P3, { winner: 'B', ending: 'tongits', stake: 5, aces: 2, secrets: 1 });
    check(tongIts, s, P3, { winner: 'C', ending: 'challenge', stake: 1, burned: ['A'], sagasa: 1, potDeals: 3 });
  });
  it('Pusoy: rows, fouls and naturals', () => {
    const s = pusoySetup();
    const rows = { front: [['A'], ['B'], ['C']], middle: [['B'], ['A', 'C']], back: [['C'], ['A'], ['B']] };
    check(pusoy, s, P3, { stake: 10, rows });
    check(pusoy, { ...s, system: '1-6', scoopBonus: 3 }, P3, { stake: 2, rows, royalties: { A: { front: 'trips' } } });
    check(pusoy, s, P3, { stake: 3, rows: { front: [['A'], ['B']], middle: [['A'], ['B']], back: [['A'], ['B']] }, fouls: ['C'] });
    check(pusoy, s, P3, { stake: 4, rows: { front: [['B'], ['C']], middle: [['B'], ['C']], back: [['B'], ['C']] }, naturals: { A: 'dragon' } });
  });
  it('Poker: chips, ratio and earlier hands', () => {
    const s = { ...pokerSetup(), chips: 3, moneyUnits: 1 };
    const input = { buyIns: { A: [100], B: [100], C: [100] }, cashOuts: { A: 130, B: 80, C: 90 }, prior: { A: 5, B: -2, C: -3 }, seq: 1 };
    check(poker, s, P3, input);
  });
  it('room view drops a breakdown that would not add up, and keeps one that does', () => {
    const state = { gameId: 'pusoy-dos', setup: pusoyDos.defaultSetup(4), players: P4.map((id) => ({ id })) } as never;
    const input = { winner: 'B', stake: 50 };
    const delta = pusoyDos.score(pusoyDos.defaultSetup(4), P4, input);
    expect(explained(state, input, delta).explain?.lines.length).toBe(3);
    expect(explained(state, input, { ...delta, A: 1 }).explain).toBeUndefined();
  });
});

describe('Pusoy points system choice', () => {
  it('both pickable systems validate and score as documented (scoop 2 vs 6 per opponent)', () => {
    const rows = { front: [['A'], ['B']], middle: [['A'], ['B']], back: [['A'], ['B']] };
    const fixed = { ...pusoySetup(), system: 'fixed' as const, majorityBonus: 0, scoopBonus: 0 };
    const oneSix = { ...pusoySetup(), system: '1-6' as const, majorityBonus: 0, scoopBonus: 3 };
    expect(pusoy.validateSetup(fixed, 2)).toEqual([]);
    expect(pusoy.validateSetup(oneSix, 2)).toEqual([]);
    expect(pusoy.score(fixed, ['A', 'B'], { stake: 1, rows }).A).toBe(2);
    expect(pusoy.score(oneSix, ['A', 'B'], { stake: 1, rows }).A).toBe(6);
  });
});
