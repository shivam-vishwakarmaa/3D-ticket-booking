import { useEffect, useState } from 'react';
import { CALM } from './booking/chaos';
import { BookingContext, getBookingStore, useChaos } from './booking/useBooking';
import { Concert } from './Concert';
import { findVenue, VENUES } from './venue/venues';

/** The venue is in the address, so it survives a refresh and can be shared. */
const venueInAddress = () => findVenue(window.location.hash.slice(1));

export function App() {
  const [venue, setVenue] = useState(venueInAddress);
  const [isChaosOpen, setIsChaosOpen] = useState(false);
  const isCalm = shallowEqual(useChaos(), CALM);

  // Changing the address is what changes the venue, so the Back button works.
  useEffect(() => {
    const follow = () => setVenue(venueInAddress());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <p className="wordmark">SeatStorm</p>
        <select
          className="venue-select"
          aria-label="Concert"
          value={venue.id}
          onChange={(event) => {
            window.location.hash = event.target.value;
          }}
        >
          {VENUES.map(({ id, name, artist }) => (
            <option key={id} value={id}>
              {artist} at {name}
            </option>
          ))}
        </select>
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
      </header>
      <BookingContext value={getBookingStore(venue.id)}>
        {/* The key starts again with nothing selected in the new venue. */}
        <Concert key={venue.id} venue={venue} isChaosOpen={isChaosOpen} />
      </BookingContext>
    </div>
  );
}

function shallowEqual<T extends object>(a: T, b: T): boolean {
  return (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
}
