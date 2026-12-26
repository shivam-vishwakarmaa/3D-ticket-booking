import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { BookingState } from './booking/bookingStore';
import { MAX_HELD_SEATS } from './booking/holdStore';
import { CALM } from './booking/chaos';
import { booking, useBooking, useChaos } from './booking/useBooking';
import { ChaosPanel } from './components/ChaosPanel';
import { HeldSeats } from './components/HeldSeats';
import { PriceGuide } from './components/PriceGuide';
import { SeatPanel, type SeatStatus } from './components/SeatPanel';
import type { PriceCategoryId } from './venue/priceCategories';
import { createSeatLayout } from './venue/seatLayout';
import { describeSeat } from './venue/seatQueries';
import { crescentArena } from './venue/venues';

// Three.js is large, so the page text appears first and the 3D code loads after it.
const VenueScene = lazy(() => import('./scene/VenueScene'));

export function App() {
  const venue = crescentArena;
  const layout = useMemo(() => createSeatLayout(venue), [venue]);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [highlighted, setHighlighted] = useState<PriceCategoryId | null>(null);
  const [isChaosOpen, setIsChaosOpen] = useState(false);
  const bookingState = useBooking();
  const isCalm = shallowEqual(useChaos(), CALM);
  const { isConnected, taken, seats: heldSeats } = bookingState;
  const seat = selectedSeat === null ? null : describeSeat(layout, selectedSeat);

  useEffect(() => {
    const leaveSeat = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedSeat(null);
    };
    window.addEventListener('keydown', leaveSeat);
    return () => window.removeEventListener('keydown', leaveSeat);
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <p className="wordmark">SeatStorm</p>
        <button
          type="button"
          className="button button-quiet button-small"
          aria-expanded={isChaosOpen}
          aria-controls="chaos-panel"
          onClick={() => setIsChaosOpen(!isChaosOpen)}
        >
          {isCalm ? 'Break the network' : 'Network is broken'}
        </button>
      </header>
      <main className="app-main">
        <div className="scene">
          <Suspense fallback={<p className="scene-loading">Loading the arena…</p>}>
            <VenueScene
              venue={venue}
              layout={layout}
              selectedSeat={selectedSeat}
              heldSeats={heldSeats}
              takenSeats={taken}
              // Faded seats would spoil the view from a seat.
              highlighted={seat ? null : highlighted}
              onSelectSeat={setSelectedSeat}
            />
          </Suspense>
        </div>

        {seat && selectedSeat !== null ? (
          <SeatPanel
            seat={seat}
            price={venue.prices[seat.category]}
            status={seatStatus(bookingState, selectedSeat)}
            onHold={() => booking.hold(selectedSeat)}
            onRelease={() => booking.release(selectedSeat)}
            onLeave={() => setSelectedSeat(null)}
          />
        ) : (
          <div className="intro">
            <div>
              <h1>See the view before you book the seat.</h1>
              <p>Click any seat to sit in it. Drag to turn the arena, scroll or pinch to zoom.</p>
            </div>
          </div>
        )}

        {isChaosOpen && <ChaosPanel layout={layout} />}

        <div className="dock">
          {!seat && (
            <PriceGuide
              prices={venue.prices}
              takenCount={isConnected ? taken.size : null}
              highlighted={highlighted}
              onHighlight={setHighlighted}
            />
          )}
          <HeldSeats layout={layout} prices={venue.prices} onViewSeat={setSelectedSeat} />
        </div>
      </main>
    </div>
  );
}

function shallowEqual<T extends object>(a: T, b: T): boolean {
  return (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
}

function seatStatus({ isConnected, taken, seats }: BookingState, seat: number): SeatStatus {
  // Checked first, so a seat stays yours on screen until the server says no.
  if (seats.includes(seat)) return 'held';
  if (!isConnected) return 'connecting';
  if (taken.has(seat)) return 'taken';
  return seats.length >= MAX_HELD_SEATS ? 'limit-reached' : 'free';
}
