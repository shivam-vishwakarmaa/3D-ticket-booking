import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Color } from 'three';
import { PRICE_CATEGORIES, type PriceCategoryId } from '../venue/priceCategories';
import type { SeatLayout } from '../venue/types';
import { createSeatMeshes } from './seatMeshes';

const CATEGORY_COLORS = new Map<PriceCategoryId, Color>(
  PRICE_CATEGORIES.map(({ id, color }) => [id, new Color(color)]),
);
const FADED_COLOR = new Color('#2c3348');
const TAKEN_COLOR = new Color('#1d202b');
/** Not used by any price, so your own seats always stand out. */
export const YOUR_SEAT_COLOR = new Color('#2ff5d0');

interface SeatsProps {
  layout: SeatLayout;
  selectedSeat: number | null;
  /** Held or already booked by this person. */
  yourSeats: readonly number[];
  takenSeats: ReadonlySet<number>;
  /** When set, seats in every other category fade into the background. */
  highlighted: PriceCategoryId | null;
}

export function Seats({
  layout,
  selectedSeat,
  yourSeats,
  takenSeats,
  highlighted,
}: SeatsProps) {
  const invalidate = useThree((state) => state.invalidate);
  const seats = useMemo(() => createSeatMeshes(layout), [layout]);
  useEffect(() => () => seats.dispose(), [seats]);

  useLayoutEffect(() => {
    const yours = new Set(yourSeats);
    if (selectedSeat !== null) yours.add(selectedSeat);

    const colors = new Array<Color>(layout.count);
    for (const { firstSeat, seatCount, category } of layout.rows) {
      const isFaded = highlighted !== null && highlighted !== category;
      const color = isFaded ? FADED_COLOR : CATEGORY_COLORS.get(category)!;
      colors.fill(color, firstSeat, firstSeat + seatCount);
    }
    for (const seat of takenSeats) colors[seat] = TAKEN_COLOR;
    for (const seat of yours) colors[seat] = YOUR_SEAT_COLOR;

    seats.paint((seat) => colors[seat]!);
    invalidate();
  }, [seats, layout, selectedSeat, yourSeats, takenSeats, highlighted, invalidate]);

  return <primitive object={seats.group} />;
}
