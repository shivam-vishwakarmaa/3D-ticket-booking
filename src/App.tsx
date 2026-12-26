import { lazy, Suspense } from 'react';
import { crescentArena } from './venue/venues';

// Three.js is large, so the page text appears first and the 3D code loads after it.
const VenueScene = lazy(() => import('./scene/VenueScene'));

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <p className="wordmark">SeatStorm</p>
      </header>
      <main className="app-main">
        <div className="scene">
          <Suspense fallback={<p className="scene-loading">Loading the arena…</p>}>
            <VenueScene venue={crescentArena} />
          </Suspense>
        </div>
        <div className="intro">
          <h1>See the view before you book the seat.</h1>
          <p>Drag to look around the arena. Scroll or pinch to zoom.</p>
        </div>
      </main>
    </div>
  );
}
