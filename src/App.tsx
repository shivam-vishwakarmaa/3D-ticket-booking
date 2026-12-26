import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createSeatLayout } from './venue/seatLayout';
import { describeSeat } from './venue/seatQueries';
import { crescentArena } from './venue/venues';

// Three.js is large, so the page text appears first and the 3D code loads after it.
const VenueScene = lazy(() => import('./scene/VenueScene'));

export function App() {
  const venue = crescentArena;
  const layout = useMemo(() => createSeatLayout(venue), [venue]);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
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
              onSelectSeat={setSelectedSeat}
            />
          </Suspense>
        </div>
        <div className={seat ? 'intro intro-seated' : 'intro'}>
          <div aria-live="polite">
            {seat ? (
              <>
                <h1>
                  Section {seat.section}, Row {seat.row}, Seat {seat.number}
                </h1>
                <p>{Math.round(seat.distanceToStage)} m from the stage. Drag to look around.</p>
              </>
            ) : (
              <>
                <h1>See the view before you book the seat.</h1>
                <p>Click any seat to sit in it. Drag to turn the arena, scroll or pinch to zoom.</p>
              </>
            )}
          </div>
          {seat && (
            <button type="button" className="button" onClick={() => setSelectedSeat(null)}>
              Back to the arena
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
