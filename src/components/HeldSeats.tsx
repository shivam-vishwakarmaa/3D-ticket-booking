import { useState } from 'react';
import type { Notice } from '../booking/bookingStore';
import { booking, useBooking } from '../booking/useBooking';
import { formatPrice } from '../venue/priceCategories';
import { describeSeat } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { Countdown } from './Countdown';

interface HeldSeatsProps {
  layout: SeatLayout;
  prices: VenueConfig['prices'];
  onViewSeat: (seat: number) => void;
}

/** The seats being held, their total price and the time left to book them. */
export function HeldSeats({ layout, prices, onViewSeat }: HeldSeatsProps) {
  const { seats, expiresAt, notice } = useBooking();
  // Phones start with the list closed, to leave room for the arena.
  const [startsOpen] = useState(() => window.matchMedia('(min-width: 48rem)').matches);

  const held = seats.map((seat) => ({
    seat,
    name: seatName(layout, seat),
    price: prices[describeSeat(layout, seat).category],
  }));
  const total = held.reduce((sum, { price }) => sum + price, 0);

  return (
    <>
      {/* Always on the page, because screen readers only announce changes to it. */}
      <div className="dock-status" role="status">
        {notice && (
          <div className="panel notice">
            <p>{explain(notice, layout)}</p>
            <button type="button" className="text-button" onClick={booking.dismissNotice}>
              Dismiss
            </button>
          </div>
        )}
      </div>

      {expiresAt !== null && (
        <details className="panel held-seats" open={startsOpen}>
          <summary>
            <span>
              {seats.length === 1 ? '1 seat' : `${seats.length} seats`}, {formatPrice(total)}
            </span>
            <Countdown expiresAt={expiresAt} onTimeUp={booking.checkExpiry} />
          </summary>
          <ul>
            {held.map(({ seat, name, price }) => (
              <li key={seat}>
                <button
                  type="button"
                  className="text-button held-seat-name"
                  aria-label={`View from section ${name}`}
                  onClick={() => onViewSeat(seat)}
                >
                  {name}
                </button>
                <span className="price">{formatPrice(price)}</span>
                <button
                  type="button"
                  className="text-button"
                  aria-label={`Remove section ${name}`}
                  onClick={() => booking.release(seat)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function seatName(layout: SeatLayout, seat: number): string {
  const { section, row, number } = describeSeat(layout, seat);
  return `${section}, Row ${row}, Seat ${number}`;
}

function explain(notice: Notice, layout: SeatLayout): string {
  return notice.type === 'expired'
    ? 'Time ran out, so your seats were released.'
    : `Someone else got ${seatName(layout, notice.seat)} just before you.`;
}
