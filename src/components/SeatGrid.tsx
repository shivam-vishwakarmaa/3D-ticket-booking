import { type KeyboardEvent, memo, useRef, useState } from 'react';
import { getPriceCategory } from '../venue/priceCategories';
import { type GridPosition, moveInGrid, type Section } from '../venue/sections';
import type { SeatRow } from '../venue/types';

/** One letter per seat, so a whole row can be compared as a string. */
type Mark = 'f' | 't' | 'y';
const MEANING: Record<Mark, string> = { f: 'free', t: 'taken', y: 'yours' };

interface SeatGridProps {
  section: Section;
  taken: ReadonlySet<number>;
  yours: ReadonlySet<number>;
  /** The seat to start on, if it is in this section. */
  startSeat: number | null;
  /** The element that explains how to use the map. */
  helpId: string;
  onPick: (seat: number) => void;
}

/**
 * A flat map of one section. Tab reaches the map as a whole, and the arrow keys
 * move inside it. Otherwise, getting past it would take hundreds of presses.
 */
export function SeatGrid({ section, taken, yours, startSeat, helpId, onPick }: SeatGridProps) {
  const { rows, category, name } = section;
  const grid = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(() => startPosition(rows, startSeat));

  const markOf = (seat: number): Mark =>
    yours.has(seat) ? 'y' : taken.has(seat) ? 't' : 'f';

  const handleKey = (event: KeyboardEvent) => {
    const lengths = rows.map(({ seatCount }) => seatCount);
    const next = moveInGrid(lengths, position, event.key, event.ctrlKey);
    if (!next) return;
    // The arrow keys would also scroll the page.
    event.preventDefault();
    setPosition(next);
    const seat = rows[next.row]!.firstSeat + next.column;
    grid.current?.querySelector<HTMLElement>(`[data-seat="${seat}"]`)?.focus();
  };

  return (
    <div className="seat-grid-scroller">
      <div
        ref={grid}
        className="seat-grid"
        role="grid"
        aria-label={`Seats in section ${name}, front row first`}
        aria-describedby={helpId}
        style={{ '--seat-color': getPriceCategory(category).color }}
        onKeyDown={handleKey}
      >
        {rows.map((row, index) => (
          <GridRow
            key={row.row}
            row={row}
            rowIndex={index}
            marks={Array.from({ length: row.seatCount }, (_, i) => markOf(row.firstSeat + i)).join(
              '',
            )}
            tabStop={position.row === index ? position.column : null}
            onFocusSeat={setPosition}
            onPick={onPick}
          />
        ))}
      </div>
    </div>
  );
}

interface GridRowProps {
  row: SeatRow;
  rowIndex: number;
  marks: string;
  /** The seat that Tab leads to, or null if it is in another row. */
  tabStop: number | null;
  onFocusSeat: (position: GridPosition) => void;
  onPick: (seat: number) => void;
}

/** Seats are sold all the time, but only the rows that changed are drawn again. */
const GridRow = memo(function GridRow({
  row,
  rowIndex,
  marks,
  tabStop,
  onFocusSeat,
  onPick,
}: GridRowProps) {
  return (
    <div role="row" className="seat-grid-row">
      <span role="rowheader" className="seat-grid-letter" aria-label={`Row ${row.row}`}>
        {row.row}
      </span>
      {[...marks].map((mark, column) => {
        const seat = row.firstSeat + column;
        return (
          <button
            key={seat}
            type="button"
            role="gridcell"
            data-seat={seat}
            className={`seat-cell seat-${MEANING[mark as Mark]}`}
            aria-label={`Row ${row.row}, Seat ${column + 1}, ${MEANING[mark as Mark]}`}
            tabIndex={tabStop === column ? 0 : -1}
            onFocus={() => onFocusSeat({ row: rowIndex, column })}
            onClick={() => onPick(seat)}
          />
        );
      })}
    </div>
  );
});

function startPosition(rows: readonly SeatRow[], startSeat: number | null): GridPosition {
  if (startSeat !== null) {
    const row = rows.findIndex(
      ({ firstSeat, seatCount }) => startSeat >= firstSeat && startSeat < firstSeat + seatCount,
    );
    if (row !== -1) return { row, column: startSeat - rows[row]!.firstSeat };
  }
  return { row: 0, column: Math.floor(rows[0]!.seatCount / 2) };
}
