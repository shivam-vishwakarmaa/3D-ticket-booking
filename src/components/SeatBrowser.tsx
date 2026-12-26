import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBooking } from '../booking/useBooking';
import { formatPrice } from '../venue/priceCategories';
import { listSections } from '../venue/sections';
import { describeSeat } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { SeatGrid } from './SeatGrid';

interface SeatBrowserProps {
  venue: VenueConfig;
  layout: SeatLayout;
  yourSeats: readonly number[];
  /** The last seat viewed, so people can carry on from there. */
  startSeat: number | null;
  onPick: (seat: number) => void;
  onClose: () => void;
}

/**
 * Chooses a seat without the 3D arena, which needs good sight and a steady
 * pointer. It is only on the page while open, because it has hundreds of seats.
 */
export function SeatBrowser({
  venue,
  layout,
  yourSeats,
  startSeat,
  onPick,
  onClose,
}: SeatBrowserProps) {
  const { taken } = useBooking();
  const dialog = useRef<HTMLDialogElement>(null);
  const sections = useMemo(() => listSections(venue, layout), [venue, layout]);
  const [name, setName] = useState(() =>
    startSeat === null ? sections[0]!.name : describeSeat(layout, startSeat).section,
  );
  const section = sections.find((other) => other.name === name)!;
  const yours = useMemo(() => new Set(yourSeats), [yourSeats]);
  const areas = [...new Set(sections.map(({ area }) => area))];

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  // Stable, so that the rows of the map are not drawn again without a reason.
  const latestPick = useRef(onPick);
  useEffect(() => {
    latestPick.current = onPick;
  });
  const pick = useCallback((seat: number) => {
    dialog.current?.close();
    latestPick.current(seat);
  }, []);

  const countFree = (rows: typeof section.rows) => {
    let free = 0;
    for (const { firstSeat, seatCount } of rows) {
      for (let seat = firstSeat; seat < firstSeat + seatCount; seat++) {
        if (!taken.has(seat) && !yours.has(seat)) free++;
      }
    }
    return free;
  };

  return (
    <dialog
      ref={dialog}
      className="panel dialog browser"
      aria-labelledby="browser-title"
      onClose={onClose}
    >
      <h2 id="browser-title">Browse by section</h2>
      <label>
        Section
        <select value={name} onChange={(event) => setName(event.target.value)}>
          {areas.map((area) => (
            <optgroup key={area} label={area}>
              {sections
                .filter((other) => other.area === area)
                .map((other) => (
                  <option key={other.name} value={other.name}>
                    {other.name}, {formatPrice(venue.prices[other.category])},{' '}
                    {countFree(other.rows)} free
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>

      <p className="muted" id="browser-help">
        Choose a seat to see the view from it. The front row is at the top. On a keyboard, use
        the arrow keys and Enter.
      </p>
      {/* The key starts again from the front when the section changes. */}
      <SeatGrid
        key={name}
        section={section}
        taken={taken}
        yours={yours}
        startSeat={startSeat}
        helpId="browser-help"
        onPick={pick}
      />
      <ul className="seat-key" aria-label="What the seats look like">
        <li>
          <span className="seat-cell seat-free" /> Free
        </li>
        <li>
          <span className="seat-cell seat-taken" /> Taken
        </li>
        <li>
          <span className="seat-cell seat-yours" /> Yours
        </li>
      </ul>

      <button type="button" className="text-button" onClick={() => dialog.current?.close()}>
        Close
      </button>
    </dialog>
  );
}
