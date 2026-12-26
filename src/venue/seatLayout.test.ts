import { describe, expect, it } from 'vitest';
import { measureArc } from './oval';
import { PRICE_CATEGORIES } from './priceCategories';
import { createSeatLayout, rowLetter, SEAT_SPACING } from './seatLayout';
import { crescentArena } from './venues';

const layout = createSeatLayout(crescentArena);

const position = (seat: number) => ({
  x: layout.positions[seat * 3]!,
  y: layout.positions[seat * 3 + 1]!,
  z: layout.positions[seat * 3 + 2]!,
});

describe('createSeatLayout', () => {
  it('creates an arena-sized number of seats', () => {
    expect(layout.count).toBeGreaterThan(20_000);
    expect(layout.positions).toHaveLength(layout.count * 3);
  });

  it('gives every seat to exactly one row, with no gaps', () => {
    let nextSeat = 0;
    for (const row of layout.rows) {
      expect(row.firstSeat).toBe(nextSeat);
      expect(row.seatCount).toBeGreaterThan(0);
      nextSeat += row.seatCount;
    }
    expect(nextSeat).toBe(layout.count);
  });

  it('never uses the same section and row twice', () => {
    const names = layout.rows.map(({ section, row }) => `${section}-${row}`);
    expect(new Set(names).size).toBe(names.length);
  });

  it('spaces neighbouring seats evenly, even on the curves', () => {
    let closest = Infinity;
    let furthest = 0;
    for (const row of layout.rows) {
      for (let seat = row.firstSeat + 1; seat < row.firstSeat + row.seatCount; seat++) {
        const a = position(seat - 1);
        const b = position(seat);
        const distance = Math.hypot(a.x - b.x, a.z - b.z);
        closest = Math.min(closest, distance);
        furthest = Math.max(furthest, distance);
      }
    }
    expect(closest).toBeGreaterThan(SEAT_SPACING - 0.01);
    expect(furthest).toBeLessThan(SEAT_SPACING + 0.01);
  });

  it('keeps floor seats inside the oval floor', () => {
    const { radiusX, radiusZ } = crescentArena.floor;
    for (const row of layout.rows.filter(({ section }) => section.startsWith('F'))) {
      for (const seat of [row.firstSeat, row.firstSeat + row.seatCount - 1]) {
        const { x, z } = position(seat);
        expect((x / radiusX) ** 2 + (z / radiusZ) ** 2).toBeLessThan(1);
      }
    }
  });

  it('uses every price category, and charges one price per section', () => {
    const bySection = new Map(layout.rows.map(({ section, category }) => [section, category]));
    for (const { section, category } of layout.rows) {
      expect(category).toBe(bySection.get(section));
    }
    expect(new Set(bySection.values()).size).toBe(PRICE_CATEGORIES.length);
  });

  it('charges the same on both sides of the stage', () => {
    const categoryOf = (section: string) =>
      layout.rows.find((row) => row.section === section)?.category;
    expect(categoryOf('101')).toBe(categoryOf('116'));
    expect(categoryOf('102')).toBe(categoryOf('115'));
    expect(categoryOf('201')).toBe(categoryOf('220'));
  });

  it('rejects a venue with a missing price category', () => {
    const broken = {
      ...crescentArena,
      floorBlocks: { ...crescentArena.floorBlocks, categories: ['front'] as const },
    };
    expect(() => createSeatLayout(broken)).toThrow('expected 4 price categories, got 1');
  });

  it('turns every seat towards the middle of the arena', () => {
    let facingAway = 0;
    for (const row of layout.rows.filter(({ section }) => !section.startsWith('F'))) {
      for (let seat = row.firstSeat; seat < row.firstSeat + row.seatCount; seat++) {
        const { x, z } = position(seat);
        const yaw = layout.yaws[seat]!;
        const towardsCentre = -Math.sin(yaw) * -x + -Math.cos(yaw) * -z;
        if (towardsCentre <= 0) facingAway++;
      }
    }
    expect(facingAway).toBe(0);
  });
});

describe('measureArc', () => {
  it('matches the known length of a circle', () => {
    const circle = measureArc({ radiusX: 10, radiusZ: 10 }, 0, Math.PI * 2);
    expect(circle.length).toBeCloseTo(Math.PI * 20, 2);
  });

  it('converts a distance to an angle and back', () => {
    const arc = measureArc({ radiusX: 42, radiusZ: 60 }, -2, 2);
    for (const distance of [0, 12.5, 100, arc.length]) {
      expect(arc.distanceAt(arc.angleAt(distance))).toBeCloseTo(distance, 6);
    }
  });
});

describe('prices', () => {
  it('fall from the first category to the last', () => {
    const prices = PRICE_CATEGORIES.map(({ id }) => crescentArena.prices[id]);
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
  });
});

describe('rowLetter', () => {
  it('carries on after Z', () => {
    expect([0, 25, 26, 51, 52].map(rowLetter)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
  });
});
