import type { VenueConfig } from './types';

const degrees = (value: number) => (value * Math.PI) / 180;

/** An invented arena. Changing these numbers is all it takes to reshape it. */
export const crescentArena: VenueConfig = {
  id: 'crescent-arena',
  name: 'Crescent Arena',
  artist: 'The Glasshouse Tigers',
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
