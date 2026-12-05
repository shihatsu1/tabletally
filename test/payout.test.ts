import { describe, expect, it } from 'vitest';
import { tongIts, PRESETS, type TongItsInput } from '../src/games/tong-its';
import { pusoyDos } from '../src/games/pusoy-dos';
import { payoutLabels, payoutRows } from '../src/web/lib/payout';

const players = ['A', 'B', 'C'];
const label = (key: string) => payoutLabels[key];

describe('payout rows', () => {
  const setup = { ...PRESETS['tongits-go'] };
  const cases: { name: string; input: TongItsInput; keys: string[] }[] = [
    { name: 'normal win', input: { winner: 'A', ending: 'normal', stake: 10 }, keys: ['ex.ti.base.normal'] },
    { name: 'Tong-its and extras', input: { winner: 'A', ending: 'tongits', stake: 5, aces: 2, secrets: 1, potDeals: 3 }, keys: ['ex.ti.base.tongits', 'ex.ti.aces', 'ex.ti.secrets', 'ex.ti.pot'] },
    { name: 'challenge with a folder', input: { winner: 'A', ending: 'challenge', stake: 5, folded: ['B'] }, keys: ['ex.ti.base.challenge', 'ex.ti.base.folded'] },
    { name: 'burned player', input: { winner: 'A', ending: 'normal', stake: 5, burned: ['B'] }, keys: ['ex.ti.base.normal', 'ex.ti.burned'] },
  ];
  for (const { name, input, keys } of cases) it(name, () => {
    expect(tongIts.validate(setup, players, input)).toEqual([]);
    const delta = tongIts.score(setup, players, input);
    const result = payoutRows(tongIts.explain!(setup, players, input), players, delta, label);
    expect(result.reconciled).toBe(true);
    expect(result.total).toEqual(delta);
    expect(result.rows.map((row) => row.item.key)).toEqual(keys);
    for (const id of players) expect(result.rows.reduce((n, row) => n + row.cells[id]!, 0)).toBe(delta[id]);
  });
  it('groups Pusoy Dos payments and detects a mismatched total', () => {
    const setup = pusoyDos.defaultSetup(3);
    const input = { winner: 'A', stake: 10 };
    const delta = pusoyDos.score(setup, players, input);
    const explanation = pusoyDos.explain!(setup, players, input);
    const result = payoutRows(explanation, players, delta, label);
    expect(result.reconciled).toBe(true);
    expect(result.rows).toHaveLength(1);
    expect(result.total).toEqual(delta);
    for (const id of players) expect(result.rows.reduce((n, row) => n + row.cells[id]!, 0)).toBe(delta[id]);
    expect(payoutRows(explanation, players, { ...delta, A: 999 }, label).reconciled).toBe(false);
  });
});
