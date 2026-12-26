import { useEffect, useRef, useState } from 'react';
import { CALM } from './booking/chaos';
import { BookingContext, getBookingStore, useChaos } from './booking/useBooking';
import { ConcertPage } from './pages/ConcertPage';
import { ConcertsPage } from './pages/ConcertsPage';
import { type Concert, findConcert, formatDate } from './concerts/concerts';
import { concertsLink, type Route, useRoute } from './router';
import { VIEW_PANEL_ID } from './useFocus';

export function App() {
  const route = useRoute();
  const [isChaosOpen, setIsChaosOpen] = useState(false);
  const isCalm = shallowEqual(useChaos(), CALM);
  const concert = route.page === 'concert' ? findConcert(route.id) : undefined;
  const lastConcertId = usePageChange(route, concert);

  return (
    <div className="app">
      <header className="app-header">
        <a className="wordmark" href={concertsLink()}>
          SeatStorm
        </a>
        {concert && (
          <>
            <p className="now-showing">
              {concert.artist}
              <span className="muted wide-only">
                {' '}
                at {concert.venue.name}, {formatDate(concert.date)}
              </span>
            </p>
            <button
              type="button"
              className={`button button-quiet button-small network-button ${isCalm ? '' : 'is-broken'}`}
              aria-label={isCalm ? 'Break the network' : 'Network is broken'}
              aria-expanded={isChaosOpen}
              aria-controls="chaos-panel"
              onClick={() => setIsChaosOpen(!isChaosOpen)}
            >
              {isCalm ? (
                <>
                  <span className="wide-only">Break the </span>network
                </>
              ) : (
                <>
                  Network<span className="wide-only"> is broken</span>
                </>
              )}
            </button>
          </>
        )}
      </header>

      {concert ? (
        <BookingContext value={getBookingStore(concert.id)}>
          {/* The key starts again with nothing selected in the next concert. */}
          <ConcertPage key={concert.id} concert={concert} isChaosOpen={isChaosOpen} />
        </BookingContext>
      ) : route.page === 'concerts' ? (
        <ConcertsPage filters={route.filters} lastConcertId={lastConcertId} />
      ) : (
        <main id={VIEW_PANEL_ID} className="concerts-page" tabIndex={-1}>
          <h1>This page does not exist</h1>
          <p>
            <a href={concertsLink()}>See all upcoming concerts</a>
          </p>
        </main>
      )}
    </div>
  );
}

/**
 * Does what a browser does by itself on a normal website: gives each page its
 * own title, and starts keyboard and screen reader users at the new page.
 * Returns the concert that was open before this page.
 */
function usePageChange(route: Route, concert: Concert | undefined): string | null {
  const page = route.page === 'concert' ? route.id : route.page;
  const [visited, setVisited] = useState<{ page: string; previous: string | null }>({
    page,
    previous: null,
  });
  // Set while rendering, so the new page already knows where it came from.
  if (visited.page !== page) setVisited({ page, previous: visited.page });
  const isFirstPage = useRef(page);

  useEffect(() => {
    document.title = concert
      ? `${concert.artist} at ${concert.venue.name} | SeatStorm`
      : 'SeatStorm: see the view before you book';
  }, [concert]);

  useEffect(() => {
    // The first page starts at its top, like any other website.
    if (isFirstPage.current === page) return;
    isFirstPage.current = '';
    // The concerts page may already have put it on the last concert.
    if (document.activeElement === document.body) {
      document.getElementById(VIEW_PANEL_ID)?.focus();
    }
  }, [page]);

  return visited.previous;
}

function shallowEqual<T extends object>(a: T, b: T): boolean {
  return (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
}
