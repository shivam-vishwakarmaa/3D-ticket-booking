import { MAX_HELD_SEATS } from '../booking/holdStore';
import { formatPrice, getPriceCategory } from '../venue/priceCategories';
import type { SeatDetails } from '../venue/seatQueries';

interface SeatPanelProps {
  seat: SeatDetails;
  price: number;
  isHeld: boolean;
  /** True when no more seats can be held. */
  isFull: boolean;
  onHold: () => void;
  onRelease: () => void;
  onLeave: () => void;
}

/** Describes the seat being viewed, with the choice to hold it. */
export function SeatPanel({
  seat,
  price,
  isHeld,
  isFull,
  onHold,
  onRelease,
  onLeave,
}: SeatPanelProps) {
  const cannotHold = isFull && !isHeld;

  return (
    <div className="panel intro intro-seated">
      <div aria-live="polite">
        <h1>
          Section {seat.section}, Row {seat.row}, Seat {seat.number}
        </h1>
        <p className="seat-price">
          <strong>{formatPrice(price)}</strong> {getPriceCategory(seat.category).name} seat
        </p>
        <p>{Math.round(seat.distanceToStage)} m from the stage. Drag to look around.</p>
        {cannotHold && (
          <p>You are holding {MAX_HELD_SEATS} seats, which is the most allowed.</p>
        )}
      </div>
      <div className="actions">
        {/* One button that changes, so keyboard focus is not lost after a press. */}
        <button
          type="button"
          className="button"
          disabled={cannotHold}
          onClick={isHeld ? onRelease : onHold}
        >
          {isHeld ? 'Release this seat' : 'Hold this seat'}
        </button>
        <button type="button" className="button button-quiet" onClick={onLeave}>
          Back to the arena
        </button>
      </div>
    </div>
  );
}
