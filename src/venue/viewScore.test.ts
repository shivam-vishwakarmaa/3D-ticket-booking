import { describe, expect, it } from 'vitest';
import { createSeatLayout } from './seatLayout';
import { crescentArena } from './venues';
import { describeClearness, scoreViews } from './viewScore';

const layout = createSeatLayout(crescentArena);
const { scores, clearness } = scoreViews(layout);

/** The middle seat of a row. */
function middle(section: string, row: string): number {
  const found = layout.rows.find((other) => other.section === section && other.row === row)!;
  return found.firstSeat + Math.floor(found.seatCount / 2);
}

describe('scoreViews', () => {
  it('stays between 0 and 100 for every seat', () => {
    for (const score of scores) {
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it('gives the front row in the middle the best view', () => {
    expect(scores[middle('F2', 'A')]).toBeCloseTo(Math.max(...scores), 0);
  });

  it('prefers closer seats when nothing else changes', () => {
    expect(scores[middle('F2', 'C')]).toBeGreaterThan(scores[middle('F8', 'C')]!);
    expect(scores[middle('108', 'K')]).toBeGreaterThan(scores[middle('210', 'K')]!);
  });

  it('marks down seats beside the stage, though they are close', () => {
    // 101 is at the end of the stand and 104 is further round.
    expect(scores[middle('101', 'K')]).toBeLessThan(scores[middle('104', 'K')]!);
  });
});

describe('clearness', () => {
  it('is perfect in a front row, with nobody in the way', () => {
    expect(clearness[middle('F2', 'A')]).toBe(1);
  });

  it('notices the block ahead from the front row of a block behind it', () => {
    const clear = clearness[middle('F11', 'A')]!;
    expect(clear).toBeLessThan(0.8);
    // The walkway still helps, compared with sitting right behind someone.
    expect(clear).toBeGreaterThan(clearness[middle('F11', 'B')]!);
  });

  it('is good in the stands, because each row is higher', () => {
    expect(clearness[middle('108', 'K')]).toBe(1);
    expect(clearness[middle('210', 'K')]).toBe(1);
  });

  it('is poor on the flat floor behind other people', () => {
    expect(clearness[middle('F8', 'H')]).toBeLessThan(0.3);
  });
});

describe('describeClearness', () => {
  it('uses plain words', () => {
    expect([1, 0.5, 0].map(describeClearness)).toEqual([
      'Clear view',
      'Partly blocked by the row in front',
      'Often blocked by the row in front',
    ]);
  });
});
