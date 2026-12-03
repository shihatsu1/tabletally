/** A round's result: each player's whole-number gain or loss. Every Net sums to zero. */
export type Net = Readonly<Record<string, number>>;


/**
 * One plain-language line of a round's point breakdown. `key` is an i18n key; `params` fill it in. A param whose
 * name ends in "Id" holds a player id that the screen turns into that player's name (`winnerId` fills `{winner}`).
 */
export interface ExplainItem {
  key: string;
  params?: Readonly<Record<string, string | number>>;
}

/** A line that moved points. `net` holds only the players it touched; every line's net sums to zero. */
export interface ExplainLine extends ExplainItem {
  net: Net;
}

/**
 * Why a round scored the way it did: the rules in force, then the steps. The lines' nets add up to exactly the round's
 * result (the room checks this and drops the breakdown rather than show one that disagrees with the totals).
 */
export interface Explanation {
  rules: ExplainItem[];
  lines: ExplainLine[];
}

/** Add a pair payment (`from` pays `to`) as a line. */
export function payLine(item: ExplainItem, from: string, to: string, amount: number): ExplainLine {
  return { ...item, net: { [from]: 0 - amount, [to]: amount } };
}

/**
 * The only contract between the core and a game. A new game is one folder under src/games/<id>/
 * that exports a GameModule. The core never imports a specific game.
 *
 * Rules for implementers:
 * - `score` is a pure function: same inputs, same output, no I/O, no Date, no randomness.
 * - Amounts are safe integers in the smallest unit (points, chips or minor currency units).
 * - The returned Net must sum to exactly zero and contain every player id.
 */
export interface GameModule<Setup = unknown, Input = unknown> {
  /** Stable machine id, e.g. "pusoy-dos". Used in saved logs, so never rename it. */
  readonly id: string;
  /** Player counts the game supports. */
  readonly playerCounts: readonly number[];
  /** Default host options for a given player count. Must be JSON-serialisable. */
  defaultSetup(playerCount: number): Setup;
  /** Human-readable problems with host options for a player count. Empty array means valid. The value is
   *  untrusted JSON, so implementations must check types, not assume them. */
  validateSetup(setup: unknown, playerCount: number): string[];
  /** Human-readable problems with a round input. Empty array means valid. */
  validate(setup: Setup, players: readonly string[], input: Input): string[];
  /** Zero-sum result of one round. */
  score(setup: Setup, players: readonly string[], input: Input): Net;
  /** Optional: how `score` got its result, for the points history everyone can read. Pure, like `score`. */
  explain?(setup: Setup, players: readonly string[], input: Input): Explanation;
}
