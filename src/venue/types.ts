import type { PriceCategoryId } from './priceCategories';

/** All distances are metres and all angles are radians. */

export interface Oval {
  radiusX: number;
  radiusZ: number;
}

/** A curved, stepped stand that wraps around the arena floor. */
export interface StandConfig {
  id: string;
  name: string;
  /** Sections are numbered upwards from here, such as 101, 102, 103. */
  firstSection: number;
  sections: number;
  rows: number;
  /** Gap between the edge of the floor and the front of the stand. */
  offset: number;
  /** Height of the front row above the floor. */
  baseHeight: number;
  rowDepth: number;
  rowRise: number;
  /** The stand runs this far to each side of the point facing the stage. */
  halfAngle: number;
  /**
   * The category of each section, from the one nearest the stage to the one
   * facing it. Both sides match, so this covers half of the sections.
   */
  categories: readonly PriceCategoryId[];
}

/** Rectangular blocks of seats on the arena floor. */
export interface FloorBlocksConfig {
  columns: number;
  blocksDeep: number;
  rows: number;
  seatsPerRow: number;
  rowDepth: number;
  /** Walkway between neighbouring blocks. */
  gap: number;
  /** Position of the front row, nearest the stage. */
  frontZ: number;
  /** The category of each line of blocks, starting nearest the stage. */
  categories: readonly PriceCategoryId[];
}

export interface VenueConfig {
  id: string;
  name: string;
  artist: string;
  /** Centre of the stage. It is negative, as the stage is at the -z end. */
  stageZ: number;
  floor: Oval;
  floorBlocks: FloorBlocksConfig;
  stands: readonly StandConfig[];
  /** Ticket price in rupees for each category. */
  prices: Readonly<Record<PriceCategoryId, number>>;
}

export interface SeatRow {
  section: string;
  row: string;
  category: PriceCategoryId;
  /** Index of the first seat of this row in the layout arrays. */
  firstSeat: number;
  seatCount: number;
}

/**
 * Seats are stored in flat arrays instead of one object each. Seat `i` has its
 * position at `positions[i * 3]` onwards and the way it faces at `yaws[i]`.
 */
export interface SeatLayout {
  count: number;
  positions: Float32Array;
  /** Rotation around the y axis. Zero faces the stage end (-z). */
  yaws: Float32Array;
  rows: readonly SeatRow[];
  /** Copied from the venue, because distances are measured to the stage. */
  stageZ: number;
}
