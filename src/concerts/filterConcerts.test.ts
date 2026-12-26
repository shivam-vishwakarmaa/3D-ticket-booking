import { describe, expect, it } from 'vitest';
import { CONCERTS, findConcert, lowestPrice } from './concerts';
import { type Filters, filterConcerts, NO_FILTERS } from './filterConcerts';

const find = (filters: Partial<Filters>) =>
  filterConcerts(CONCERTS, { ...NO_FILTERS, ...filters }).map(({ artist }) => artist);

describe('the concerts', () => {
  it('each have their own id', () => {
    expect(new Set(CONCERTS.map(({ id }) => id)).size).toBe(CONCERTS.length);
    expect(findConcert('paper-monsoon')?.artist).toBe('Paper Monsoon');
    expect(findConcert('cancelled')).toBeUndefined();
  });

  it('are all in the future', () => {
    for (const { date } of CONCERTS) expect(date.getTime()).toBeGreaterThan(Date.now());
  });

  it('cost whole hundreds, and less from the front to the back', () => {
    for (const { venue } of CONCERTS) {
      const { front, premium, standard, value, budget } = venue.prices;
      const prices = [front, premium, standard, value, budget];
      expect(prices.every((price) => price > 0 && price % 100 === 0)).toBe(true);
      expect(prices).toEqual([...prices].sort((a, b) => b - a));
    }
  });
});

describe('searching', () => {
  it('finds words in any order, across the artist, venue and city', () => {
    expect(find({ search: 'mumbai tigers' })).toEqual(['The Glasshouse Tigers']);
    expect(find({ search: '  LANTERN   jazz ' })).toEqual([
      'Midnight Tiffin Club',
      'Blue Auto Quartet',
    ]);
  });

  it('ignores accents', () => {
    expect(find({ search: 'cópper' })).toEqual(['Copper Lotus']);
  });

  it('finds nothing when one of the words is missing', () => {
    expect(find({ search: 'pune tigers' })).toEqual([]);
  });

  it('shows everything for an empty search', () => {
    expect(find({ search: '   ' })).toHaveLength(CONCERTS.length);
  });
});

describe('filtering', () => {
  it('combines the genre and the city', () => {
    expect(find({ genre: 'Rock' })).toHaveLength(3);
    expect(find({ genre: 'Rock', city: 'Bengaluru' })).toEqual(['The Loud Librarians']);
  });
});

describe('sorting', () => {
  it('puts the soonest first by default', () => {
    expect(find({})[0]).toBe('Slow Local Trains');
  });

  it('sorts by the lowest price', () => {
    const prices = filterConcerts(CONCERTS, { ...NO_FILTERS, sort: 'price' }).map(lowestPrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('ignores "The" and "A" when sorting by name', () => {
    expect(find({ sort: 'artist', genre: 'Rock' })).toEqual([
      'The Glasshouse Tigers',
      'The Loud Librarians',
      'Slow Local Trains',
    ]);
  });

  it('leaves the original list alone', () => {
    const before = [...CONCERTS];
    find({ sort: 'price' });
    expect(CONCERTS).toEqual(before);
  });
});
