import { useBookingStore } from '../booking/useBooking';

export type SeatStatus =
  | 'connecting'
  | 'free'
  | 'held'
  | 'booking'
  | 'booked'
  | 'taken'
  | 'limit-reached';

interface HoldButtonProps {
  seat: number;
  status: SeatStatus;
}

/** One button that changes, so keyboard focus is not lost after a press. */
export function HoldButton({ seat, status }: HoldButtonProps) {
  const booking = useBookingStore();
  const isHeld = status === 'held';
  return (
    <button
      type="button"
      className="button"
      disabled={!isHeld && status !== 'free'}
      onClick={() => (isHeld ? booking.release(seat) : booking.hold([seat]))}
    >
      {isHeld ? 'Release this seat' : 'Hold this seat'}
    </button>
  );
}
