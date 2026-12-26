import { useSyncExternalStore } from 'react';
import { type BookingState, createBookingStore } from './bookingStore';
import { connectToServer } from './connection';

export const booking = createBookingStore(connectToServer());

export function useBooking(): BookingState {
  return useSyncExternalStore(booking.subscribe, booking.getSnapshot);
}
