import { describe, expect, it } from 'vitest';
import { createSeatLayout } from './seatLayout';
import { type GridPosition, listSections, moveInGrid } from './sections';
import { crescentArena } from './venues';

describe('listSections', () => {
  const layout = createSeatLayout(crescentArena);
  const sections = listSections(crescentArena, layout);

  it('includes every seat exactly once', () => {
    const count = sections
      .flatMap(({ rows }) => rows)
      .reduce((sum, { seatCount }) => sum + seatCount, 0);
    expect(count).toBe(layout.count);
    expect(new Set(sections.map(({ name }) => name)).size).toBe(sections.length);
  });

  it('knows which part of the arena each section is in', () => {
    const areaOf = (name: string) => sections.find((section) => section.name === name)?.area;
    expect(['F1', '101', '116', '201', '220'].map(areaOf)).toEqual([
      'Floor',
      'Lower stand',
      'Lower stand',
      'Upper stand',
      'Upper stand',
    ]);
  });
});

describe('moveInGrid', () => {
  // The rows get longer towards the back, as in a curved stand.
  const lengths = [5, 5, 7, 7, 7, 7, 9];
  const move = (from: GridPosition, key: string, isCtrl = false) =>
    moveInGrid(lengths, from, key, isCtrl);

  it('moves along a row and stops at its ends', () => {
    expect(move({ row: 0, column: 2 }, 'ArrowRight')).toEqual({ row: 0, column: 3 });
    expect(move({ row: 0, column: 4 }, 'ArrowRight')).toEqual({ row: 0, column: 4 });
    expect(move({ row: 0, column: 0 }, 'ArrowLeft')).toEqual({ row: 0, column: 0 });
  });

  it('keeps the distance from the middle when the row length changes', () => {
    // The middle of 5 seats is 2, and the middle of 7 is 3.
    expect(move({ row: 1, column: 2 }, 'ArrowDown')).toEqual({ row: 2, column: 3 });
    expect(move({ row: 2, column: 3 }, 'ArrowUp')).toEqual({ row: 1, column: 2 });
  });

  it('stays inside a shorter row', () => {
    expect(move({ row: 2, column: 0 }, 'ArrowUp')).toEqual({ row: 1, column: 0 });
    expect(move({ row: 2, column: 6 }, 'ArrowUp')).toEqual({ row: 1, column: 4 });
  });

  it('jumps by pages and to the ends', () => {
    expect(move({ row: 0, column: 2 }, 'PageDown')).toEqual({ row: 5, column: 3 });
    expect(move({ row: 3, column: 3 }, 'PageUp')).toEqual({ row: 0, column: 2 });
    expect(move({ row: 3, column: 3 }, 'End')).toEqual({ row: 3, column: 6 });
    expect(move({ row: 3, column: 3 }, 'Home', true)).toEqual({ row: 0, column: 0 });
    expect(move({ row: 3, column: 3 }, 'End', true)).toEqual({ row: 6, column: 8 });
  });

  it('leaves other keys alone', () => {
    expect(move({ row: 0, column: 0 }, 'Tab')).toBeNull();
    expect(move({ row: 0, column: 0 }, 'a')).toBeNull();
  });
});
