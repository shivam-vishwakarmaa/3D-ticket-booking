import type { PriceCategoryId } from './priceCategories';
import type { SeatLayout, SeatRow, VenueConfig } from './types';

export interface Section {
  name: string;
  /** Which part of the venue it is in, such as "Lower stand". */
  area: string;
  category: PriceCategoryId;
  /** Front row first. */
  rows: readonly SeatRow[];
}

/** Groups the rows of a venue into its sections. */
export function listSections(venue: VenueConfig, layout: SeatLayout): Section[] {
  const rowsByName = new Map<string, SeatRow[]>();
  for (const row of layout.rows) {
    const rows = rowsByName.get(row.section);
    if (rows) rows.push(row);
    else rowsByName.set(row.section, [row]);
  }

  return [...rowsByName].map(([name, rows]) => ({
    name,
    area: areaOf(venue, name),
    category: rows[0]!.category,
    rows,
  }));
}

function areaOf({ stands }: VenueConfig, section: string): string {
  const number = Number(section);
  const stand = stands.find(
    ({ firstSection, sections }) => number >= firstSection && number < firstSection + sections,
  );
  return stand ? `${stand.id[0]!.toUpperCase()}${stand.id.slice(1)} stand` : 'Floor';
}

export interface GridPosition {
  row: number;
  column: number;
}

const ROWS_PER_PAGE = 5;

/**
 * Where a key press leads in a map of seats, or null if the key does nothing.
 * Rows can have different lengths and are lined up by their middles, so moving
 * up or down keeps the distance from the middle.
 */
export function moveInGrid(
  rowLengths: readonly number[],
  { row, column }: GridPosition,
  key: string,
  isCtrl: boolean,
): GridPosition | null {
  const lastRow = rowLengths.length - 1;
  const length = rowLengths[row]!;

  const toRow = (target: number): GridPosition => {
    const next = clamp(target, 0, lastRow);
    const nextLength = rowLengths[next]!;
    const shifted = column + Math.trunc((nextLength - length) / 2);
    return { row: next, column: clamp(shifted, 0, nextLength - 1) };
  };

  switch (key) {
    case 'ArrowLeft':
      return { row, column: Math.max(column - 1, 0) };
    case 'ArrowRight':
      return { row, column: Math.min(column + 1, length - 1) };
    case 'ArrowUp':
      return toRow(row - 1);
    case 'ArrowDown':
      return toRow(row + 1);
    case 'PageUp':
      return toRow(row - ROWS_PER_PAGE);
    case 'PageDown':
      return toRow(row + ROWS_PER_PAGE);
    case 'Home':
      return { row: isCtrl ? 0 : row, column: 0 };
    case 'End': {
      const end = isCtrl ? lastRow : row;
      return { row: end, column: rowLengths[end]! - 1 };
    }
    default:
      return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
