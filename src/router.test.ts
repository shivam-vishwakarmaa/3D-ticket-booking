import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from './concerts/filterConcerts';
import { concertLink, concertsLink, parseRoute } from './router';

describe('parseRoute', () => {
  it('starts at the list of concerts', () => {
    const start = { page: 'concerts', filters: NO_FILTERS };
    expect(parseRoute('')).toEqual(start);
    expect(parseRoute('#')).toEqual(start);
    expect(parseRoute('#/')).toEqual(start);
  });

  it('understands the links it makes', () => {
    const filters = { search: 'blue & loud?', genre: 'Jazz', city: 'Pune', sort: 'price' } as const;
    expect(parseRoute(concertsLink(filters))).toEqual({ page: 'concerts', filters });
    expect(parseRoute(concertLink('paper-monsoon'))).toEqual({
      page: 'concert',
      id: 'paper-monsoon',
    });
  });

  it('ignores filters that make no sense', () => {
    const { page, ...rest } = parseRoute('#/?genre=Shouting&sort=constructor&colour=red');
    expect(page).toBe('concerts');
    expect(rest).toEqual({ filters: NO_FILTERS });
  });

  it('knows when a page does not exist', () => {
    expect(parseRoute('#/concerts')).toEqual({ page: 'not-found' });
    expect(parseRoute('#/a/b/c')).toEqual({ page: 'not-found' });
  });
});

describe('concertsLink', () => {
  it('only mentions the filters in use', () => {
    expect(concertsLink()).toBe('#/');
    expect(concertsLink({ ...NO_FILTERS, genre: 'Rock' })).toBe('#/?genre=Rock');
  });
});
