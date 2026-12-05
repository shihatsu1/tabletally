import type { ExplainItem, Explanation, Net } from '../../core/game';

/** Stable category labels; pair comparisons deliberately retain their full descriptions. */
export const payoutLabels: Record<string, string> = {
  'ex.ti.base.normal': 'payout.normal', 'ex.ti.base.tongits': 'payout.tongits',
  'ex.ti.base.challenge': 'payout.challenge', 'ex.ti.base.folded': 'payout.folded',
  'ex.ti.aces': 'payout.aces', 'ex.ti.secrets': 'payout.secrets',
  'ex.ti.longRuns': 'payout.longRuns', 'ex.ti.sagasa': 'payout.sagasa',
  'ex.ti.pot': 'payout.pot', 'ex.ti.burned': 'payout.burned',
  'ex.pd.pays': 'payout.payments', 'ex.pd.cardsLeft': 'payout.cardsLeft',
  'ex.pd.penalty': 'payout.penalty', 'ex.pd.pairwise': 'payout.penalty',
  'ex.pd.placement': 'payout.placement', 'ex.pk.net': 'payout.chips',
};

export function payoutRows(explain: Explanation, playerIds: readonly string[], delta: Net, shortLabelOf: (key: string) => string | null | undefined): {
  rows: { id: string; labelKey: string | null; item: ExplainItem; cells: Record<string, number> }[];
  total: Record<string, number>;
  reconciled: boolean;
} {
  const rows: { id: string; labelKey: string | null; item: ExplainItem; cells: Record<string, number> }[] = [];
  const grouped = new Map<string, typeof rows[number]>();
  for (const [index, line] of explain.lines.entries()) {
    if (!Object.values(line.net).some((v) => v !== 0)) continue;
    const labelKey = shortLabelOf(line.key) ?? null;
    let row = labelKey ? grouped.get(line.key) : undefined;
    if (!row) {
      row = { id: `${line.key}:${index}`, labelKey, item: line, cells: Object.fromEntries(playerIds.map((id) => [id, 0])) };
      rows.push(row);
      if (labelKey) grouped.set(line.key, row);
    }
    for (const id of playerIds) row.cells[id] = (row.cells[id] ?? 0) + (line.net[id] ?? 0);
  }
  const movedRows = rows.filter((row) => Object.values(row.cells).some((v) => v !== 0));
  const total = Object.fromEntries(playerIds.map((id) => [id, delta[id] ?? 0]));
  const reconciled = playerIds.every((id) => movedRows.reduce((sum, row) => sum + (row.cells[id] ?? 0), 0) === total[id])
    && Object.entries(delta).every(([id, value]) => playerIds.includes(id) || value === 0)
    && explain.lines.every((line) => Object.entries(line.net).every(([id, value]) => playerIds.includes(id) || value === 0));
  return { rows: movedRows, total, reconciled };
}
