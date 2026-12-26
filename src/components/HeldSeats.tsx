import { useState } from 'react';
import type { Notice } from '../booking/bookingStore';
import { useBooking, useBookingStore, useChaos } from '../booking/useBooking';
import { formatPrice } from '../venue/priceCategories';
import { describeSeat, seatName } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { Countdown } from './Countdown';

interface HeldSeatsProps {
  layout: SeatLayout;
  prices: VenueConfig['prices'];
  onViewSeat: (seat: number) => void;
  onCheckout: () => void;
  onShowTicket: (ticketId: string) => void;
}

/** The seats being held, the time left to book them, and tickets already bought. */
export function HeldSeats({
  layout,
  prices,
  onViewSeat,
  onCheckout,
  onShowTicket,
}: HeldSeatsProps) {
  const booking = useBookingStore();
  const { seats, expiresAt, notice, requests, isBooking, tickets } = useBooking();
  const { isOffline } = useChaos();
  const unconfirmed = new Set(
    requests.flatMap((request) =>
      request.status === 'waiting' && request.type === 'hold' ? request.seats : [],
    ),
  );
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
        {isOffline && (
          <p className="panel notice">
            You are offline. Your changes will be sent when you are back.
          </p>
        )}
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
        <div className="panel held-seats">
          <details open={startsOpen}>
            <summary>
              <span>
                {seats.length === 1 ? '1 seat' : `${seats.length} seats`}, {formatPrice(total)}
              </span>
              <Countdown expiresAt={expiresAt} onTimeUp={booking.checkExpiry} />
            </summary>
            <ul>
              {held.map(({ seat, name, price }) => (
                <li key={seat} className={unconfirmed.has(seat) ? 'unconfirmed' : undefined}>
                  <button
                    type="button"
                    className="text-button held-seat-name"
                    aria-label={`View from section ${name}${
                      unconfirmed.has(seat) ? ', not confirmed yet' : ''
                    }`}
                    onClick={() => onViewSeat(seat)}
                  >
                    {name}
                  </button>
                  <span className="price">{formatPrice(price)}</span>
                  <button
                    type="button"
                    className="text-button"
                    disabled={isBooking}
                    aria-label={`Remove section ${name}`}
                    onClick={() => booking.release(seat)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </details>
          {/* Outside the list, so it is still there when the list is closed. */}
          <button type="button" className="button checkout-button" onClick={onCheckout}>
            {isBooking ? 'Confirming…' : 'Book now'}
          </button>
        </div>
      )}

      {tickets.length > 0 && (
        <ul className="panel tickets" aria-label="Your tickets">
          {tickets.map(({ id, seats: booked }) => (
            <li key={id}>
              <button
                type="button"
                className="text-button"
                onClick={() => onShowTicket(id)}
              >
                Ticket {id}
              </button>
              <span>{booked.length === 1 ? '1 seat' : `${booked.length} seats`}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function explain(notice: Notice, layout: SeatLayout): string {
  switch (notice.type) {
    case 'expired':
      return 'Time ran out, so your seats were released.';
    case 'lost':
      return notice.seats.length === 1
        ? `Someone else got ${seatName(layout, notice.seats[0]!)} just before you.`
        : 'Someone else got one of those seats just before you, so none of them are held.';
    case 'not-booked':
      return 'Your seats changed, so nothing was booked.';
  }
}
