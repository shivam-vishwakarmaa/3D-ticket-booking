import type { VenueConfig } from './types';

const degrees = (value: number) => (value * Math.PI) / 180;

/** An invented arena. Changing these numbers is all it takes to reshape it. */
export const crescentArena: VenueConfig = {
  id: 'crescent-arena',
  name: 'Crescent Arena',
  floor: { radiusX: 42, radiusZ: 60 },
  floorBlocks: {
    columns: 3,
    blocksDeep: 4,
    rows: 16,
    seatsPerRow: 29,
    rowDepth: 0.9,
    gap: 3,
    frontZ: -28,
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
    },
  ],
};
