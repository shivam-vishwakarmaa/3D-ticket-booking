import { describe, expect, it } from 'vitest';
import { STAGE } from '../scene/dimensions';
import { PRICE_CATEGORIES } from './priceCategories';
import { createSeatLayout } from './seatLayout';
import { crescentArena, findVenue, VENUES } from './venues';

/** The outer screens reach this far to each side of the stage. */
const SCREEN_EDGE = 29;

describe.each(VENUES)('$name', (venue) => {
  const layout = createSeatLayout(venue);
  const seats = Array.from({ length: layout.count }, (_, i) => ({
    x: layout.positions[i * 3]!,
    y: layout.positions[i * 3 + 1]!,
    z: layout.positions[i * 3 + 2]!,
  }));

  it('has seats in every price category, cheaper from first to last', () => {
    const used = new Set(layout.rows.map(({ category }) => category));
    expect(used.size).toBe(PRICE_CATEGORIES.length);
    const prices = PRICE_CATEGORIES.map(({ id }) => venue.prices[id]);
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
  });

  it('gives every row its own name', () => {
    const names = layout.rows.map(({ section, row }) => `${section}-${row}`);
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps the floor seats on the floor', () => {
    const { radiusX, radiusZ } = venue.floor;
    for (const { x, y, z } of seats) {
      if (y === 0) expect((x / radiusX) ** 2 + (z / radiusZ) ** 2).toBeLessThan(1);
    }
  });

  it('has no seats on the stage or behind its screens', () => {
    const front = venue.stageZ + STAGE.depth / 2;
    for (const { x, z } of seats) {
      expect(Math.abs(x) < SCREEN_EDGE && z < front).toBe(false);
    }
  });

  it('leaves room between one stand and the next', () => {
    venue.stands.reduce((lower, upper) => {
      expect(upper.offset).toBeGreaterThan(lower.offset + lower.rows * lower.rowDepth);
      expect(upper.baseHeight).toBeGreaterThan(lower.baseHeight + lower.rows * lower.rowRise);
      return upper;
    });
  });
});

describe('findVenue', () => {
  it('finds a venue by its id, or uses the first one', () => {
    expect(findVenue('lantern-hall').name).toBe('Lantern Hall');
    expect(findVenue('closed-down')).toBe(crescentArena);
  });
});
