import { describe, expect, it } from 'vitest';
import { toStage } from '../src/web/lib/stage';
import { seatPlacement } from '../src/web/lib/seat-placement';

describe('stage coordinates', () => {
  it('keeps window coordinates without rotation', () => {
    expect(toStage({ x: 120, y: 40 }, false, 375)).toEqual({ x: 120, y: 40 });
  });
  it('inverts the clockwise stage transform for points', () => {
    expect(toStage({ x: 335, y: 120 }, true, 375)).toEqual({ x: 120, y: 40 });
    expect(toStage({ x: 0, y: 667 }, true, 375)).toEqual({ x: 667, y: 375 });
  });
  it('reads native DOMRect-style inherited geometry without rotation', () => {
    const rect = Object.create({ left: 50, top: 30, width: 80, height: 120 }) as { left: number; top: number; width: number; height: number };
    expect(toStage(rect, false, 667)).toEqual({ left: 50, top: 30, width: 80, height: 120 });
  });
  it('maps all rectangle edges and swaps dimensions', () => {
    const rect = { left: 275, top: 20, width: 60, height: 90 };
    expect(toStage(rect, true, 375)).toEqual({ left: 20, top: 40, width: 90, height: 60 });
    expect(toStage(rect, false, 375)).toEqual(rect);
  });
});

describe('seats around your table', () => {
  it('starts with the player after you, wrapping around the turn order', () => {
    expect(seatPlacement(['a', 'b', 'c', 'd'], 'c')).toEqual([
      { id: 'd', edge: 'left', index: 0 }, { id: 'a', edge: 'top', index: 0 },
      { id: 'b', edge: 'right', index: 0 }, { id: 'c', edge: 'mine', index: 0 },
    ]);
  });
  it('places two opposite and three on the sides', () => {
    expect(seatPlacement(['a', 'b'], 'a').map(p => p.edge)).toEqual(['top', 'mine']);
    expect(seatPlacement(['a', 'b', 'c'], 'a').map(p => p.edge)).toEqual(['left', 'right', 'mine']);
  });
  it('gives every seat a unique place through the six-player maximum', () => {
    for (let n = 2; n <= 6; n++) {
      const ids = Array.from({ length: n }, (_, i) => String(i));
      const seats = seatPlacement(ids, '0');
      expect(seats.map(p => p.id).sort()).toEqual([...ids].sort());
      expect(new Set(seats.map(p => `${p.edge}:${p.index}`)).size).toBe(n);
    }
  });
  it('uses the first seat as the viewpoint for spectators and handles empty rooms', () => {
    // counter-clockwise (Tong-its): the player after me is on my right
    expect(seatPlacement(['a', 'b', 'c'], 'a', true).map(p => [p.id, p.edge])).toEqual([['b', 'right'], ['c', 'left'], ['a', 'mine']]);
    expect(seatPlacement([], null)).toEqual([]);
    expect(seatPlacement(['a', 'b'], null)).toEqual(seatPlacement(['a', 'b'], 'a'));
  });
});
