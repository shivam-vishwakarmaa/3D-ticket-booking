import type { VenueConfig } from '../venue/types';
import { crescentArena, lanternHall, meridianStadium } from '../venue/venues';
import type { PosterDesign } from './poster';

export const GENRES = ['Rock', 'Pop', 'Electronic', 'Folk', 'Jazz', 'Classical'] as const;
export type Genre = (typeof GENRES)[number];

export interface Concert {
  id: string;
  artist: string;
  genre: Genre;
  date: Date;
  /** The venue, with the ticket prices of this concert. */
  venue: VenueConfig;
  poster: PosterDesign;
}

interface Listing extends Omit<Concert, 'date' | 'venue'> {
  venue: VenueConfig;
  /** Counted from today, so that the concerts never lie in the past. */
  inDays: number;
  /** Such as "19:30". */
  time: string;
  /** How expensive this artist is, compared with the usual prices. */
  priceFactor: number;
}

// All artists are invented.
const LISTINGS: readonly Listing[] = [
  {
    id: 'glasshouse-tigers',
    artist: 'The Glasshouse Tigers',
    genre: 'Rock',
    venue: crescentArena,
    inDays: 9,
    time: '19:30',
    priceFactor: 1,
    poster: {
      pattern: 'arcs',
      background: ['#1b2a6b', '#d6456b', '#ffb347'],
      ink: 'rgb(255 244 220 / 0.75)',
    },
  },
  {
    id: 'paper-monsoon',
    artist: 'Paper Monsoon',
    genre: 'Folk',
    venue: lanternHall,
    inDays: 4,
    time: '18:00',
    priceFactor: 0.7,
    poster: {
      pattern: 'rain',
      background: ['#0f3d3e', '#2c7a6b', '#e2dfa2'],
      ink: 'rgb(240 250 235 / 0.7)',
    },
  },
  {
    id: 'saffron-voltage',
    artist: 'Saffron Voltage',
    genre: 'Electronic',
    venue: meridianStadium,
    inDays: 24,
    time: '20:00',
    priceFactor: 1.2,
    poster: {
      pattern: 'rays',
      background: ['#3b0a45', '#c2255c', '#ff922b'],
      ink: 'rgb(255 212 59 / 0.55)',
    },
  },
  {
    id: 'midnight-tiffin-club',
    artist: 'Midnight Tiffin Club',
    genre: 'Jazz',
    venue: lanternHall,
    inDays: 11,
    time: '21:00',
    priceFactor: 0.9,
    poster: {
      pattern: 'moons',
      background: ['#0b1026', '#1f2a5a', '#54407a'],
      ink: '#ffe8a3',
    },
  },
  {
    id: 'copper-lotus',
    artist: 'Copper Lotus',
    genre: 'Pop',
    venue: crescentArena,
    inDays: 15,
    time: '19:00',
    priceFactor: 1.3,
    poster: {
      pattern: 'arcs',
      background: ['#5c1a33', '#e8590c', '#ffd8a8'],
      ink: 'rgb(92 26 51 / 0.6)',
    },
  },
  {
    id: 'slow-local-trains',
    artist: 'Slow Local Trains',
    genre: 'Rock',
    venue: lanternHall,
    inDays: 2,
    time: '19:30',
    priceFactor: 0.6,
    poster: {
      pattern: 'stripes',
      background: ['#212529', '#495057', '#c92a2a'],
      ink: 'rgb(248 249 250 / 0.85)',
    },
  },
  {
    id: 'neon-paan',
    artist: 'Neon Paan',
    genre: 'Electronic',
    venue: crescentArena,
    inDays: 28,
    time: '21:30',
    priceFactor: 0.9,
    poster: {
      pattern: 'waves',
      background: ['#04111f', '#0b4f3c', '#0ca678'],
      ink: '#ff5fa2',
    },
  },
  {
    id: 'marigold-static',
    artist: 'Marigold Static',
    genre: 'Pop',
    venue: meridianStadium,
    inDays: 38,
    time: '18:30',
    priceFactor: 1.5,
    poster: {
      pattern: 'rays',
      background: ['#1864ab', '#74c0fc', '#fff3bf'],
      ink: 'rgb(240 140 0 / 0.75)',
    },
  },
  {
    id: 'quartet-for-rain',
    artist: 'Quartet for Rain',
    genre: 'Classical',
    venue: lanternHall,
    inDays: 19,
    time: '18:00',
    priceFactor: 0.8,
    poster: {
      pattern: 'rain',
      background: ['#1b1f3b', '#53599a', '#c5c9ea'],
      ink: 'rgb(255 255 255 / 0.65)',
    },
  },
  {
    id: 'loud-librarians',
    artist: 'The Loud Librarians',
    genre: 'Rock',
    venue: meridianStadium,
    inDays: 53,
    time: '19:00',
    priceFactor: 1,
    poster: {
      pattern: 'stripes',
      background: ['#2b2118', '#7f4f24', '#dda15e'],
      ink: 'rgb(254 250 224 / 0.85)',
    },
  },
  {
    id: 'blue-auto-quartet',
    artist: 'Blue Auto Quartet',
    genre: 'Jazz',
    venue: lanternHall,
    inDays: 26,
    time: '20:30',
    priceFactor: 0.7,
    poster: {
      pattern: 'waves',
      background: ['#03045e', '#0077b6', '#90e0ef'],
      ink: 'rgb(255 214 10 / 0.8)',
    },
  },
  {
    id: 'hundred-harmoniums',
    artist: 'A Hundred Harmoniums',
    genre: 'Folk',
    venue: crescentArena,
    inDays: 43,
    time: '18:30',
    priceFactor: 0.8,
    poster: {
      pattern: 'moons',
      background: ['#582f0e', '#a44a3f', '#f19c79'],
      ink: '#fff4e0',
    },
  },
];

export const CONCERTS: readonly Concert[] = LISTINGS.map(
  ({ inDays, time, priceFactor, venue, ...listing }) => ({
    ...listing,
    date: dateFromNow(inDays, time),
    venue: { ...venue, prices: scalePrices(venue.prices, priceFactor) },
  }),
);

export function findConcert(id: string): Concert | undefined {
  return CONCERTS.find((concert) => concert.id === id);
}

export function lowestPrice({ venue }: Concert): number {
  return Math.min(...Object.values(venue.prices));
}

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

function dateFromNow(days: number, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hours!, minutes!, 0, 0);
  return date;
}

function scalePrices(prices: VenueConfig['prices'], factor: number): VenueConfig['prices'] {
  // Rounded to whole hundreds, because nobody charges ₹1,837.
  const scale = (price: number) => Math.round((price * factor) / 100) * 100;
  return {
    front: scale(prices.front),
    premium: scale(prices.premium),
    standard: scale(prices.standard),
    value: scale(prices.value),
    budget: scale(prices.budget),
  };
}
