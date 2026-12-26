import { createContext, useContext, useSyncExternalStore } from 'react';
import { type BookingState, type BookingStore, createBookingStore } from './bookingStore';
import { type ChaosSettings, createChaosStore, disturb } from './chaos';
import { connectToServer } from './connection';
import { getSession } from './session';

export const chaos = createChaosStore();

const stores = new Map<string, BookingStore>();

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
  }
  return store;
}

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
