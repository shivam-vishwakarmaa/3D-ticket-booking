import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, type InstancedMesh, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PRICE_CATEGORIES, type PriceCategoryId } from '../venue/priceCategories';
import type { SeatLayout } from '../venue/types';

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

/**
 * Every seat is the same shape, so the shape is sent to the graphics card once
 * and drawn thousands of times in a single draw call.
 */
export function Seats({
  layout,
  selectedSeat,
  yourSeats,
  takenSeats,
  highlighted,
}: SeatsProps) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  const geometry = useMemo(createChairGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const seats = mesh.current;
    if (!seats) return;

    const placement = new Object3D();
    for (let seat = 0; seat < layout.count; seat++) {
      placement.position.fromArray(layout.positions, seat * 3);
      placement.rotation.y = layout.yaws[seat]!;
      placement.updateMatrix();
      seats.setMatrixAt(seat, placement.matrix);
    }
    seats.instanceMatrix.needsUpdate = true;
    seats.computeBoundingSphere();
    invalidate();
  }, [layout, invalidate]);

  // Separate from the positions, so changing a colour does not move any seats.
  useLayoutEffect(() => {
    const seats = mesh.current;
    if (!seats) return;

    for (const { firstSeat, seatCount, category } of layout.rows) {
      const isFaded = highlighted !== null && highlighted !== category;
      const color = isFaded ? FADED_COLOR : CATEGORY_COLORS.get(category)!;
      for (let seat = firstSeat; seat < firstSeat + seatCount; seat++) {
        seats.setColorAt(seat, color);
      }
    }
    for (const seat of takenSeats) seats.setColorAt(seat, TAKEN_COLOR);
    for (const seat of yourSeats) seats.setColorAt(seat, YOUR_SEAT_COLOR);
    if (selectedSeat !== null) seats.setColorAt(selectedSeat, YOUR_SEAT_COLOR);

    if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
    invalidate();
  }, [layout, selectedSeat, yourSeats, takenSeats, highlighted, invalidate]);

  return (
    // The key makes a new mesh if the number of seats changes, as it cannot grow.
    <instancedMesh key={layout.count} ref={mesh} args={[geometry, undefined, layout.count]}>
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  );
}

/** A simple chair that stands on y = 0 and faces -z. */
function createChairGeometry() {
  const base = new BoxGeometry(0.46, 0.08, 0.42).translate(0, 0.42, 0);
  const back = new BoxGeometry(0.46, 0.5, 0.07).translate(0, 0.67, 0.2);
  const chair = mergeGeometries([base, back]);
  base.dispose();
  back.dispose();
  return chair;
}
