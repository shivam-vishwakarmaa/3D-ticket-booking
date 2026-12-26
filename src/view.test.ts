import { describe, expect, it } from 'vitest';
import { ARENA, goBack, pickSeat, type View } from './view';

const choosing: View = { type: 'choosing', first: 1 };
const comparison: View = { type: 'comparison', seats: [1, 2] };

describe('pickSeat', () => {
  it('sits in the seat', () => {
    expect(pickSeat(ARENA, 5)).toEqual({ type: 'seat', seat: 5 });
    expect(pickSeat({ type: 'seat', seat: 1 }, 5)).toEqual({ type: 'seat', seat: 5 });
    expect(pickSeat(comparison, 5)).toEqual({ type: 'seat', seat: 5 });
  });

  it('completes a comparison, keeping the first seat first', () => {
    expect(pickSeat(choosing, 5)).toEqual({ type: 'comparison', seats: [1, 5] });
  });

  it('does not compare a seat with itself', () => {
    expect(pickSeat(choosing, 1)).toBe(choosing);
  });
});

describe('goBack', () => {
  it('returns to the first seat when no second one was chosen', () => {
    expect(goBack(choosing)).toEqual({ type: 'seat', seat: 1 });
  });

  it('returns to the arena from anywhere else', () => {
    expect(goBack({ type: 'seat', seat: 1 })).toBe(ARENA);
    expect(goBack(comparison)).toBe(ARENA);
    expect(goBack(ARENA)).toBe(ARENA);
  });
});
