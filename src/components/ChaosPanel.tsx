import type { SeatRequest } from '../booking/bookingStore';
import { CALM } from '../booking/chaos';
import { chaos, useBooking, useChaos } from '../booking/useBooking';
import { seatName } from '../venue/seatQueries';
import type { SeatLayout } from '../venue/types';

/** Breaks the connection to the server on purpose, and shows how the app copes. */
export function ChaosPanel({ layout }: { layout: SeatLayout }) {
  const { delayMs, lossPercent, isShuffled, isOffline } = useChaos();
  const { requests } = useBooking();
  const newestFirst = [...requests].reverse();

  return (
    <section className="panel chaos-panel" id="chaos-panel" aria-labelledby="chaos-title">
      <h2 id="chaos-title">Break the network</h2>

      {/* No output elements here: a label names the first form element inside it,
          which would be the output instead of the slider. */}
      <label className="slider">
        <span>Delay</span>
        <span>{delayMs / 1000} s</span>
        <input
          type="range"
          min={0}
          max={3000}
          step={250}
          value={delayMs}
          aria-valuetext={`${delayMs / 1000} seconds`}
          onChange={(event) => chaos.change({ delayMs: event.target.valueAsNumber })}
        />
      </label>
      <label className="slider">
        <span>Lost messages</span>
        <span>{lossPercent}%</span>
        <input
          type="range"
          min={0}
          max={80}
          step={10}
          value={lossPercent}
          aria-valuetext={`${lossPercent} percent`}
          onChange={(event) => chaos.change({ lossPercent: event.target.valueAsNumber })}
        />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={isShuffled}
          onChange={(event) => chaos.change({ isShuffled: event.target.checked })}
        />
        Shuffle the order
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={isOffline}
          onChange={(event) => chaos.change({ isOffline: event.target.checked })}
        />
        Go offline
      </label>

      <h3>Latest requests</h3>
      {newestFirst.length === 0 ? (
        <p className="muted">Hold a seat to see its request here.</p>
      ) : (
        <ol className="requests">
          {newestFirst.map((request) => (
            <li key={request.id}>
              <span>{describeRequest(request, layout)}</span>
              <span className={`request-status request-${request.status}`}>
                {describeProgress(request)}
              </span>
            </li>
          ))}
        </ol>
      )}

      <button type="button" className="text-button" onClick={() => chaos.change(CALM)}>
        Fix the network
      </button>
    </section>
  );
}

function describeRequest(request: SeatRequest, layout: SeatLayout): string {
  if (request.type === 'cancel') return `Cancel ticket ${request.ticketId}`;
  if (request.type === 'release') return `Release ${seatName(layout, request.seat)}`;
  const verb = request.type === 'hold' ? 'Hold' : 'Book';
  const [first] = request.seats;
  return request.seats.length === 1
    ? `${verb} ${seatName(layout, first!)}`
    : `${verb} ${request.seats.length} seats`;
}

function describeProgress({ status, attempts }: SeatRequest): string {
  const tries = attempts === 1 ? '1 try' : `${attempts} tries`;
  switch (status) {
    case 'waiting':
      return attempts === 0 ? 'In line' : `Waiting, ${tries}`;
    case 'confirmed':
      return `Confirmed, ${tries}`;
    case 'refused':
      return `Refused, ${tries}`;
    case 'timed-out':
      return 'Ran out of time';
  }
}
