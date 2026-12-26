import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoldStore, HOLD_MS, type HoldStore, MAX_HELD_SEATS } from './holdStore';

let store: HoldStore;

beforeEach(() => {
  vi.useFakeTimers();
  store = createHoldStore();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('holding seats', () => {
  it('holds a seat for two minutes', () => {
    store.hold([7]);
    expect(store.getSnapshot()).toMatchObject({ seats: [7], expiresAt: Date.now() + HOLD_MS });

    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(store.getSnapshot().seats).toEqual([7]);

    vi.advanceTimersByTime(1);
    expect(store.getSnapshot()).toEqual({ seats: [], expiresAt: null, timedOut: true });
  });

  it('does not give extra time for adding another seat', () => {
    store.hold([7]);
    const deadline = store.getSnapshot().expiresAt;
    vi.advanceTimersByTime(60_000);
    store.hold([8]);
    expect(store.getSnapshot()).toMatchObject({ seats: [7, 8], expiresAt: deadline });
  });

  it('ignores a seat that is already held', () => {
    store.hold([7]);
    const before = store.getSnapshot();
    expect(store.hold([7])).toBe(true);
    expect(store.getSnapshot()).toBe(before);
  });

  it('refuses more seats than the limit', () => {
    for (let seat = 0; seat < MAX_HELD_SEATS; seat++) expect(store.hold([seat])).toBe(true);
    expect(store.hold([99])).toBe(false);
    expect(store.getSnapshot().seats).toHaveLength(MAX_HELD_SEATS);
  });

  it('holds a group together, or not at all', () => {
    expect(store.hold([1, 2, 3, 4])).toBe(true);
    expect(store.hold([5, 6, 7])).toBe(false);
    expect(store.getSnapshot().seats).toEqual([1, 2, 3, 4]);
    // Seats already held do not count twice.
    expect(store.hold([4, 5, 6])).toBe(true);
    expect(store.getSnapshot().seats).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('starts a fresh two minutes after everything is released', () => {
    store.hold([7]);
    vi.advanceTimersByTime(90_000);
    store.release(7);
    expect(store.getSnapshot()).toEqual({ seats: [], expiresAt: null, timedOut: false });

    store.hold([8]);
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(store.getSnapshot().seats).toEqual([8]);
  });

  it('keeps the other seats when one is released', () => {
    store.hold([7]);
    store.hold([8]);
    const deadline = store.getSnapshot().expiresAt;
    store.release(7);
    expect(store.getSnapshot()).toMatchObject({ seats: [8], expiresAt: deadline });
  });
});

describe('a clock that jumps ahead', () => {
  it('drops expired seats before adding a new one, even if the timer is late', () => {
    store.hold([7]);
    // The time moves on but no timer fires, as when a laptop wakes from sleep.
    vi.setSystemTime(Date.now() + HOLD_MS + 5_000);
    store.hold([8]);
    expect(store.getSnapshot()).toMatchObject({ seats: [8], expiresAt: Date.now() + HOLD_MS });
  });
});

describe('restoring saved seats', () => {
  it('keeps the original deadline', () => {
    const restored = createHoldStore({ seats: [7], expiresAt: Date.now() + 5_000 });
    vi.advanceTimersByTime(4_999);
    expect(restored.getSnapshot().seats).toEqual([7]);
    vi.advanceTimersByTime(1);
    expect(restored.getSnapshot()).toMatchObject({ seats: [], timedOut: true });
  });
});

describe('subscribe', () => {
  it('tells listeners about changes until they unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.hold([7]);
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.release(7);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
