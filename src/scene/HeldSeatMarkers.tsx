import { seatPosition } from '../venue/seatQueries';
import type { SeatLayout } from '../venue/types';
import { YOUR_SEAT_COLOR } from './Seats';

const MARKER_HEIGHT = 4.5;

interface HeldSeatMarkersProps {
  layout: SeatLayout;
  seats: readonly number[];
}

/** Pointers above the held seats, since one seat is hard to spot from far away. */
export function HeldSeatMarkers({ layout, seats }: HeldSeatMarkersProps) {
  return seats.map((seat) => {
    const { x, y, z } = seatPosition(layout, seat);
    return (
      <mesh
        key={seat}
        position={[x, y + 1.5 + MARKER_HEIGHT / 2, z]}
        // Upside down, so the tip points at the seat.
        rotation={[Math.PI, 0, 0]}
        // Clicks pass through to the seats behind.
        raycast={() => null}
      >
        <coneGeometry args={[1.5, MARKER_HEIGHT, 4]} />
        <meshStandardMaterial
          color={YOUR_SEAT_COLOR}
          emissive={YOUR_SEAT_COLOR}
          emissiveIntensity={0.6}
          flatShading
        />
      </mesh>
    );
  });
}
