import { type Concert, formatDate } from '../concerts/concerts';
import type { Ticket } from '../server/protocol';
import { formatPrice } from '../venue/priceCategories';
import { seatName } from '../venue/seatQueries';
import type { SeatLayout } from '../venue/types';

interface TicketFactsProps {
  ticket: Ticket;
  concert: Concert;
  layout: SeatLayout;
}

/** What is printed on a ticket. */
export function TicketFacts({ ticket, concert, layout }: TicketFactsProps) {
  return (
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
  );
}
