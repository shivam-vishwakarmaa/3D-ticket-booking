import { describe, expect, it } from 'vitest';
import { seededRandom } from '../testing/seededRandom';
import { findSeats, type SeatSearch } from './findSeats';
import type { SeatLayout, SeatRow } from './types';

const rows: SeatRow[] = [
  { section: 'F1', row: 'A', category: 'front', firstSeat: 0, seatCount: 5 },
  { section: 'F1', row: 'B', category: 'front', firstSeat: 5, seatCount: 5 },
  { section: '101', row: 'A', category: 'value', firstSeat: 10, seatCount: 5 },
  { section: '201', row: 'A', category: 'budget', firstSeat: 15, seatCount: 5 },
];
const layout = {
  count: 20,
  rows,
  positions: new Float32Array(60),
  yaws: new Float32Array(20),
  stageZ: 0,
} satisfies SeatLayout;
const prices = { front: 12_000, premium: 8_000, standard: 5_000, value: 3_000, budget: 1_500 };

// Later seats are worse, except that seat 7 has a great view.
const scores = Float32Array.from({ length: 20 }, (_, seat) => (seat === 7 ? 99 : 90 - seat));

const find = (options: Partial<SeatSearch>, limit?: number) =>
  findSeats(
    { layout, scores, prices, isFree: () => true, partySize: 2, maxPrice: null, ...options },
    limit,
  );

describe('findSeats', () => {
  it('ranks the best group of each section', () => {
    expect(find({}).map(({ section, seats }) => [section, seats])).toEqual([
      ['F1', [0, 1]],
      ['101', [10, 11]],
      ['201', [15, 16]],
    ]);
  });

  it('judges a group by its worst seat', () => {
    // On its own seat 7 is best, but its neighbours are worse than 0 and 1.
    expect(find({ partySize: 1 })[0]?.seats).toEqual([7]);
    expect(find({ partySize: 2 })[0]).toMatchObject({ seats: [0, 1], score: 89 });
  });

  it('respects the highest price', () => {
    expect(find({ maxPrice: 3_000 }).map(({ section }) => section)).toEqual(['101', '201']);
    expect(find({ maxPrice: 1_000 })).toEqual([]);
  });

  it('never splits a group around a taken seat or across two rows', () => {
    const isFree = (seat: number) => seat !== 1 && seat !== 3;
    // Row A has only single seats left, and seats 4 and 5 are in different rows.
    expect(find({ isFree })[0]?.seats).toEqual([5, 6]);
  });

  it('finds nothing when the group is too big', () => {
    expect(find({ partySize: 6 })).toEqual([]);
  });

  it('agrees with a slow search that tries everything', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const random = seededRandom(seed);
      const randomScores = Float32Array.from({ length: 20 }, () => random() * 100);
      const free = Array.from({ length: 20 }, () => random() < 0.6);
      const partySize = 1 + Math.floor(random() * 3);

      let best = -1;
      for (const { firstSeat, seatCount } of rows) {
        for (let first = firstSeat; first + partySize <= firstSeat + seatCount; first++) {
          const group = Array.from({ length: partySize }, (_, i) => first + i);
          if (!group.every((seat) => free[seat])) continue;
          best = Math.max(best, Math.min(...group.map((seat) => randomScores[seat]!)));
        }
      }

      const [top] = find({ scores: randomScores, isFree: (seat) => free[seat]!, partySize });
      expect(top?.score ?? -1).toBe(best);
    }
  });
});
