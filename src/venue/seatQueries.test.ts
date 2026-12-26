import { describe, expect, it } from 'vitest';
import { createSeatLayout } from './seatLayout';
import { describeSeat, nearestSeat, seatPosition } from './seatQueries';
import { crescentArena } from './venues';

const layout = createSeatLayout(crescentArena);

describe('describeSeat', () => {
  it('names the first and last seat of every row correctly', () => {
    for (const { section, row, firstSeat, seatCount } of layout.rows) {
      expect(describeSeat(layout, firstSeat)).toMatchObject({ section, row, number: 1 });
      expect(describeSeat(layout, firstSeat + seatCount - 1)).toMatchObject({
        section,
        row,
        number: seatCount,
      });
    }
  });

  it('puts the front floor row closer to the stage than the upper stand', () => {
    const front = describeSeat(layout, 0).distanceToStage;
    const back = describeSeat(layout, layout.count - 1).distanceToStage;
    expect(front).toBeLessThan(back);
  });

  it('rejects seats that do not exist', () => {
    expect(() => describeSeat(layout, -1)).toThrow(RangeError);
    expect(() => describeSeat(layout, layout.count)).toThrow(RangeError);
  });
});

describe('nearestSeat', () => {
  it('finds a seat from a point beside it', () => {
    for (const seat of [0, 9_000, layout.count - 1]) {
      const { x, y, z } = seatPosition(layout, seat);
      expect(nearestSeat(layout, { x: x + 0.1, y, z: z + 0.1 }, 1.5)).toBe(seat);
    }
  });

  it('returns null when no seat is within reach', () => {
    expect(nearestSeat(layout, { x: 0, y: 200, z: 0 }, 1.5)).toBeNull();
  });
});
