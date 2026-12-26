import { STAGE } from '../scene/dimensions';
import { describeSeat, type Point, seatPosition } from './seatQueries';
import type { SeatLayout, SeatRow } from './types';

/** Eye level of a seated adult, above the floor they sit on. */
export const EYE_HEIGHT = 1.2;
const TOP_OF_HEAD = 1.3;
const PERFORMER_HEIGHT = 1.8;
/** At this distance or closer, the stage could not look any better. */
const IDEAL_DISTANCE = 20;

/** How much each part counts. They add up to 1. */
const WEIGHTS = { size: 0.55, direction: 0.25, clearness: 0.2 };

/** A row further ahead than this is too far away to block anyone. */
const FURTHEST_ROW_AHEAD = 8;
/** Rows whose middles are this close, side to side, are behind each other. */
const SAME_LINE = 4;

function middleOf(layout: SeatLayout, { firstSeat, seatCount }: SeatRow): Point {
  return seatPosition(layout, firstSeat + Math.floor(seatCount / 2));
}

/** The people directly in front of a row, wherever their section is. */
function findRowAhead(layout: SeatLayout, rowIndex: number): Point | null {
  const row = layout.rows[rowIndex]!;
  const previous = layout.rows[rowIndex - 1];
  if (previous?.section === row.section) return middleOf(layout, previous);

  // The front row of a section can still have another section ahead of it.
  const own = middleOf(layout, row);
  const yaw = layout.yaws[row.firstSeat + Math.floor(row.seatCount / 2)]!;
  let nearest: Point | null = null;
  let nearestDistance = FURTHEST_ROW_AHEAD;

  for (const other of layout.rows) {
    const point = middleOf(layout, other);
    const dx = point.x - own.x;
    const dz = point.z - own.z;
    const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
    const sideways = Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz);
    if (ahead > 0.1 && ahead < nearestDistance && sideways < SAME_LINE) {
      nearest = point;
      nearestDistance = ahead;
    }
  }
  return nearest;
}

/**
 * How much of the performer shows above the person in front: 1 is everything
 * and 0 is nothing. All slopes are measured from this person's eyes.
 */
function clearnessFrom(
  layout: SeatLayout,
  seat: number,
  own: Point,
  ahead: Point | null,
): number {
  if (!ahead) return 1;
  const rowDepth = Math.hypot(own.x - ahead.x, own.z - ahead.z);
  const { x, y, z } = seatPosition(layout, seat);
  const toStageX = -x;
  const toStageZ = layout.stageZ - z;
  const distance = Math.hypot(toStageX, toStageZ);

  // Looking sideways along the rows, the next head on the way is further off.
  const yaw = layout.yaws[seat]!;
  const straightness = (-Math.sin(yaw) * toStageX - Math.cos(yaw) * toStageZ) / distance;
  const headDistance = rowDepth / Math.max(straightness, 0.2);

  const eye = y + EYE_HEIGHT;
  const overHead = (ahead.y + TOP_OF_HEAD - eye) / headDistance;
  const feet = (STAGE.height - eye) / distance;
  const top = (STAGE.height + PERFORMER_HEIGHT - eye) / distance;

  const visible = (top - Math.max(feet, overHead)) / (top - feet);
  return Math.min(Math.max(visible, 0), 1);
}

export interface ViewScores {
  /** From 0 to 100 for each seat. */
  scores: Float32Array;
  /** From 0 to 1 for each seat. */
  clearness: Float32Array;
}

/** Scores the view from every seat. It depends only on the shape of the venue. */
export function scoreViews(layout: SeatLayout): ViewScores {
  const result = {
    scores: new Float32Array(layout.count),
    clearness: new Float32Array(layout.count),
  };

  layout.rows.forEach((row, rowIndex) => {
    const { firstSeat, seatCount } = row;
    const own = middleOf(layout, row);
    const ahead = findRowAhead(layout, rowIndex);

    for (let seat = firstSeat; seat < firstSeat + seatCount; seat++) {
      const { distanceToStage, sideAngle } = describeSeat(layout, seat);
      const clear = clearnessFrom(layout, seat, own, ahead);
      // Twice as far away looks half as big.
      const size = Math.min(IDEAL_DISTANCE / distanceToStage, 1);
      const direction = Math.max(Math.cos((sideAngle * Math.PI) / 180), 0);

      result.clearness[seat] = clear;
      result.scores[seat] =
        100 *
        (WEIGHTS.size * size + WEIGHTS.direction * direction + WEIGHTS.clearness * clear);
    }
  });
  return result;
}

export function describeClearness(clear: number): string {
  if (clear > 0.8) return 'Clear view';
  if (clear > 0.3) return 'Partly blocked by the row in front';
  return 'Often blocked by the row in front';
}
