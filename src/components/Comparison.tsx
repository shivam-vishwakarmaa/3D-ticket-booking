import { compareSeats, describeAngle } from '../venue/compareSeats';
import { formatPrice } from '../venue/priceCategories';
import { describeSeat, seatName } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { VIEW_PANEL_ID } from '../useFocus';
import { HoldButton, type SeatStatus } from './HoldButton';

interface ComparisonProps {
  layout: SeatLayout;
  prices: VenueConfig['prices'];
  seats: readonly [number, number];
  statusOf: (seat: number) => SeatStatus;
  onSit: (seat: number) => void;
  onClose: () => void;
}

/** The details of two seats, on top of the split view from each of them. */
export function Comparison({
  layout,
  prices,
  seats,
  statusOf,
  onSit,
  onClose,
}: ComparisonProps) {
  const describe = (seat: number) => {
    const details = describeSeat(layout, seat);
    return { ...details, seat, name: seatName(layout, seat), price: prices[details.category] };
  };
  const first = describe(seats[0]);
  const second = describe(seats[1]);

  return (
    <section
      id={VIEW_PANEL_ID}
      className="comparison"
      tabIndex={-1}
      aria-labelledby="view-title"
      aria-describedby="view-details"
    >
      <h1 id="view-title" className="visually-hidden">Comparing two seats</h1>

      {[first, second].map(({ seat, name, price, distanceToStage, sideAngle }) => {
        const status = statusOf(seat);
        return (
          <section key={seat} className="comparison-side" aria-label={name}>
            <div className="panel comparison-card">
              <h2>{name}</h2>
              <p>
                <strong>{formatPrice(price)}</strong>, {Math.round(distanceToStage)} m away
                {status === 'taken' && ', taken'}
                {status === 'booked' && ', booked by you'}
              </p>
              <p className="muted">{describeAngle(sideAngle)}</p>
              <div className="actions">
                <HoldButton seat={seat} status={status} />
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => onSit(seat)}
                >
                  Sit here
                </button>
              </div>
            </div>
          </section>
        );
      })}

      <div className="panel comparison-summary">
        <p id="view-details">{compareSeats(first, second)}</p>
        <button type="button" className="button button-quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}
