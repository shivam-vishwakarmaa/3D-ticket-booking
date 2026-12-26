import { useEffect, useMemo, useRef, useState } from 'react';
import type { BoughtTicket } from '../booking/bookingStore';
import { CALM } from '../booking/chaos';
import { getActiveConcerts } from '../booking/session';
import { chaos, getBookingStore, useAllBookings, useChaos } from '../booking/useBooking';
import { Poster } from '../components/Poster';
import { TicketFacts } from '../components/TicketFacts';
import { type Concert, CONCERTS } from '../concerts/concerts';
import { concertLink, concertsLink } from '../router';
import { VIEW_PANEL_ID } from '../useFocus';
import { createSeatLayout } from '../venue/seatLayout';

interface OwnedTicket {
  concert: Concert;
  ticket: BoughtTicket;
  isCancelling: boolean;
}

export function TicketsPage() {
  const bookings = useAllBookings();
  const { lossPercent, isOffline } = useChaos();
  const [asking, setAsking] = useState<OwnedTicket | null>(null);
  /** The last ticket that someone chose to cancel. */
  const [cancelledId, setCancelledId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // Soonest first, which is what people need on the day.
  const concerts = [...CONCERTS].sort((a, b) => a.date.getTime() - b.date.getTime());
  const owned: OwnedTicket[] = concerts.flatMap((concert) => {
    const booking = bookings.get(concert.id);
    return (booking?.tickets ?? []).map((ticket) => ({
      concert,
      ticket,
      isCancelling: booking!.cancelling.has(ticket.id),
    }));
  });
  const isLoading = getActiveConcerts().some((id) => !bookings.get(id)?.isConnected);
  const isCancelled =
    cancelledId !== null && !owned.some(({ ticket }) => ticket.id === cancelledId);

  // The cancelled ticket takes its focused button with it.
  useEffect(() => {
    if (isCancelled && document.activeElement === document.body) {
      document.getElementById(VIEW_PANEL_ID)?.focus();
    }
  }, [isCancelled]);

  const ask = (choice: OwnedTicket) => {
    setAsking(choice);
    dialog.current?.showModal();
  };
  const cancel = () => {
    if (!asking) return;
    getBookingStore(asking.concert.id).cancel(asking.ticket.id);
    setCancelledId(asking.ticket.id);
    dialog.current?.close();
  };

  return (
    <main
      id={VIEW_PANEL_ID}
      className="concerts-page"
      tabIndex={-1}
      aria-labelledby="view-title"
    >
      <h1 id="view-title">My tickets</h1>
      <div role="status">
        {isLoading && <p className="muted">Looking for your tickets…</p>}
        {isCancelled && <p>Ticket {cancelledId} is cancelled, and its seats are free again.</p>}
      </div>
      {(isOffline || lossPercent > 0) && (
        <p className="panel notice">
          You broke the network, so this can take a while.
          <button type="button" className="text-button" onClick={() => chaos.change(CALM)}>
            Fix the network
          </button>
        </p>
      )}

      {owned.length > 0 && (
        <ul className="ticket-list">
          {owned.map((item) => (
            <TicketCard key={item.ticket.id} {...item} onCancel={() => ask(item)} />
          ))}
        </ul>
      )}
      {owned.length === 0 && !isLoading && (
        <p className="no-results">
          You have no tickets yet. <a href={concertsLink()}>Find a concert</a>
        </p>
      )}

      <dialog ref={dialog} className="panel dialog" aria-labelledby="cancel-title">
        <h2 id="cancel-title">Cancel this ticket?</h2>
        <p>
          {asking?.ticket.seats.length === 1 ? 'Your seat goes' : 'All of its seats go'} back on
          sale straight away, and someone else may take{' '}
          {asking?.ticket.seats.length === 1 ? 'it' : 'them'}.
        </p>
        <div className="actions">
          {/* First, so that pressing Enter without reading does no harm. */}
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            Keep it
          </button>
          <button type="button" className="button button-quiet" onClick={cancel}>
            Cancel ticket
          </button>
        </div>
      </dialog>
    </main>
  );
}

interface TicketCardProps extends OwnedTicket {
  onCancel: () => void;
}

function TicketCard({ concert, ticket, isCancelling, onCancel }: TicketCardProps) {
  const layout = useMemo(() => createSeatLayout(concert.venue), [concert]);
  return (
    <li className="ticket ticket-card">
      <Poster design={concert.poster} />
      <div className="ticket-card-text">
        <h2>{concert.artist}</h2>
        <TicketFacts ticket={ticket} concert={concert} layout={layout} />
        <div className="actions">
          <a className="button" href={concertLink(concert.id, ticket.seats[0])}>
            See your view
          </a>
          <button
            type="button"
            className="button button-quiet"
            disabled={isCancelling}
            aria-label={`Cancel ticket ${ticket.id}`}
            onClick={onCancel}
          >
            {isCancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        </div>
      </div>
    </li>
  );
}
