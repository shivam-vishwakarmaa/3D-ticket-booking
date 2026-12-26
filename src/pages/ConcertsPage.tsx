import { useEffect, useRef } from 'react';
import { Poster } from '../components/Poster';
import { type Concert, CONCERTS, formatDate, GENRES, lowestPrice } from '../concerts/concerts';
import {
  type Filters,
  filterConcerts,
  NO_FILTERS,
  SORT_ORDERS,
  type SortOrder,
} from '../concerts/filterConcerts';
import { concertLink, replaceFilters } from '../router';
import { formatPrice } from '../venue/priceCategories';

const CITIES = [...new Set(CONCERTS.map(({ venue }) => venue.city))].sort();

interface ConcertsPageProps {
  filters: Filters;
  /** The concert someone just came back from, if any. */
  lastConcertId: string | null;
}

export function ConcertsPage({ filters, lastConcertId }: ConcertsPageProps) {
  const concerts = filterConcerts(CONCERTS, filters);
  const hasFilters = filters.search !== '' || filters.genre !== '' || filters.city !== '';
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);

  // Carry on where they left. The focus also scrolls the card into view.
  useEffect(() => {
    if (!lastConcertId) return;
    list.current
      ?.querySelector<HTMLElement>(`[href="${concertLink(lastConcertId)}"]`)
      ?.focus();
  }, [lastConcertId]);

  const change = (changes: Partial<Filters>) => replaceFilters({ ...filters, ...changes });
  const clear = () => {
    replaceFilters({ ...NO_FILTERS, sort: filters.sort });
    // The button disappears, so move the focus to where people start again.
    search.current?.focus();
  };

  return (
    <main className="concerts-page">
      <h1>Upcoming concerts</h1>
      <p className="muted">See the stage from your exact seat before you book it.</p>

      <form role="search" className="filters" onSubmit={(event) => event.preventDefault()}>
        <label className="filter-search">
          Search
          <input
            ref={search}
            type="search"
            placeholder="Artist, venue or city"
            value={filters.search}
            onChange={(event) => change({ search: event.target.value })}
          />
        </label>
        <label>
          Genre
          <select
            value={filters.genre}
            onChange={(event) => change({ genre: event.target.value })}
          >
            <option value="">All genres</option>
            {GENRES.map((genre) => (
              <option key={genre}>{genre}</option>
            ))}
          </select>
        </label>
        <label>
          City
          <select value={filters.city} onChange={(event) => change({ city: event.target.value })}>
            <option value="">All cities</option>
            {CITIES.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <label>
          Sort by
          <select
            value={filters.sort}
            onChange={(event) => change({ sort: event.target.value as SortOrder })}
          >
            {Object.entries(SORT_ORDERS).map(([order, name]) => (
              <option key={order} value={order}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </form>

      <div className="result-count">
        <p role="status">{describeCount(concerts.length)}</p>
        {hasFilters && (
          <button type="button" className="text-button" onClick={clear}>
            Clear filters
          </button>
        )}
      </div>

      {concerts.length === 0 ? (
        <p className="no-results">Try a different word, or another genre or city.</p>
      ) : (
        <ul ref={list} className="concert-list">
          {concerts.map((concert) => (
            <ConcertCard key={concert.id} concert={concert} />
          ))}
        </ul>
      )}
    </main>
  );
}

function ConcertCard({ concert }: { concert: Concert }) {
  const { id, artist, genre, date, venue, poster } = concert;
  return (
    <li className="concert-card">
      <Poster design={poster} />
      <div className="concert-card-text">
        <p className="concert-date">
          <time dateTime={date.toISOString()}>{formatDate(date)}</time>
        </p>
        <h2>
          {/* The link covers the whole card, but is read out as the name only. */}
          <a href={concertLink(id)}>{artist}</a>
        </h2>
        <p className="muted">
          {venue.name}, {venue.city}
        </p>
        <p className="concert-card-footer">
          <span className="muted">{genre}</span>
          <span>
            From <strong>{formatPrice(lowestPrice(concert))}</strong>
          </span>
        </p>
      </div>
    </li>
  );
}

function describeCount(count: number): string {
  if (count === 0) return 'No concerts match';
  return count === 1 ? '1 concert' : `${count} concerts`;
}
