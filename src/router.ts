import { useSyncExternalStore } from 'react';
import { GENRES } from './concerts/concerts';
import { type Filters, NO_FILTERS, SORT_ORDERS, type SortOrder } from './concerts/filterConcerts';
import { createStore } from './store';

/** Which page to show. It is worked out from the address and nothing else. */
export type Route =
  | { page: 'concerts'; filters: Filters }
  /** `seat` is one to sit in straight away, such as from a ticket. */
  | { page: 'concert'; id: string; seat: number | null }
  | { page: 'tickets' }
  | { page: 'not-found' };

/**
 * The page is kept after the # in the address. A server never sees that part,
 * so refreshing works on any host without extra settings.
 */
export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#/, '').split('?');
  const parts = path.split('/').filter(Boolean);

  if (parts.length === 0) return { page: 'concerts', filters: parseFilters(query) };
  if (parts.length === 1 && parts[0] === 'tickets') return { page: 'tickets' };
  if (parts.length === 2 && parts[0] === 'concerts') {
    const seat = new URLSearchParams(query).get('seat') ?? '';
    return { page: 'concert', id: parts[1]!, seat: /^\d+$/.test(seat) ? Number(seat) : null };
  }
  return { page: 'not-found' };
}

/** Anyone can type anything in the address, so unknown values are ignored. */
function parseFilters(query: string): Filters {
  const values = new URLSearchParams(query);
  const genre = values.get('genre') ?? '';
  const sort = values.get('sort') ?? '';
  return {
    search: values.get('search') ?? '',
    genre: (GENRES as readonly string[]).includes(genre) ? genre : '',
    city: values.get('city') ?? '',
    sort: Object.hasOwn(SORT_ORDERS, sort) ? (sort as SortOrder) : NO_FILTERS.sort,
  };
}

/** Leaves out filters that are not used, to keep the address short. */
export function concertsLink(filters: Filters = NO_FILTERS): string {
  const used = Object.entries(filters).filter(
    ([name, value]) => value !== NO_FILTERS[name as keyof Filters],
  );
  const query = new URLSearchParams(used).toString();
  return query ? `#/?${query}` : '#/';
}

export function concertLink(id: string, seat?: number): string {
  return seat === undefined ? `#/concerts/${id}` : `#/concerts/${id}?seat=${seat}`;
}

export const TICKETS_LINK = '#/tickets';

const route = createStore<Route>(parseRoute(globalThis.location?.hash ?? ''));
const update = () => route.set(parseRoute(window.location.hash));
// Links change the address by themselves, and so do the Back and Forward buttons.
globalThis.window?.addEventListener('hashchange', update);

export function useRoute(): Route {
  return useSyncExternalStore(route.subscribe, route.getSnapshot);
}

/**
 * Changes the filters without adding a step to the history. Otherwise, Back
 * would undo a search one letter at a time.
 */
export function replaceFilters(filters: Filters) {
  window.history.replaceState(null, '', concertsLink(filters));
  update();
}
