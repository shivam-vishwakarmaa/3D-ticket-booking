import { growOval, inwardYaw, measureArc, pointOnOval } from './oval';
import type { PriceCategoryId } from './priceCategories';
import type { Oval, SeatLayout, SeatRow, StandConfig, VenueConfig } from './types';

/** Distance between the centres of neighbouring seats. */
export const SEAT_SPACING = 0.55;
const AISLE_WIDTH = 1.2;
/** Where the seat sits on its step, from 0 (front edge) to 1 (back edge). */
const SEAT_DEPTH_ON_STEP = 0.6;

interface LayoutBuilder {
  positions: number[];
  yaws: number[];
  rows: SeatRow[];
}

/** Turns a venue's settings into the position of every seat. */
export function createSeatLayout(venue: VenueConfig): SeatLayout {
  const builder: LayoutBuilder = { positions: [], yaws: [], rows: [] };

  addFloorBlocks(builder, venue);
  for (const stand of venue.stands) addStand(builder, venue.floor, stand);

  return {
    count: builder.yaws.length,
    positions: Float32Array.from(builder.positions),
    yaws: Float32Array.from(builder.yaws),
    rows: builder.rows,
    stageZ: venue.stageZ,
  };
}

function addFloorBlocks(builder: LayoutBuilder, venue: VenueConfig) {
  const { columns, blocksDeep, rows, seatsPerRow, rowDepth, gap, frontZ, categories } =
    venue.floorBlocks;
  checkCategories('floor', categories, blocksDeep);

  const blockWidth = seatsPerRow * SEAT_SPACING;
  const totalWidth = columns * blockWidth + (columns - 1) * gap;

  for (let depth = 0; depth < blocksDeep; depth++) {
    for (let column = 0; column < columns; column++) {
      const left = -totalWidth / 2 + column * (blockWidth + gap);
      const front = frontZ + depth * (rows * rowDepth + gap);
      const section = `F${depth * columns + column + 1}`;

      for (let row = 0; row < rows; row++) {
        startRow(builder, section, row, categories[depth]!, seatsPerRow);
        for (let seat = 0; seat < seatsPerRow; seat++) {
          builder.positions.push(left + (seat + 0.5) * SEAT_SPACING, 0, front + row * rowDepth);
          builder.yaws.push(0);
        }
      }
    }
  }
}

function addStand(builder: LayoutBuilder, floor: Oval, stand: StandConfig) {
  checkCategories(stand.id, stand.categories, Math.ceil(stand.sections / 2));

  // Section edges are fixed angles, so the aisles line up from front to back.
  const frontRow = measureArc(growOval(floor, stand.offset), -stand.halfAngle, stand.halfAngle);
  const edges = Array.from({ length: stand.sections + 1 }, (_, i) =>
    frontRow.angleAt((frontRow.length * i) / stand.sections),
  );

  const rowArcs = Array.from({ length: stand.rows }, (_, row) => {
    const oval = growOval(floor, stand.offset + (row + SEAT_DEPTH_ON_STEP) * stand.rowDepth);
    return { oval, ruler: measureArc(oval, -stand.halfAngle, stand.halfAngle) };
  });

  for (let section = 0; section < stand.sections; section++) {
    const name = String(stand.firstSection + section);
    const fromStage = Math.min(section, stand.sections - 1 - section);
    const category = stand.categories[fromStage]!;

    rowArcs.forEach(({ oval, ruler }, row) => {
      const from = ruler.distanceAt(edges[section]!);
      const to = ruler.distanceAt(edges[section + 1]!);
      const seatCount = Math.floor((to - from - AISLE_WIDTH) / SEAT_SPACING);
      // Centre the seats so the leftover space is shared by both aisles.
      const firstSeat = (from + to) / 2 - ((seatCount - 1) * SEAT_SPACING) / 2;
      const height = stand.baseHeight + row * stand.rowRise;

      startRow(builder, name, row, category, seatCount);
      for (let seat = 0; seat < seatCount; seat++) {
        const angle = ruler.angleAt(firstSeat + seat * SEAT_SPACING);
        const { x, z } = pointOnOval(oval, angle);
        builder.positions.push(x, height, z);
        builder.yaws.push(inwardYaw(oval, angle));
      }
    });
  }
}

/** Catches a mistake in the venue settings before it becomes a missing price. */
function checkCategories(name: string, categories: readonly PriceCategoryId[], needed: number) {
  if (categories.length !== needed) {
    throw new Error(`${name}: expected ${needed} price categories, got ${categories.length}`);
  }
}

function startRow(
  builder: LayoutBuilder,
  section: string,
  row: number,
  category: PriceCategoryId,
  seatCount: number,
) {
  builder.rows.push({
    section,
    row: rowLetter(row),
    category,
    firstSeat: builder.yaws.length,
    seatCount,
  });
}

/** 0 is A, 25 is Z, 26 is AA. */
export function rowLetter(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : rowLetter(Math.floor(index / 26) - 1) + letter;
}
