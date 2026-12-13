/** Movements inferred exclusively from the two views the current viewer is allowed to see. */
export interface Movement { from: string; to: string; card?: number | null; coin?: number; pulse?: boolean; deal?: boolean; dealIndex?: number; dealCount?: number; action?: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin' }
type View = Record<string, any>;
const seat = (id: string, you: string | null) => id === you ? 'hand' : `seat:${id}`;

export function movements(game: string, before: View, after: View): Movement[] {
  const out: Movement[] = [];
  const you = after.you as string | null;
  const players: string[] = after.players ?? [];
  if (game === 'tong-its') {
    const actor = before.turn as string;
    const source = seat(actor, you);
    if (after.stockCount < before.stockCount) {
      const drawn = actor === you ? (after.hand as number[]).find(c => !(before.hand as number[]).includes(c)) ?? null : null;
      out.push({ from: 'stock', to: source, card: drawn });
    }
    const taken = after.discards.length < before.discards.length ? before.discards.at(-1) : undefined;
    const takenMeld = taken === undefined ? undefined : after.melds.find((m: View) => m.cards.includes(taken));
    if (taken !== undefined && !takenMeld) out.push({ from: 'discard', to: source, card: taken });
    if (after.discards.length > before.discards.length) out.push({ from: source, to: 'discard', card: after.discards.at(-1) ?? null });
    for (const meld of after.melds) {
      const old = before.melds.find((m: View) => m.id === meld.id);
      const added: number[] = meld.cards.filter((c: number) => !old?.cards.includes(c));
      if (added.length) for (const card of added) out.push({ from: card === taken ? 'discard' : source, to: `meld:${meld.id}`, card });
      else if (!old && meld.hidden) for (let i = 0; i < meld.size; i++) out.push({ from: source, to: `meld:${meld.id}`, card: null });
    }
    if (!before.done && after.done) for (const id of players.filter(id => id !== you)) for (const card of after.hands?.[id] ?? []) out.push({ from: `seat:${id}`, to: 'reveal', card });
  } else if (game === 'pusoy-dos') {
    if (after.lead && (before.lead?.by !== after.lead.by || JSON.stringify(before.lead?.cards) !== JSON.stringify(after.lead.cards))) {
      for (const card of after.lead.cards) out.push({ from: seat(after.lead.by, you), to: 'played', card });
    }
    for (const id of after.passed) if (!before.passed.includes(id)) out.push({ from: `seat:${id}`, to: `seat:${id}`, pulse: true });
    // everyone passed: the pile goes to whoever won the trick
    if (before.lead && !after.lead) for (const card of before.lead.cards) out.push({ from: 'played', to: seat(before.lead.by, you), card });
    if (!before.done && after.done) for (const id of players.filter(id => id !== you)) for (const card of after.hands?.[id] ?? []) out.push({ from: `seat:${id}`, to: 'reveal', card });
  } else if (game === 'poker') {
    const actor = before.toAct as string | null;
    const oldActor = actor ? before.seat[actor] : null;
    const newActor = actor ? after.seat[actor] : null;
    if (actor && oldActor && newActor) {
      const winnings = (after.wins ?? []).filter((win: View) => win.id === actor).reduce((sum: number, win: View) => sum + win.amount, 0);
      const paid = Math.max(0, oldActor.stack - newActor.stack + winnings);
      const highest = Math.max(0, ...players.map(id => before.seat[id]?.bet ?? 0));
      const action = !oldActor.folded && newActor.folded ? 'fold' : newActor.allIn || (paid > 0 && paid >= oldActor.stack) ? 'allin' : paid === 0 ? 'check' : oldActor.bet + paid > highest ? (highest === 0 ? 'bet' : 'raise') : 'call';
      out.push({ from: `seat:${actor}`, to: `seat:${actor}`, action });
    }
    for (const card of (after.board as number[]).slice(before.board.length)) out.push({ from: 'stock', to: 'board', card });
    for (const id of players) {
      const old = before.seat[id], next = after.seat[id];
      if (!old || !next) continue;
      const winnings = (after.wins ?? []).filter((win: View) => win.id === id).reduce((sum: number, win: View) => sum + win.amount, 0);
      const paid = Math.max(0, old.stack - next.stack + winnings);
      if (paid > 0) out.push({ from: `seat:${id}`, to: 'pot', coin: paid });
      if (!old.folded && next.folded) out.push({ from: seat(id, you), to: 'stock', card: null });
    }
    if (!before.done && after.done) for (const id of players) for (const card of (after.seat[id]?.shown ?? []) as number[]) out.push({ from: `seat:${id}`, to: `reveal:${id}`, card });
    if (!before.done && after.done) for (const win of after.wins ?? []) if (win.amount > 0) out.push({ from: 'pot', to: `seat:${win.id}`, coin: win.amount });
  } else if (game === 'pusoy') {
    for (const id of players) if (before.waiting.includes(id) && !after.waiting.includes(id)) out.push({ from: seat(id, you), to: `seat:${id}`, card: null });
    if (!before.done && after.done) for (const id of players) {
      const entry = after.reveal?.[id];
      if (entry?.arrangement) for (const card of [...entry.arrangement.front, ...entry.arrangement.middle, ...entry.arrangement.back]) out.push({ from: `seat:${id}`, to: 'reveal', card });
    }
  }
  return out;
}

/** Round-robin backs for every seat; only the viewer's private cards may have faces. */
export function dealMovements(view: View): Movement[] {
  const own: number[] = view.hand ?? view.hole ?? view.cards ?? [];
  const count = (id: string) => id === view.you ? own.length : view.counts?.[id] ?? (view.hole ? 2 : own.length || 13);
  const out: Movement[] = [];
  const max = Math.max(0, ...view.players.map(count));
  for (let i = 0; i < max; i++) for (const id of view.players as string[]) {
    if (i < count(id)) out.push({ from: 'stock', to: seat(id, view.you), card: id === view.you ? own[i]! : null, deal: true, dealIndex: i, dealCount: count(id) });
  }
  return out;
}

/** Presentation only: animate the recorded net, without deriving or changing any score. */
export function payoutMovements(delta: Record<string, number>): Movement[] {
  const losers = Object.entries(delta).filter(([, n]) => n < 0).map(([id, n]) => ({ id, left: -n }));
  const out: Movement[] = [];
  for (const [winner, amount] of Object.entries(delta).filter(([, n]) => n > 0)) {
    let left = amount;
    for (const loser of losers) {
      const coin = Math.min(left, loser.left);
      if (coin > 0) out.push({ from: `seat:${loser.id}`, to: `seat:${winner}`, coin });
      loser.left -= coin;
      left -= coin;
      if (!left) break;
    }
  }
  return out;
}

/** Finished views clear `fight`. Recover only terminal answers the public result proves. */
export function fightReplies(before: View, after: View): Record<string, 'fold' | 'challenge'> {
  const replies: Record<string, 'fold' | 'challenge'> = { ...(after.fight?.replies ?? before.fight?.replies ?? {}) };
  if (!after.done || !before.fight || !before.toAct) return replies;
  if (after.end?.ending === 'normal' || after.end?.folded?.includes(before.toAct)) replies[before.toAct] = 'fold';
  else if (after.end?.ending === 'challenge' && (!Object.values(replies).includes('challenge') || after.end.winner === before.toAct)) replies[before.toAct] = 'challenge';
  return replies;
}
