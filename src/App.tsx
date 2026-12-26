import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { MAX_HELD_SEATS } from './booking/holdStore';
import { holds, useHolds } from './booking/useHolds';
import { HeldSeats } from './components/HeldSeats';
import { PriceGuide } from './components/PriceGuide';
import { SeatPanel } from './components/SeatPanel';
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
  const { seats: heldSeats } = useHolds();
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
      </header>
      <main className="app-main">
        <div className="scene">
          <Suspense fallback={<p className="scene-loading">Loading the arena…</p>}>
            <VenueScene
              venue={venue}
              layout={layout}
              selectedSeat={selectedSeat}
              heldSeats={heldSeats}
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
            isHeld={heldSeats.includes(selectedSeat)}
            isFull={heldSeats.length >= MAX_HELD_SEATS}
            onHold={() => holds.hold(selectedSeat)}
            onRelease={() => holds.release(selectedSeat)}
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

        <div className="dock">
          {!seat && (
            <PriceGuide
              prices={venue.prices}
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
