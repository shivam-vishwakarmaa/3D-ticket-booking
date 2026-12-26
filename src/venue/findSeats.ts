import type { SeatLayout, VenueConfig } from './types';

export interface SeatSearch {
  layout: SeatLayout;
  /** The view from each seat, from 0 to 100. */
  scores: Float32Array;
  prices: VenueConfig['prices'];
  isFree: (seat: number) => boolean;
  partySize: number;
  /** The most to pay for each seat, or null for any price. */
  maxPrice: number | null;
}

export interface SeatGroup {
  section: string;
  /** Neighbouring seats in one row. */
  seats: readonly number[];
  /** The view from the worst of these seats, so nobody gets a bad surprise. */
  score: number;
}

/**
 * Finds neighbouring free seats with the best view, best first. Each section
 * appears once, because otherwise every result would be almost the same place.
 */
export function findSeats(search: SeatSearch, limit = 3): SeatGroup[] {
  const { layout, scores, prices, isFree, partySize, maxPrice } = search;
  const bestBySection = new Map<string, SeatGroup>();

  for (const { section, category, firstSeat, seatCount } of layout.rows) {
    if (maxPrice !== null && prices[category] > maxPrice) continue;

    let freeInARow = 0;
    for (let seat = firstSeat; seat < firstSeat + seatCount; seat++) {
      freeInARow = isFree(seat) ? freeInARow + 1 : 0;
      if (freeInARow < partySize) continue;

      const first = seat - partySize + 1;
      let score = Infinity;
      for (let other = first; other <= seat; other++) {
        score = Math.min(score, scores[other]!);
      }

      if (score > (bestBySection.get(section)?.score ?? -1)) {
        const seats = Array.from({ length: partySize }, (_, i) => first + i);
        bestBySection.set(section, { section, seats, score });
      }
    }
  }

  return [...bestBySection.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}
