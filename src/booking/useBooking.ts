import { createContext, useContext, useSyncExternalStore } from 'react';
import { findConcert } from '../concerts/concerts';
import { createStore } from '../store';
import { type BookingState, type BookingStore, createBookingStore } from './bookingStore';
import { type ChaosSettings, createChaosStore, disturb } from './chaos';
import { connectToServer } from './connection';
import { getActiveConcerts, getSession, setActiveConcert } from './session';

export const chaos = createChaosStore();

const stores = new Map<string, BookingStore>();
/** The latest state of every open booking, by concert. */
const allBookings = createStore<ReadonlyMap<string, BookingState>>(new Map());

/**
 * The booking for one concert. It stays open after leaving the page, so seats
 * held there are still held on the way back.
 */
export function getBookingStore(concertId: string): BookingStore {
  let store = stores.get(concertId);
  if (!store) {
    const connection = disturb(connectToServer(concertId), chaos.getSnapshot);
    store = createBookingStore(connection, getSession());
    stores.set(concertId, store);
    followBooking(concertId, store);
  }
  return store;
}

function followBooking(concertId: string, { subscribe, getSnapshot }: BookingStore) {
  subscribe(() => {
    const booking = getSnapshot();
    allBookings.set(new Map(allBookings.getSnapshot()).set(concertId, booking));
    // Before the first answer nothing is known, which is not the same as nothing.
    if (!booking.isConnected) return;
    setActiveConcert(concertId, booking.seats.length > 0 || booking.tickets.length > 0);
  });
}

// After a refresh, reconnect at once to where people have seats or tickets. The
// server only keeps their seats for a moment, whichever page they are on.
for (const id of getActiveConcerts()) if (findConcert(id)) getBookingStore(id);

let wasOffline = false;
chaos.subscribe(() => {
  const { isOffline } = chaos.getSnapshot();
  if (wasOffline && !isOffline) for (const store of stores.values()) store.reconnect();
  wasOffline = isOffline;
});

export const BookingContext = createContext<BookingStore | null>(null);

/** For changing the booking. Reading this alone never causes a new render. */
export function useBookingStore(): BookingStore {
  const store = useContext(BookingContext);
  if (!store) throw new Error('useBookingStore needs a BookingContext above it');
  return store;
}

/** For showing the booking. */
export function useBooking(): BookingState {
  const { subscribe, getSnapshot } = useBookingStore();
  return useSyncExternalStore(subscribe, getSnapshot);
}

export function useChaos(): ChaosSettings {
  return useSyncExternalStore(chaos.subscribe, chaos.getSnapshot);
}

export function useAllBookings(): ReadonlyMap<string, BookingState> {
  return useSyncExternalStore(allBookings.subscribe, allBookings.getSnapshot);
}
