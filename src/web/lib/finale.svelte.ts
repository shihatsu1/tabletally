import { getContext } from 'svelte';
import { isPlayRunning, type PlayEnvelope, type RoomView } from '../../shared/protocol';
import type { TiView } from '../../games/tong-its/engine';
import type { PdView } from '../../games/pusoy-dos/engine';
import type { PsView } from '../../games/pusoy/engine';
import type { PkView } from '../../games/poker/engine';
import { dealAnimationMs, pace } from './pace';

export type FinaleRow = 'back' | 'middle' | 'front';
export type FinaleStep =
  | { kind: 'deal' | 'lastPlay' | 'pause' | 'verdict'; ms: number }
  | { kind: 'hand' | 'hidden' | 'natural'; player: string; ms: number }
  | { kind: 'row'; player: string; row: FinaleRow; ms: number }
  | { kind: 'marks'; row: FinaleRow; ms: number }
  | { kind: 'board'; card: number; ms: number };

export function finaleSteps(game: string, view: unknown, players: readonly string[], previousBoard = 0): FinaleStep[] {
  if (!(view as { done?: boolean } | null)?.done) return [];
  const steps: FinaleStep[] = [{ kind: 'lastPlay', ms: 2000 }];
  const winnerLast = (won: (id: string) => boolean) => [...players.filter(id => !won(id)), ...players.filter(won)];
  if (game === 'tong-its') {
    const v = view as TiView;
    for (const player of winnerLast(id => v.end?.winner === id)) {
      steps.push(v.hands?.[player] ? { kind: 'hand', player, ms: 2500 } : { kind: 'hidden', player, ms: 1000 });
    }
  } else if (game === 'pusoy-dos') {
    const v = view as PdView;
    for (const player of winnerLast(id => v.out[0] === id)) {
      if (v.hands?.[player]?.length) steps.push({ kind: 'hand', player, ms: 2500 });
    }
  } else if (game === 'poker') {
    const v = view as PkView;
    // Only a contested showdown has a winning hand name. The uncontested winner needs just the hold.
    if (players.some(id => v.seat[id]?.handName != null)) {
      for (const player of winnerLast(id => v.seat[id]?.winner === true)) {
        if (!v.seat[player]?.folded && v.seat[player]?.shown?.length) steps.push({ kind: 'hand', player, ms: 2500 });
      }
      for (const card of [3, 4, 5]) {
        if (previousBoard < card && v.board.length >= card) steps.push({ kind: 'board', card, ms: 1500 });
      }
    }
  } else if (game === 'pusoy') {
    const v = view as PsView;
    const units = v.outcome?.units ?? {};
    const best = Math.max(0, ...players.map(id => units[id] ?? 0));
    const order = winnerLast(id => best > 0 && units[id] === best);
    for (const row of ['back', 'middle', 'front'] as const) {
      for (const player of order) {
        if (v.reveal?.[player]?.arrangement) steps.push({ kind: 'row', player, row, ms: pace.flip });
        else if (row === 'back' && v.reveal?.[player]?.natural) steps.push({ kind: 'natural', player, ms: 750 });
      }
      steps.push({ kind: 'marks', row, ms: 550 });
    }
  }
  if (steps.length > 1) steps.push({ kind: 'pause', ms: 1500 });
  steps.push({ kind: 'verdict', ms: pace.declare });
  return steps;
}

export interface FinaleUpdate { before: PlayEnvelope | null; after: PlayEnvelope; beforeRoom: RoomView; room: RoomView }

class Finale {
  #steps = $state.raw<FinaleStep[]>([]);
  #index = $state(-1);
  #update = $state.raw<FinaleUpdate | null>(null);
  #timer: ReturnType<typeof setTimeout> | undefined;

  get step() { return this.#steps[this.#index]; }
  get phase() {
    const kind = this.step?.kind;
    if (!kind) return 'idle';
    if (kind === 'lastPlay' || kind === 'deal') return 'lastPlay';
    return kind === 'verdict' ? 'verdict' : 'reveal';
  }
  get pending() { return this.phase === 'lastPlay' || this.phase === 'reveal'; }
  get locked() { return this.phase !== 'idle'; }
  get update() { return this.#update; }
  get boardCount() {
    return this.#steps.slice(0, this.#index + 1).reduce((n, step) => step.kind === 'board' ? step.card : n, this.previousBoard);
  }
  get previousBoard() {
    const { before, after } = this.#update ?? {};
    return before && before.handNo === after?.handNo ? (before.view as PkView).board?.length ?? 0 : 0;
  }

  shown(player: string, row?: FinaleRow) {
    if (!this.pending) return true;
    return this.#steps.slice(0, this.#index + 1).some(step => row
      ? step.kind === 'row' && step.player === player && step.row === row
      : (step.kind === 'hand' || step.kind === 'hidden' || step.kind === 'natural') && step.player === player);
  }
  compared(row: FinaleRow) {
    return !this.pending || this.#steps.slice(0, this.#index + 1).some(step => step.kind === 'marks' && step.row === row);
  }
  showRoom(room: RoomView | null) {
    const previous = this.#update?.beforeRoom;
    return this.pending && room && previous && room.code === previous.code
      ? { ...room, rounds: previous.rounds, totals: previous.totals, history: previous.history }
      : room;
  }

  updatePlay(update: FinaleUpdate, options: { dealtFromWaiting?: boolean; freezeAt?: number } = {}) {
    const { before, after, room } = update;
    const newHand = before?.handNo !== after.handNo;
    if (newHand || isPlayRunning(after)) this.cancel();
    else if (this.#update && room.history.at(-1)?.action === 'undo' && room.history.length > this.#update.room.history.length) this.cancel();
    if ((!before && !options.dealtFromWaiting) || (!newHand && !isPlayRunning(before)) || isPlayRunning(after)) return;
    this.#update = update;
    const steps = finaleSteps(room.gameId, after.view, room.players.map(p => p.id), this.previousBoard);
    if (!steps.length) { this.cancel(); return; }
    this.#steps = newHand ? [{ kind: 'deal', ms: dealAnimationMs }, ...steps] : steps;
    if ((import.meta as ImportMeta & { env: { DEV: boolean } }).env.DEV && options.freezeAt !== undefined) {
      this.#index = Math.max(0, Math.min(options.freezeAt, this.#steps.length - 1));
      return;
    }
    this.#next(0);
  }

  #next(index: number) {
    const step = this.#steps[index];
    if (!step) { this.cancel(); return; }
    if (step.kind === 'verdict' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tt:finale-verdict', { detail: this.#update }));
    }
    this.#index = index;
    this.#timer = setTimeout(() => this.#next(index + 1), step.ms);
  }

  cancel() {
    clearTimeout(this.#timer);
    this.#index = -1;
    this.#steps = [];
    this.#update = null;
  }
}

export const finale = new Finale();
export function useFinale() {
  return getContext('tt-in-sheet') ? null : finale;
}

if (typeof window !== 'undefined') window.addEventListener('tt:animation-reset', () => finale.cancel());
