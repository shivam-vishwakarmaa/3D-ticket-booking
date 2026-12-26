import { STAGE } from '../scene/dimensions';
import type { PriceCategoryId } from './priceCategories';
import type { SeatLayout } from './types';

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface SeatDetails {
  section: string;
  row: string;
  /** Position in the row, counting from 1. */
  number: number;
  category: PriceCategoryId;
  /** Straight-line distance to the front of the stage, in metres. */
  distanceToStage: number;
  /** Degrees from straight ahead: 0 faces the stage and 90 is beside it. */
  sideAngle: number;
}

export function seatPosition(layout: SeatLayout, seat: number): Point {
  if (!Number.isInteger(seat) || seat < 0 || seat >= layout.count) {
    throw new RangeError(`Seat ${seat} does not exist`);
  }
  return {
    x: layout.positions[seat * 3]!,
    y: layout.positions[seat * 3 + 1]!,
    z: layout.positions[seat * 3 + 2]!,
  };
}

export function describeSeat(layout: SeatLayout, seat: number): SeatDetails {
  const { x, y, z } = seatPosition(layout, seat);

  // Rows are stored in seat order, so binary search for the last row that
  // starts at or before this seat.
  let low = 0;
  let high = layout.rows.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (layout.rows[middle]!.firstSeat <= seat) low = middle;
    else high = middle - 1;
  }
  const { section, row, category, firstSeat } = layout.rows[low]!;
  const behindStageFront = z - (layout.stageZ + STAGE.depth / 2);

  return {
    section,
    row,
    number: seat - firstSeat + 1,
    category,
    distanceToStage: Math.hypot(x, y - STAGE.height, behindStageFront),
    sideAngle: (Math.atan2(Math.abs(x), behindStageFront) * 180) / Math.PI,
  };
}

/** Such as "107, Row K, Seat 1". */
export function seatName(layout: SeatLayout, seat: number): string {
  const { section, row, number } = describeSeat(layout, seat);
  return `${section}, Row ${row}, Seat ${number}`;
}

/** The closest seat to a point, or null if none is within reach. */
export function nearestSeat(layout: SeatLayout, point: Point, reach: number): number | null {
  const { positions, count } = layout;
  let nearest: number | null = null;
  // Comparing squared distances avoids a square root for every seat.
  let nearestSquared = reach * reach;

  for (let seat = 0; seat < count; seat++) {
    const dx = positions[seat * 3]! - point.x;
    const dy = positions[seat * 3 + 1]! - point.y;
    const dz = positions[seat * 3 + 2]! - point.z;
    const squared = dx * dx + dy * dy + dz * dz;
    if (squared <= nearestSquared) {
      nearest = seat;
      nearestSquared = squared;
    }
  }
  return nearest;
}
