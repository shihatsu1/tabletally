export type SeatEdge = 'left' | 'top' | 'right' | 'mine';
/** Opponents follow engine turn order, starting immediately after the viewer. Clockwise puts the next player on the viewer's left; counter-clockwise (Tong-its) puts them on the viewer's right. */
export function seatPlacement(ids: readonly string[], you: string | null, counterClockwise = false): { id: string; edge: SeatEdge; index: number }[] {
  if (!ids.length) return [];
  const mine = Math.max(0, you === null ? 0 : ids.indexOf(you));
  const opponents = [...ids.slice(mine + 1), ...ids.slice(0, mine)];
  const edges: SeatEdge[] = opponents.length === 1 ? ['top'] : opponents.length === 2 ? ['left', 'right']
    : opponents.length === 3 ? ['left', 'top', 'right'] : opponents.length === 4 ? ['left', 'top', 'top', 'right']
    : ['left', 'left', 'top', 'right', 'right'];
  if (counterClockwise) edges.reverse();
  const counts: Partial<Record<SeatEdge, number>> = {};
  return [...opponents.map((id, i) => {
    const edge = edges[i] ?? 'top';
    const index = counts[edge] ?? 0;
    counts[edge] = index + 1;
    return { id, edge, index };
  }), { id: ids[mine]!, edge: 'mine', index: 0 }];
}
