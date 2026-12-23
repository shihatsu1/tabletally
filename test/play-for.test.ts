import { describe, expect, it } from 'vitest';
import { makeCard } from '../src/games/cards';
import type { TiState } from '../src/games/tong-its/engine';
import { parseClientMessage } from '../src/shared/protocol';
import { actorFor, applyMessage, createRoom, joinRoom, playEnvelope, playForOffers, updatePresence } from '../src/worker/roomLogic';

const start = 100_000;
const players = ['A', 'B', 'C'];
const socketSeats = (...seats: string[]) => new Set(seats);
const msg = { t: 'playFor' } as const;

function unwrap<T>(result: { ok: true; value: T } | { ok: false; message: string }): T {
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

function table(gameId = 'tong-its', bot = false) {
  let state = unwrap(createRoom({ name: 'Table', gameId, playerCount: 3, unit: 'pts', hostName: 'A', bots: bot ? ['normal'] : [] }, 'ABCDE', 'A', start));
  for (const name of (bot ? ['C'] : players.slice(1))) state = unwrap(joinRoom(state, name, name, start)).state;
  return unwrap(applyMessage(state, actorFor(state, 'A'), { t: 'deal', stake: 1, turnSeconds: 0 }, start, 42));
}

describe('stand-in turns', () => {
  it('starts an unknown disconnect at first observation and enforces the 30 s cutoff and the host priority', () => {
    const online = socketSeats('p2', 'p3');
    const dealt = table();
    const state = dealt.play!.state as TiState;
    const s = updatePresence({ ...dealt, play: { ...dealt.play!, state: { ...state, turn: 'p1', phase: 'draw', firstTurn: false } } }, online, start);
    expect(parseClientMessage({ t: 'playFor', playerId: 'p3' })).toEqual(msg);
    expect(playForOffers(s, 'p2', online, playEnvelope(s, 'p2'))).toEqual([{ availableAt: start + 30_000, playerId: 'p1' }]);
    expect(playForOffers(s, 'p3', online, playEnvelope(s, 'p3'))).toEqual([]);
    expect(applyMessage(s, actorFor(s, 'B'), msg, start + 29_999, 1, undefined, online).ok).toBe(false);
    expect(applyMessage(s, actorFor(s, 'C'), msg, start + 30_001, 1, undefined, online).ok).toBe(false);
    const moved = unwrap(applyMessage(s, actorFor(s, 'B'), msg, start + 30_000, 1, undefined, online));
    expect(playEnvelope(moved, 'p2')?.toAct).toBe('p2');
  });

  it('clears a returning player’s timer and starts it afresh when they leave again', () => {
    const online = socketSeats('p2', 'p3');
    const offline = updatePresence(table(), online, start);
    const all = socketSeats('p1', 'p2', 'p3');
    expect(applyMessage(offline, actorFor(offline, 'B'), msg, start + 40_000, 1, undefined, all).ok).toBe(false);
    const returned = updatePresence(offline, all, start + 40_000);
    expect(returned.disconnectedAt).toEqual({});
    expect(updatePresence(returned, online, start + 50_000).disconnectedAt).toEqual({ p1: start + 50_000 });
  });

  it('plays for only the eligible Pusoy seat and gives priority to the connected host', () => {
    const s = updatePresence(table('pusoy'), socketSeats('p1', 'p3'), start);
    const online = socketSeats('p1');
    const staggered = updatePresence(s, online, start + 20_000);
    const moved = unwrap(applyMessage(staggered, actorFor(s, 'A'), msg, start + 30_001, 1, undefined, online));
    expect(playEnvelope(moved, 'p1')?.pending).toEqual(['p1', 'p3']);
    const guestOnline = socketSeats('p1', 'p3');
    expect(applyMessage(s, actorFor(s, 'C'), msg, start + 30_001, 1, undefined, guestOnline).ok).toBe(false);
  });

  it('hides the identity of a concealed Tong-its responder while allowing a safe fold', () => {
    const s = table();
    const state = s.play!.state as TiState;
    const fight: TiState = {
      ...state,
      phase: 'fight',
      fight: { caller: 'p1', replies: {} },
      hands: { p1: [makeCard(0, 8)], p2: [0, 1, 2, 3].map((suit) => makeCard(suit, 4)), p3: [makeCard(1, 9)] },
    };
    const online = socketSeats('p1', 'p3');
    const waiting = updatePresence({ ...s, play: { ...s.play!, state: fight } }, online, start);
    const play = playEnvelope(waiting, 'p1');
    expect(play).toMatchObject({ toAct: null, waitingForReply: true });
    expect(playForOffers(waiting, 'p1', online, play)).toEqual([{ availableAt: start + 30_000 }]);
    const settled = unwrap(applyMessage(waiting, actorFor(s, 'A'), msg, start + 30_001, 1, undefined, online));
    expect(playEnvelope(settled, 'p1')?.waitingForReply).toBeUndefined();
    expect(settled.events).toHaveLength(1);
  });

  it('never plays for a computer, even with an old disconnect record', () => {
    const s = table('pusoy', true);
    const online = socketSeats('p1', 'p3');
    const stale = { ...s, disconnectedAt: { p2: start } };
    expect(playForOffers(stale, 'p1', online, playEnvelope(stale, 'p1'))).toEqual([]);
    expect(applyMessage(stale, actorFor(s, 'A'), msg, start + 30_001, 1, undefined, online).ok).toBe(false);
  });
});
