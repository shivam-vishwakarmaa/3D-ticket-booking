import { useSyncExternalStore } from 'react';
import { type BookingState, createBookingStore } from './bookingStore';
import { type ChaosSettings, createChaosStore, disturb } from './chaos';
import { connectToServer } from './connection';

export const chaos = createChaosStore();
export const booking = createBookingStore(disturb(connectToServer(), chaos.getSnapshot));

let wasOffline = false;
chaos.subscribe(() => {
  const { isOffline } = chaos.getSnapshot();
  if (wasOffline && !isOffline) booking.reconnect();
  wasOffline = isOffline;
});

export function useBooking(): BookingState {
  return useSyncExternalStore(booking.subscribe, booking.getSnapshot);
}

export function useChaos(): ChaosSettings {
  return useSyncExternalStore(chaos.subscribe, chaos.getSnapshot);
}
