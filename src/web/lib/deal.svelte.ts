import { gameUis } from '../games';
import { send } from './session.svelte';
import { getItem, setItem } from './storage';

/** The host's choices for the next hand (stake and time per turn), remembered per game on this phone. */
export class DealControls {
  stakeText = $state('1');
  turnSeconds = $state(0);
  readonly stakeCfg;
  /** 0 = no limit, then 30/45/60 seconds for one move, or the game's own choices (Pusoy sets a whole hand: 1-3 minutes). */
  readonly choices: readonly number[];
  readonly inMinutes: boolean;
  #gameId: string;

  constructor(gameId: string) {
    this.#gameId = gameId;
    const ui = gameUis[gameId];
    this.stakeCfg = ui?.stake;
    this.choices = [0, ...(ui?.turnChoices ?? [30, 45, 60])];
    this.inMinutes = ui?.turnChoices !== undefined;
    const saved = Number.parseInt(getItem(`tt.stake.${gameId}`) ?? '', 10);
    this.stakeText = String(Number.isSafeInteger(saved) && saved > 0 ? saved : this.stakeCfg?.start ?? 1);
    const turn = Number.parseInt(getItem(`tt.turnSeconds.${gameId}`) ?? '0', 10);
    this.turnSeconds = this.choices.includes(turn) ? turn : 0;
  }

  /** Stakeless games (poker) still send a stake of 1; the server ignores it. 0 means the typed stake is not usable. */
  get stake(): number {
    return !this.stakeCfg ? 1 : /^\d{1,8}$/.test(this.stakeText) ? Number.parseInt(this.stakeText, 10) : 0;
  }

  deal = (): void => {
    if (this.stake < 1) return;
    if (this.stakeCfg) setItem(`tt.stake.${this.#gameId}`, String(this.stake));
    setItem(`tt.turnSeconds.${this.#gameId}`, String(this.turnSeconds));
    send({ t: 'deal', stake: this.stake, turnSeconds: this.turnSeconds });
  };

  label(seconds: number, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return seconds === 0 ? t('play.turnTime.0') : this.inMinutes ? t('play.turnTime.m', { n: seconds / 60 }) : t('play.turnTime.s', { n: seconds });
  }
}
