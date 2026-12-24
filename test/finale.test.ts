import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayEnvelope, RoomView } from '../src/shared/protocol';
import { finale, finaleSteps } from '../src/web/lib/finale.svelte';
import { dealAnimationMs } from '../src/web/lib/pace';

const players = ['a', 'b', 'c', 'd'];
const arrangement = { front: [1, 2, 3], middle: [4, 5, 6, 7, 8], back: [9, 10, 11, 12, 13] };
const tongIts = { done: true, end: { winner: 'a', folded: ['c'] }, hands: { a: [], b: [1] } };
const elapsed = (steps: ReturnType<typeof finaleSteps>) =>
  steps.filter(step => step.kind !== 'verdict').reduce((n, step) => n + step.ms, 0);

afterEach(() => {
  finale.cancel();
  vi.useRealTimers();
});

describe('finaleSteps', () => {
  it('ignores a running hand', () => {
    expect(finaleSteps('tong-its', { done: false }, players)).toEqual([]);
  });

  it('schedules one reveal for all Tong-its seats', () => {
    const steps = finaleSteps('tong-its', tongIts, players.slice(0, 3));
    expect(steps).toEqual([
      { kind: 'lastPlay', ms: 2000 },
      { kind: 'hands', ms: 2500 },
      { kind: 'pause', ms: 1500 },
      { kind: 'verdict', ms: 2500 },
    ]);
    expect(elapsed(steps)).toBe(6000);
  });

  it.each([2, 3, 4])('stages Pusoy Dos with %i players', n => {
    const ids = players.slice(0, n);
    const hands = Object.fromEntries(ids.map((id, i) => [id, i === 0 ? [] : [i]]));
    const steps = finaleSteps('pusoy-dos', { done: true, out: ['a'], hands }, ids);
    expect(steps.flatMap(step => step.kind === 'hand' ? [step.player] : [])).toEqual(ids.slice(1));
    expect(elapsed(steps)).toBe(3500 + 2500 * (n - 1));
  });

  it('turns Poker showdown hands before the remaining streets and excludes folded seats', () => {
    const seat = { a: { winner: true, shown: [1, 2], handName: 0 }, b: { shown: [3, 4] }, c: { folded: true, shown: [5, 6] }, d: { winner: true, shown: [7, 8], handName: 1 } };
    const view = { done: true, seat, board: [11, 12, 13, 14, 15] };
    const steps = finaleSteps('poker', view, players);
    expect(steps.slice(1, -2)).toEqual([
      { kind: 'hand', player: 'b', ms: 2500 },
      { kind: 'hand', player: 'a', ms: 2500 },
      { kind: 'hand', player: 'd', ms: 2500 },
      { kind: 'board', card: 3, ms: 1500 },
      { kind: 'board', card: 4, ms: 1500 },
      { kind: 'board', card: 5, ms: 1500 },
    ]);
    expect(finaleSteps('poker', view, players, 3).filter(step => step.kind === 'board').map(step => step.card)).toEqual([4, 5]);
    expect(finaleSteps('poker', view, players, 5).some(step => step.kind === 'board')).toBe(false);
  });

  it('only holds for two seconds after an uncontested Poker hand', () => {
    const steps = finaleSteps('poker', { done: true, seat: { a: { winner: true, shown: [1, 2], handName: null } } }, ['a']);
    expect(steps.map(step => step.kind)).toEqual(['lastPlay', 'verdict']);
    expect(elapsed(steps)).toBe(2000);
  });

  it.each([2, 3, 4])('turns all Pusoy seats together for each row with %i players', n => {
    const ids = players.slice(0, n);
    const reveal = Object.fromEntries(ids.map(id => [id, { arrangement }]));
    const steps = finaleSteps('pusoy', { done: true, reveal }, ids);
    expect(steps.slice(1, -2)).toEqual(['back', 'middle', 'front'].flatMap(row => [{ kind: 'row', row, ms: 800 }, { kind: 'marks', row, ms: 550 }]));
    expect(elapsed(steps)).toBe(7550);
  });
});

describe('finale playback', () => {
  const beforeRoom = { code: 'ABCDEF', gameId: 'tong-its', players: ['a', 'b', 'c'].map(id => ({ id })), rounds: [{ delta: { b: 2 } }], totals: { b: 2 }, history: [{ action: 'add' }] } as unknown as RoomView;
  const room = { ...beforeRoom, totals: { a: 3 }, rounds: [], history: [] };
  const before = { handNo: 4, toAct: 'b', view: { done: false } } as PlayEnvelope;
  const after = { handNo: 4, toAct: null, view: tongIts, unscored: true } as PlayEnvelope;
  const update = { before, after, beforeRoom, room };

  it('holds the ledger and cards until their steps, including an unscored hand', () => {
    vi.useFakeTimers();
    finale.updatePlay(update);
    expect(finale.phase).toBe('lastPlay');
    expect(finale.showRoom(room)?.totals).toEqual({ b: 2 });
    expect(finale.shown('b')).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(finale.phase).toBe('reveal');
    expect(finale.shown('b')).toBe(true);
    expect(finale.shown('a')).toBe(true);
    expect(finale.shown('c')).toBe(true);
    vi.advanceTimersByTime(4000);
    expect(finale.phase).toBe('verdict');
    expect(finale.shown('a')).toBe(true);
    expect(finale.showRoom(room)).toBe(room);
    expect(finale.locked).toBe(true);
    vi.advanceTimersByTime(2500);
    expect(finale.locked).toBe(false);
  });

  it('shows the Tong-its winner presentation before turning any seat hands', () => {
    vi.useFakeTimers();
    const win = { ...tongIts, end: { ...tongIts.end, ending: 'tongits' } };
    finale.updatePlay({ ...update, after: { ...after, view: win } });
    vi.advanceTimersByTime(2000);
    expect(finale.step).toEqual({ kind: 'tongits', ms: 3500 });
    expect(['a', 'b', 'c'].map(id => finale.shown(id))).toEqual([false, false, false]);
    vi.advanceTimersByTime(3500);
    expect(finale.step?.kind).toBe('hands');
    expect(['a', 'b', 'c'].map(id => finale.shown(id))).toEqual([true, true, true]);
  });

  it('keeps every Pusoy row hidden across all seats until its turn', () => {
    vi.useFakeTimers();
    const pusoyRoom = { ...room, gameId: 'pusoy' };
    finale.updatePlay({ ...update, room: pusoyRoom, after: { ...after, view: { done: true } } });
    vi.advanceTimersByTime(2000);
    for (const row of ['back', 'middle', 'front'] as const) {
      expect(finale.step?.kind).toBe('row');
      for (const { id } of pusoyRoom.players) {
        expect(finale.shown(id, 'back')).toBe(true);
        expect(finale.shown(id, 'middle')).toBe(row !== 'back');
        expect(finale.shown(id, 'front')).toBe(row === 'front');
      }
      expect(finale.compared(row)).toBe(false);
      vi.advanceTimersByTime(800);
      expect(finale.step?.kind).toBe('marks');
      expect(finale.compared(row)).toBe(true);
      vi.advanceTimersByTime(550);
    }
  });

  it('holds an already-finished new deal until the deal flights are over', () => {
    vi.useFakeTimers();
    finale.updatePlay({ ...update, before: { ...after, handNo: 3 } });
    expect(finale.step?.kind).toBe('deal');
    vi.advanceTimersByTime(dealAnimationMs);
    expect(finale.step?.kind).toBe('lastPlay');
    expect(finale.shown('b')).toBe(false);
  });

  it('plays an instant first deal observed from the live waiting table', () => {
    vi.useFakeTimers();
    finale.updatePlay({ ...update, before: null, after: { ...after, handNo: 1, revision: 0 } }, { dealtFromWaiting: true });
    expect(finale.step?.kind).toBe('deal');
  });

  it('does not replay an initial snapshot and cancels on a new running hand', () => {
    vi.useFakeTimers();
    finale.updatePlay({ ...update, before: null });
    expect(finale.phase).toBe('idle');
    finale.updatePlay(update);
    finale.updatePlay({ ...update, before: after, after: { ...before, handNo: 5 } });
    vi.runAllTimers();
    expect(finale.phase).toBe('idle');
  });

  it('cancels on a void and leaves no stale timer', () => {
    vi.useFakeTimers();
    finale.updatePlay(update);
    const voided = { ...room, history: [{ action: 'undo', by: 'a', at: 0, roundId: 'r1' }] } satisfies RoomView;
    finale.updatePlay({ ...update, before: after, room: voided });
    vi.runAllTimers();
    expect(finale.phase).toBe('idle');
    expect(finale.showRoom(voided)).toBe(voided);
  });
});
