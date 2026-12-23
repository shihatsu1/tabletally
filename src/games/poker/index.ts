import { MAX_AMOUNT, convertZeroSum } from '../../core/integer';
import type { ExplainLine, Explanation, GameModule, Net } from '../../core/game';
import { has, isInt, isRecord } from '../../core/check';

/**
 * Poker scoring. See docs/rules/poker.md. The app plays no-limit Hold'em with play chips (engine.ts); each
 * finished hand becomes one round here: every player's stack at the start of the hand is their "buy-in"
 * (a busted player's re-buy is a second entry) and their stack at the end is their "cash-out". Chips in
 * must equal chips out; the scorer still accepts an `adjustTo` player for a difference, as a safety net.
 *
 *   net chips = cash-out - sum of buy-ins   (+ the difference, for the player it is assigned to)
 *   units     = the session's chips converted once with the integer ratio `chips : moneyUnits`:
 *               convert(prior + net) - convert(prior), where `prior` is everyone's net chips from the
 *               earlier hands. Small wins carry forward across hands. Seats sitting out keep their
 *               previous score, with any difference assigned to active seats.
 */
export interface PokerSetup {
  /** `chips` chips are worth `moneyUnits` of the room's unit. Two integers keep the math exact. */
  chips: number;
  moneyUnits: number;
  /** The usual buy-in, offered as the default for a first buy-in and each rebuy. */
  buyIn: number;
  /** Blinds in chips, used when playing in the app (no-limit Texas Hold'em with play chips). Optional so older rooms stay valid. */
  smallBlind?: number;
  bigBlind?: number;
}

export interface PokerInput {
  /** Every buy-in and rebuy in chips. An empty list marks a seat that sat out this hand. */
  buyIns: Record<string, number[]>;
  /** Final stack for each player, in chips (0 if they lost everything). */
  cashOuts: Record<string, number>;
  /** Whoever absorbs a chips-in vs chips-out difference. Required when the totals differ. */
  adjustTo?: string;
  /** Net chips per player from the earlier hands of this session (zero-sum). Absent for the first hand. */
  prior?: Record<string, number>;
  /** The actual running scores when the previous hand froze any sitting-out seats. */
  priorUnits?: Record<string, number>;
  /** How many hands came before this one; moves the tie-break seat along so no seat always gets it. */
  seq?: number;
}

export const MAX_CHIPS = 1_000_000_000;
export const MAX_ENTRIES = 30;


export function defaultSetup(): PokerSetup {
  return { chips: 1, moneyUnits: 1, buyIn: 100, smallBlind: 1, bigBlind: 2 };
}

/** The blinds a table plays with: the chosen ones, or about 2% of the buy-in for the big blind. */
export function blindsOf(setup: PokerSetup): { sb: number; bb: number } {
  const bb = setup.bigBlind ?? Math.max(2, Math.round(setup.buyIn / 50));
  return { sb: setup.smallBlind ?? Math.max(1, Math.floor(bb / 2)), bb };
}

export interface Analysis {
  /** Sum of all buy-ins. */
  chipsIn: number;
  chipsOut: number;
  /** chipsIn - chipsOut. Positive means chips are missing, negative means extra chips came out. */
  difference: number;
  /** Net chips per player, after any adjustment. */
  netChips: Record<string, number>;
  /** Total each player put in. */
  put: Record<string, number>;
}

/** Totals for a round in chips. Pure; the validators must have passed first. */
export function analyze(players: readonly string[], input: PokerInput): Analysis {
  const own = <T>(rec: Record<string, T>, id: string): T | undefined => (has(rec, id) ? rec[id] : undefined);
  const paid = players.map((id) => (own(input.buyIns, id) ?? []).reduce((s, n) => s + n, 0));
  const out = players.map((id) => own(input.cashOuts, id) ?? 0);
  const chipsIn = paid.reduce((s, n) => s + n, 0);
  const chipsOut = out.reduce((s, n) => s + n, 0);
  const difference = chipsIn - chipsOut;
  // Object.fromEntries defines own properties, so even an id such as "__proto__" keeps its amount.
  const put = Object.fromEntries(players.map((id, i) => [id, paid[i] as number]));
  const netChips = Object.fromEntries(players.map((id, i) => [id, (out[i] as number) - (paid[i] as number) + (input.adjustTo === id ? difference : 0)]));
  return { chipsIn, chipsOut, difference, netChips, put };
}

export function priorUnitsOf(setup: PokerSetup, players: readonly string[], input: PokerInput): number[] {
  const { priorUnits } = input;
  return priorUnits
    ? players.map((id) => priorUnits[id] as number)
    : convertZeroSum(players.map((id) => input.prior && has(input.prior, id) ? input.prior[id] as number : 0), setup, (input.seq ?? 0) - 1);
}

export const poker: GameModule<PokerSetup, PokerInput> = {
  id: 'poker',
  playerCounts: [2, 3, 4, 5, 6, 7, 8, 9, 10],

  defaultSetup: () => defaultSetup(),

  validateSetup(raw) {
    if (!isRecord(raw)) return ['options must be an object'];
    const problems: string[] = [];
    if (!isInt(raw.chips) || raw.chips < 1 || raw.chips > MAX_CHIPS) problems.push(`chips must be 1 to ${MAX_CHIPS}`);
    if (!isInt(raw.moneyUnits) || raw.moneyUnits < 1 || raw.moneyUnits > MAX_CHIPS) problems.push(`money units must be 1 to ${MAX_CHIPS}`);
    if (!isInt(raw.buyIn) || raw.buyIn < 1 || raw.buyIn > MAX_CHIPS) problems.push(`buy-in must be 1 to ${MAX_CHIPS}`);
    for (const key of ['smallBlind', 'bigBlind'] as const) {
      const v = raw[key];
      if (v !== undefined && (!isInt(v) || v < 1 || v > MAX_CHIPS)) problems.push(`${key} must be 1 to ${MAX_CHIPS}`);
    }
    if (isInt(raw.smallBlind) && isInt(raw.bigBlind) && raw.smallBlind > raw.bigBlind) problems.push('the small blind cannot be more than the big blind');
    if (isInt(raw.bigBlind) && isInt(raw.buyIn) && raw.bigBlind > raw.buyIn) problems.push('the big blind cannot be more than the buy-in');
    return problems;
  },

  validate(setup, players, raw) {
    const input = raw as unknown;
    if (!isRecord(input)) return ['round must be an object'];
    const { buyIns, cashOuts, adjustTo } = input;
    if (!isRecord(buyIns) || !isRecord(cashOuts)) return ['buy-ins and cash-outs are required'];
    const problems: string[] = [];

    for (const [name, rec] of [['buy-ins', buyIns], ['cash-outs', cashOuts]] as const) {
      if (Object.keys(rec).some((k) => !players.includes(k))) problems.push(`${name} list an unknown player`);
    }
    for (const id of players) {
      const list = has(buyIns, id) ? buyIns[id] : undefined;
      if (!Array.isArray(list) || list.length > MAX_ENTRIES || !list.every((n) => isInt(n) && n >= 1 && n <= MAX_CHIPS)) {
        problems.push(`every player needs 1 to ${MAX_ENTRIES} buy-ins of 1 to ${MAX_CHIPS} chips`);
        break;
      }
    }
    for (const id of players) {
      const out = has(cashOuts, id) ? cashOuts[id] : undefined;
      if (!isInt(out) || out < 0 || out > MAX_CHIPS * MAX_ENTRIES) {
        problems.push('every player needs a cash-out of 0 or more chips');
        break;
      }
    }
    if (problems.length > 0) return problems;
    const sittingOut = players.filter((id) => (buyIns[id] as number[]).length === 0);
    if (players.length - sittingOut.length < 2) problems.push('at least two players must play');
    if (sittingOut.some((id) => cashOuts[id] !== 0 || adjustTo === id)) problems.push('a seat sitting out cannot receive chips');

    const a = analyze(players, input as unknown as PokerInput);
    if (adjustTo !== undefined && (typeof adjustTo !== 'string' || !players.includes(adjustTo))) {
      problems.push('the difference must be assigned to a player at the table');
    } else if (a.difference !== 0 && adjustTo === undefined) {
      problems.push(
        a.difference > 0
          ? `${a.difference} chips are missing: chips out must equal chips in`
          : `${-a.difference} extra chips came out: chips out must equal chips in`,
      );
    } else if (a.difference === 0 && adjustTo !== undefined) {
      problems.push('chips in equal chips out, so there is nothing to assign');
    }
    if (problems.length === 0 && Object.values(a.netChips).some((n) => Math.abs(n) > MAX_AMOUNT)) problems.push('round is too large');
    const { prior, priorUnits, seq } = input;
    for (const [label, earlier] of [['earlier chips', prior], ['earlier units', priorUnits]] as const) {
      if (earlier === undefined) continue;
      const vals = isRecord(earlier) ? players.map((id) => (has(earlier, id) ? earlier[id] : undefined)) : [];
      if (!isRecord(earlier) || Object.keys(earlier).some((k) => !players.includes(k)) || !vals.every((v) => isInt(v) && Math.abs(v) <= MAX_AMOUNT)) {
        problems.push(`${label} must list each player once`);
      } else if ((vals as number[]).reduce((x, y) => x + y, 0) !== 0) problems.push(`${label} must sum to zero`);
      else if (label === 'earlier chips' && players.some((id) => Math.abs((earlier[id] as number) + (a.netChips[id] as number)) > MAX_AMOUNT)) problems.push('round is too large');
    }
    if (seq !== undefined && (!isInt(seq) || seq < 0)) problems.push('hand number must be a whole number');
    return problems;
  },

  score(setup, players, input) {
    const a = analyze(players, input);
    const ratio = { chips: setup.chips, moneyUnits: setup.moneyUnits };
    const tie = input.seq ?? 0;
    const before = players.map((id) => (input.prior && has(input.prior, id) ? (input.prior[id] as number) : 0));
    const after = players.map((id, i) => (before[i] as number) + ((has(a.netChips, id) ? a.netChips[id] : 0) as number));
    // Use the recorded baseline after a sit-out hand. Otherwise the previous hand used the
    // ordinary whole-session conversion with the previous tie-break seat.
    const was = priorUnitsOf(setup, players, input);
    const now = convertZeroSum(after, ratio, tie);
    const units = now.map((u, i) => u - (was[i] as number));
    const sittingOut = players.filter((id) => has(input.buyIns, id) && input.buyIns[id]?.length === 0);
    if (sittingOut.length) {
      // Freeze these seats at their recorded scores. Share the rounding difference across
      // active seats, starting at the same rotating seat used for tied remainders.
      let remainder = 0;
      const active: number[] = [];
      for (let offset = 0; offset < players.length; offset++) {
        const i = (tie % players.length + offset) % players.length;
        if (sittingOut.includes(players[i] as string)) {
          remainder += units[i] as number;
          units[i] = 0;
        } else active.push(i);
      }
      const share = Math.trunc(remainder / active.length);
      const extra = remainder % active.length;
      active.forEach((i, rank) => {
        units[i] = (units[i] as number) + share + (rank < Math.abs(extra) ? Math.sign(extra) : 0);
      });
    }
    // Object.fromEntries defines own properties, so even an id such as "__proto__" keeps its amount.
    return Object.fromEntries(players.map((id, i) => [id, (units[i] as number) + 0])) as Net;
  },
  explain(setup, players, input): Explanation {
    const a = analyze(players, input);
    const delta = poker.score(setup, players, input);
    const rules = [
      { key: 'ex.pk.rule.ratio', params: { chips: setup.chips, units: setup.moneyUnits } },
      { key: 'ex.pk.rule.session' },
    ];
    if (players.some((id) => input.buyIns[id]?.length === 0)) rules.push({ key: 'ex.pk.rule.sitOut' });
    const lines: ExplainLine[] = players.map((id) => ({
      key: 'ex.pk.net',
      params: { playerId: id, put: a.put[id] as number, out: (input.cashOuts[id] as number) ?? 0, chips: a.netChips[id] as number, amount: delta[id] as number },
      net: { [id]: delta[id] as number },
    }));
    return { rules, lines };
  },
};
