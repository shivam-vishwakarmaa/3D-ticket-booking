import { type FormEvent, type RefObject, useRef, useState } from 'react';
import { MAX_HELD_SEATS } from '../booking/holdStore';
import { useBooking, useBookingStore } from '../booking/useBooking';
import { describeAngle } from '../venue/compareSeats';
import { findSeats, type SeatGroup } from '../venue/findSeats';
import { formatPrice, PRICE_CATEGORIES } from '../venue/priceCategories';
import { describeSeat } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { describeClearness, scoreViews, type ViewScores } from '../venue/viewScore';

const PARTY_SIZES = Array.from({ length: MAX_HELD_SEATS }, (_, i) => i + 1);

interface Result extends SeatGroup {
  /** How clear the view is from the worst seat, from 0 to 1. */
  clear: number;
}

interface SeatFinderProps {
  dialog: RefObject<HTMLDialogElement | null>;
  layout: SeatLayout;
  prices: VenueConfig['prices'];
  onViewSeat: (seat: number) => void;
}

/**
 * Suggests the free seats with the best view for a group and a budget. It stays
 * on the page while closed, so the results are still there after a look around.
 */
export function SeatFinder({ dialog, layout, prices, onViewSeat }: SeatFinderProps) {
  const booking = useBookingStore();
  const { isConnected, taken, seats: heldSeats, isBooking } = useBooking();
  const [partySize, setPartySize] = useState(2);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  /** Null before the first search. */
  const [results, setResults] = useState<Result[] | null>(null);
  /** Worked out on the first search, so that it does not slow the page down. */
  const views = useRef<ViewScores | null>(null);

  // Results stay in place while seats are sold, because a list that reorders
  // itself makes people press the wrong thing. Sold ones are marked instead.
  const search = (event: FormEvent) => {
    event.preventDefault();
    const isFree = (seat: number) => !taken.has(seat) && !heldSeats.includes(seat);
    views.current ??= scoreViews(layout);
    const { scores, clearness } = views.current;
    const groups = findSeats({ layout, scores, prices, isFree, partySize, maxPrice });
    setResults(
      groups.map((group) => ({
        ...group,
        clear: Math.min(...group.seats.map((seat) => clearness[seat]!)),
      })),
    );
  };

  const view = (seat: number) => {
    dialog.current?.close();
    onViewSeat(seat);
  };
  const holdAll = (seats: readonly number[]) => {
    for (const seat of seats) booking.hold(seat);
    dialog.current?.close();
  };

  return (
    <dialog ref={dialog} className="panel dialog finder" aria-labelledby="finder-title">
      <h2 id="finder-title">Find the best seats</h2>
      <form onSubmit={search}>
        <label>
          People
          <select
            value={partySize}
            onChange={(event) => setPartySize(Number(event.target.value))}
          >
            {PARTY_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <label>
          Most to pay per seat
          <select
            value={maxPrice ?? ''}
            onChange={(event) => setMaxPrice(Number(event.target.value) || null)}
          >
            <option value="">Any price</option>
            {PRICE_CATEGORIES.map(({ id }) => (
              <option key={id} value={prices[id]}>
                {formatPrice(prices[id])}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="button" disabled={!isConnected}>
          Search
        </button>
      </form>

      <div role="status">
        {results?.length === 0 && (
          <p>No group of free seats matches. Try fewer people or a higher price.</p>
        )}
      </div>

      {results && results.length > 0 && (
        <ol className="finder-results">
          {results.map(({ section, seats, score, clear }) => {
            const first = describeSeat(layout, seats[0]!);
            const last = describeSeat(layout, seats.at(-1)!);
            const price = prices[first.category];
            const isSold = seats.some((seat) => taken.has(seat));
            const areHeld = seats.every((seat) => heldSeats.includes(seat));
            const isTooMany = heldSeats.length + seats.length > MAX_HELD_SEATS;

            return (
              <li key={seats[0]}>
                <h3>
                  Section {section}, Row {first.row},{' '}
                  {seats.length === 1
                    ? `Seat ${first.number}`
                    : `Seats ${first.number} to ${last.number}`}
                </h3>
                <p>
                  <strong>{formatPrice(price * seats.length)}</strong>
                  {seats.length > 1 && ` (${formatPrice(price)} each)`}
                </p>
                <p className="muted">
                  View score {Math.round(score)} out of 100.{' '}
                  {Math.round(first.distanceToStage)} m away.{' '}
                  {describeAngle(first.sideAngle)}. {describeClearness(clear)}.
                </p>
                {isSold && <p>Someone has just taken one of these. Search again.</p>}
                <div className="actions">
                  <button
                    type="button"
                    className="button"
                    disabled={isSold || areHeld || isTooMany || isBooking}
                    onClick={() => holdAll(seats)}
                  >
                    {areHeld ? 'Held' : seats.length === 1 ? 'Hold' : `Hold all ${seats.length}`}
                  </button>
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => view(seats[Math.floor(seats.length / 2)]!)}
                  >
                    See the view
                  </button>
                </div>
                {isTooMany && !areHeld && !isSold && (
                  <p className="muted">You can hold {MAX_HELD_SEATS} seats at most.</p>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <button type="button" className="text-button" onClick={() => dialog.current?.close()}>
        Close
      </button>
    </dialog>
  );
}
