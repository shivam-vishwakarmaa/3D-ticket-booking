import { describe, expect, it } from 'vitest';
import { compareSeats, describeAngle } from './compareSeats';

const seat = (name: string, price: number, distanceToStage: number) => ({
  name,
  price,
  distanceToStage,
});

describe('compareSeats', () => {
  it('says what the extra money buys, whichever seat comes first', () => {
    const near = seat('A', 8_000, 40);
    const far = seat('B', 3_000, 100);
    const expected = 'The stage looks 2.5 times bigger from A, for ₹5,000 more.';
    expect(compareSeats(near, far)).toBe(expected);
    expect(compareSeats(far, near)).toBe(expected);
  });

  it('points out a seat that is both closer and cheaper', () => {
    expect(compareSeats(seat('A', 3_000, 50), seat('B', 5_000, 100))).toBe(
      'The stage looks 2.0 times bigger from A, and it costs ₹2,000 less.',
    );
  });

  it('handles equal prices', () => {
    expect(compareSeats(seat('A', 3_000, 50), seat('B', 3_000, 100))).toBe(
      'The stage looks 2.0 times bigger from A, for the same price.',
    );
  });

  it('names the cheaper seat when the views are alike', () => {
    expect(compareSeats(seat('A', 8_000, 50), seat('B', 5_000, 52))).toBe(
      'The stage looks about the same size from both seats, but B costs ₹3,000 less.',
    );
    expect(compareSeats(seat('A', 5_000, 50), seat('B', 5_000, 52))).toBe(
      'The stage looks about the same size from both seats, and they cost the same.',
    );
  });
});

describe('describeAngle', () => {
  it('uses plain words', () => {
    expect([0, 14, 15, 39, 40, 90].map(describeAngle)).toEqual([
      'Straight on',
      'Straight on',
      'Slightly to the side',
      'Slightly to the side',
      'From the side',
      'From the side',
    ]);
  });
});
