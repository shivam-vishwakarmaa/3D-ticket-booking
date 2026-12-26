import { type Concert, lowestPrice } from './concerts';

export const SORT_ORDERS = { date: 'Soonest first', price: 'Cheapest first', artist: 'A to Z' };
export type SortOrder = keyof typeof SORT_ORDERS;

export interface Filters {
  search: string;
  /** Empty for every genre. */
  genre: string;
  /** Empty for every city. */
  city: string;
  sort: SortOrder;
}

export const NO_FILTERS: Filters = { search: '', genre: '', city: '', sort: 'date' };

const COMPARE: Record<SortOrder, (a: Concert, b: Concert) => number> = {
  date: (a, b) => a.date.getTime() - b.date.getTime(),
  price: (a, b) => lowestPrice(a) - lowestPrice(b),
  // "The Glasshouse Tigers" belongs under G.
  artist: (a, b) => withoutArticle(a.artist).localeCompare(withoutArticle(b.artist)),
};

export function filterConcerts(
  concerts: readonly Concert[],
  { search, genre, city, sort }: Filters,
): Concert[] {
  const words = simplify(search).split(' ').filter(Boolean);

  return concerts
    .filter((concert) => {
      if (genre && concert.genre !== genre) return false;
      if (city && concert.venue.city !== city) return false;
      // Every word must be found somewhere, in any order: "mumbai tigers" works.
      const { artist, venue } = concert;
      const text = simplify(`${artist} ${concert.genre} ${venue.name} ${venue.city}`);
      return words.every((word) => text.includes(word));
    })
    .sort((a, b) => COMPARE[sort](a, b) || COMPARE.date(a, b));
}

/** Ignores capitals, accents and extra spaces. */
function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function withoutArticle(name: string): string {
  return name.replace(/^(the|a|an) /i, '');
}
