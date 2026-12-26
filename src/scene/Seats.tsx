import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, type InstancedMesh, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SeatLayout } from '../venue/types';

/** Neighbouring sections alternate, so each one is easy to pick out. */
const SECTION_COLORS = [new Color('#7f8fc4'), new Color('#6474ad')] as const;

const SELECTED_COLOR = new Color('#ff9d1f');

interface SeatsProps {
  layout: SeatLayout;
  selectedSeat: number | null;
}

/**
 * Every seat is the same shape, so the shape is sent to the graphics card once
 * and drawn thousands of times in a single draw call.
 */
export function Seats({ layout, selectedSeat }: SeatsProps) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  const geometry = useMemo(createChairGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useLayoutEffect(() => {
    const seats = mesh.current;
    if (!seats) return;

    const { positions, yaws, rows } = layout;
    const placement = new Object3D();

    for (const { firstSeat, seatCount, sectionIndex } of rows) {
      const color = SECTION_COLORS[sectionIndex % 2 === 0 ? 0 : 1];
      for (let seat = firstSeat; seat < firstSeat + seatCount; seat++) {
        placement.position.fromArray(positions, seat * 3);
        placement.rotation.y = yaws[seat]!;
        placement.updateMatrix();
        seats.setMatrixAt(seat, placement.matrix);
        seats.setColorAt(seat, color);
      }
    }

    seats.instanceMatrix.needsUpdate = true;
    if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
    seats.computeBoundingSphere();
    invalidate();
  }, [layout, invalidate]);

  useLayoutEffect(() => {
    const seats = mesh.current;
    if (!seats || selectedSeat === null) return;

    const paint = (color: Color) => {
      seats.setColorAt(selectedSeat, color);
      if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
      invalidate();
    };

    const original = new Color();
    seats.getColorAt(selectedSeat, original);
    paint(SELECTED_COLOR);
    return () => paint(original);
  }, [layout, selectedSeat, invalidate]);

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
