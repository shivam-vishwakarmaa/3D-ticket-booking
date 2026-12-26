import { type FormEvent, type RefObject, useEffect, useRef, useState } from 'react';
import type { BoughtTicket } from '../booking/bookingStore';
import { useBooking, useBookingStore } from '../booking/useBooking';
import { type Concert, formatDate } from '../concerts/concerts';
import { formatPrice } from '../venue/priceCategories';
import { describeSeat, seatName } from '../venue/seatQueries';
import type { SeatLayout } from '../venue/types';
import { Countdown } from './Countdown';

/** A booking being made, by its request, or a ticket that already exists. */
export type ShownBooking = { requestId: number } | { ticketId: string };

interface CheckoutProps {
  dialog: RefObject<HTMLDialogElement | null>;
  concert: Concert;
  layout: SeatLayout;
  /** The booking to show, or null to start a new one. */
  shown: ShownBooking | null;
  onBook: (requestId: number) => void;
  onClose: () => void;
}

/** Books the held seats, and then shows the ticket. */
export function Checkout({
  dialog,
  concert,
  layout,
  shown,
  onBook,
  onClose,
}: CheckoutProps) {
  const booking = useBookingStore();
  const { venue } = concert;
  const { seats: heldSeats, expiresAt, requests, tickets } = useBooking();
  const [name, setName] = useState('');

  const requestId = shown && 'requestId' in shown ? shown.requestId : null;
  const ticket = tickets.find((other) =>
    shown && 'ticketId' in shown ? other.id === shown.ticketId : isBoughtBy(other, requestId),
  );
  const request = requests.find(({ id }) => id === requestId);
  const isWaiting = request?.status === 'waiting';
  // While waiting, show what was asked for. The seats may already have left the
  // held list, if they were bought but the reply got lost.
  const seats = isWaiting && request.type === 'book' ? request.seats : heldSeats;
  // The booking may also be stuck behind an earlier request.
  const isSlow = requests.some(({ status, attempts }) => status === 'waiting' && attempts > 1);
  const total = seats.reduce(
    (sum, seat) => sum + venue.prices[describeSeat(layout, seat).category],
    0,
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const id = booking.book(name.trim());
    if (id !== null) onBook(id);
  };
  const close = () => dialog.current?.close();

  return (
    <dialog
      ref={dialog}
      className="panel dialog"
      aria-labelledby="checkout-title"
      onClose={onClose}
    >
      {ticket ? (
        <TicketDetails ticket={ticket} concert={concert} layout={layout} />
      ) : (
        <>
          <h2 id="checkout-title">Book your seats</h2>
          <div role="status">
            {request?.status === 'refused' && seats.length > 0 && (
              <p>Your seats changed, so nothing was booked. Check them and try again.</p>
            )}
            {isWaiting && isSlow && (
              <p>
                The network is slow, so we are asking again. You will not be booked twice.
              </p>
            )}
            {!isWaiting && seats.length === 0 && (
              <p>You are not holding any seats now. Choose some and try again.</p>
            )}
          </div>

          {seats.length > 0 && (
            <form onSubmit={submit}>
              <ul className="checkout-seats">
                {seats.map((seat) => (
                  <li key={seat}>
                    <span>{seatName(layout, seat)}</span>
                    <span className="price">
                      {formatPrice(venue.prices[describeSeat(layout, seat).category])}
                    </span>
                  </li>
                ))}
                <li className="checkout-total">
                  <span>Total</span>
                  <span className="price">{formatPrice(total)}</span>
                </li>
              </ul>
              {expiresAt !== null && !isWaiting && (
                <p>
                  <Countdown expiresAt={expiresAt} onTimeUp={booking.checkExpiry} />
                </p>
              )}
              <label>
                Name on the ticket
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  maxLength={60}
                  // At least one character that is not a space.
                  pattern=".*\S.*"
                  title="Enter a name"
                  required
                  readOnly={isWaiting}
                />
              </label>
              <p className="muted">This is a demo, so there is nothing to pay.</p>
              <button type="submit" className="button" disabled={isWaiting}>
                {isWaiting ? 'Confirming…' : 'Confirm booking'}
              </button>
            </form>
          )}
        </>
      )}
      <button type="button" className="text-button" onClick={close}>
        Close
      </button>
    </dialog>
  );
}

function isBoughtBy(ticket: BoughtTicket, requestId: number | null): boolean {
  return requestId !== null && ticket.requestId === requestId;
}

interface TicketDetailsProps {
  ticket: BoughtTicket;
  concert: Concert;
  layout: SeatLayout;
}

function TicketDetails({ ticket, concert, layout }: TicketDetailsProps) {
  const title = useRef<HTMLHeadingElement>(null);
  // The button that had the focus is gone, so move it to the good news.
  useEffect(() => title.current?.focus(), []);

  return (
    <article className="ticket">
      <h2 id="checkout-title" ref={title} tabIndex={-1}>
        You are going to see {concert.artist}
      </h2>
      <dl>
        <div>
          <dt>Name</dt>
          <dd>{ticket.name}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(concert.date)}</dd>
        </div>
        <div>
          <dt>Venue</dt>
          <dd>
            {concert.venue.name}, {concert.venue.city}
          </dd>
        </div>
        <div>
          <dt>{ticket.seats.length === 1 ? 'Seat' : 'Seats'}</dt>
          {ticket.seats.map((seat) => (
            <dd key={seat}>{seatName(layout, seat)}</dd>
          ))}
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatPrice(ticket.total)}</dd>
        </div>
        <div>
          <dt>Ticket number</dt>
          <dd className="ticket-number">{ticket.id}</dd>
        </div>
      </dl>
    </article>
  );
}
