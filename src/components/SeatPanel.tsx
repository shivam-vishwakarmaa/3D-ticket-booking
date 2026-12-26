import { MAX_HELD_SEATS } from '../booking/holdStore';
import { formatPrice, getPriceCategory } from '../venue/priceCategories';
import { describeSeat } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { VIEW_PANEL_ID } from '../useFocus';
import { HoldButton, type SeatStatus } from './HoldButton';

const EXPLANATIONS: Partial<Record<SeatStatus, string>> = {
  connecting: 'Checking which seats are free…',
  booking: 'Your booking is being confirmed.',
  booked: 'You have a ticket for this seat.',
  taken: 'Someone else has this seat, but you can still look around.',
  'limit-reached': `You are holding ${MAX_HELD_SEATS} seats, which is the most allowed.`,
};

interface SeatPanelProps {
  layout: SeatLayout;
  prices: VenueConfig['prices'];
  seat: number;
  status: SeatStatus;
  onCompare: () => void;
  onLeave: () => void;
}

/** Describes the seat being viewed, with the choice to hold or compare it. */
export function SeatPanel({
  layout,
  prices,
  seat,
  status,
  onCompare,
  onLeave,
}: SeatPanelProps) {
  const { section, row, number, category, distanceToStage } = describeSeat(layout, seat);

  return (
    <section
      id={VIEW_PANEL_ID}
      className="panel intro intro-seated"
      tabIndex={-1}
      aria-labelledby="view-title"
      aria-describedby="view-details"
    >
      <div>
        <h1 id="view-title">
          Section {section}, Row {row}, Seat {number}
        </h1>
        <div id="view-details">
          <p className="seat-price">
            <strong>{formatPrice(prices[category])}</strong> {getPriceCategory(category).name}{' '}
            seat
          </p>
          <p>{Math.round(distanceToStage)} m from the stage. Drag to look around.</p>
          {/* The seat can be sold while someone is looking at it. */}
          <p role="status">{EXPLANATIONS[status]}</p>
        </div>
      </div>
      <div className="actions">
        <HoldButton seat={seat} status={status} />
        <button type="button" className="button button-quiet" onClick={onCompare}>
          Compare
        </button>
        <button type="button" className="button button-quiet" onClick={onLeave}>
          Back
        </button>
      </div>
    </section>
  );
}
