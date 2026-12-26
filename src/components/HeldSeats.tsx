import { useState } from 'react';
import { holds, useHolds } from '../booking/useHolds';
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
  const { seats, expiresAt, timedOut } = useHolds();
  // Phones start with the list closed, to leave room for the arena.
  const [startsOpen] = useState(() => window.matchMedia('(min-width: 48rem)').matches);

  const held = seats.map((seat) => {
    const details = describeSeat(layout, seat);
    return { seat, details, price: prices[details.category] };
  });
  const total = held.reduce((sum, { price }) => sum + price, 0);

  return (
    <>
      {/* Always on the page, because screen readers only announce changes to it. */}
      <div className="dock-status" role="status">
        {timedOut && (
          <div className="panel notice">
            <p>Time ran out, so your seats were released.</p>
            <button type="button" className="text-button" onClick={holds.dismissTimedOut}>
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
            <Countdown expiresAt={expiresAt} onTimeUp={holds.releaseIfExpired} />
          </summary>
          <ul>
            {held.map(({ seat, details, price }) => {
              const name = `${details.section}, Row ${details.row}, Seat ${details.number}`;
              return (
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
                    onClick={() => holds.release(seat)}
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </>
  );
}
