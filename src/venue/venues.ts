import type { VenueConfig } from './types';

const degrees = (value: number) => (value * Math.PI) / 180;

// All venues and artists are invented. A new venue needs only a new object here:
// its seats, stands, prices, camera and seat map all follow from these numbers.

/** A large arena with the crowd on three sides. */
export const crescentArena: VenueConfig = {
  id: 'crescent-arena',
  name: 'Crescent Arena',
  artist: 'The Glasshouse Tigers',
  stageZ: -44,
  prices: {
    front: 12_000,
    premium: 8_000,
    standard: 5_000,
    value: 3_000,
    budget: 1_500,
  },
  floor: { radiusX: 42, radiusZ: 60 },
  floorBlocks: {
    columns: 3,
    blocksDeep: 4,
    rows: 16,
    seatsPerRow: 29,
    rowDepth: 0.9,
    gap: 3,
    frontZ: -28,
    categories: ['front', 'premium', 'premium', 'standard'],
  },
  stands: [
    {
      id: 'lower',
      name: 'Lower stand',
      firstSection: 101,
      sections: 16,
      rows: 20,
      offset: 3,
      baseHeight: 1.5,
      rowDepth: 0.85,
      rowRise: 0.4,
      halfAngle: degrees(125),
      // Beside the stage is close, but the view is from the side.
      categories: [
        'standard',
        'premium',
        'premium',
        'standard',
        'standard',
        'standard',
        'value',
        'value',
      ],
    },
    {
      id: 'upper',
      name: 'Upper stand',
      firstSection: 201,
      sections: 20,
      rows: 22,
      offset: 24,
      baseHeight: 11,
      rowDepth: 0.85,
      rowRise: 0.55,
      halfAngle: degrees(120),
      categories: [
        'budget',
        'value',
        'value',
        'value',
        'value',
        'value',
        'budget',
        'budget',
        'budget',
        'budget',
      ],
    },
  ],
};

/** A small hall that faces the stage like a theatre, with a balcony. */
export const lanternHall: VenueConfig = {
  id: 'lantern-hall',
  name: 'Lantern Hall',
  artist: 'Paper Monsoon',
  stageZ: -30,
  prices: {
    front: 9_000,
    premium: 6_000,
    standard: 4_000,
    value: 2_500,
    budget: 1_200,
  },
  floor: { radiusX: 26, radiusZ: 30 },
  floorBlocks: {
    columns: 3,
    blocksDeep: 2,
    rows: 12,
    seatsPerRow: 22,
    rowDepth: 0.9,
    gap: 2,
    frontZ: -14,
    categories: ['front', 'premium'],
  },
  stands: [
    {
      id: 'stalls',
      name: 'Stalls',
      firstSection: 101,
      sections: 8,
      rows: 14,
      offset: 2,
      baseHeight: 0.8,
      rowDepth: 0.85,
      rowRise: 0.35,
      halfAngle: degrees(80),
      categories: ['value', 'standard', 'premium', 'premium'],
    },
    {
      id: 'balcony',
      name: 'Balcony',
      firstSection: 201,
      sections: 8,
      rows: 10,
      offset: 15,
      baseHeight: 8,
      rowDepth: 0.85,
      rowRise: 0.6,
      halfAngle: degrees(75),
      categories: ['budget', 'budget', 'value', 'standard'],
    },
  ],
};

/** A huge stadium with three stands on top of each other. */
export const meridianStadium: VenueConfig = {
  id: 'meridian-stadium',
  name: 'Meridian Stadium',
  artist: 'Saffron Voltage',
  stageZ: -56,
  prices: {
    front: 15_000,
    premium: 9_500,
    standard: 6_000,
    value: 3_500,
    budget: 1_800,
  },
  floor: { radiusX: 48, radiusZ: 72 },
  floorBlocks: {
    columns: 3,
    blocksDeep: 5,
    rows: 16,
    seatsPerRow: 32,
    rowDepth: 0.9,
    gap: 3,
    frontZ: -40,
    categories: ['front', 'premium', 'premium', 'standard', 'standard'],
  },
  stands: [
    {
      id: 'lower',
      name: 'Lower stand',
      firstSection: 101,
      sections: 18,
      rows: 22,
      offset: 3,
      baseHeight: 1.5,
      rowDepth: 0.85,
      rowRise: 0.4,
      halfAngle: degrees(125),
      categories: [
        'standard',
        'premium',
        'premium',
        'standard',
        'standard',
        'standard',
        'value',
        'value',
        'value',
      ],
    },
    {
      id: 'middle',
      name: 'Middle stand',
      firstSection: 201,
      sections: 20,
      rows: 18,
      offset: 25,
      baseHeight: 12,
      rowDepth: 0.85,
      rowRise: 0.5,
      halfAngle: degrees(120),
      categories: [
        'value',
        'standard',
        'standard',
        'value',
        'value',
        'value',
        'value',
        'value',
        'value',
        'value',
      ],
    },
    {
      id: 'upper',
      name: 'Upper stand',
      firstSection: 301,
      sections: 22,
      rows: 20,
      offset: 44,
      baseHeight: 23,
      rowDepth: 0.85,
      rowRise: 0.65,
      halfAngle: degrees(115),
      categories: Array(11).fill('budget'),
    },
  ],
};

export const VENUES: readonly VenueConfig[] = [crescentArena, lanternHall, meridianStadium];

/** Falls back to the first venue, as the id can come from an old link. */
export function findVenue(id: string): VenueConfig {
  return VENUES.find((venue) => venue.id === id) ?? crescentArena;
}
