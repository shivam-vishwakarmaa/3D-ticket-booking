import { createStore } from '../store';

export const HOLD_MS = 2 * 60 * 1000;
export const MAX_HELD_SEATS = 6;

export interface HoldState {
  /** Seats in the order they were chosen. */
  seats: readonly number[];
  /** When every held seat is released, or null if nothing is held. */
  expiresAt: number | null;
  /** True after seats were lost to the clock, until the next hold. */
  timedOut: boolean;
}

export type HoldStore = ReturnType<typeof createHoldStore>;

/**
 * The rules for one person's held seats. The seat server keeps one of these for
 * each person.
 *
 * All seats share one deadline, set by the first seat. Otherwise, adding seats
 * one at a time would let someone keep a whole row forever.
 */
export function createHoldStore(
  saved: Pick<HoldState, 'seats' | 'expiresAt'> = { seats: [], expiresAt: null },
) {
  const { getSnapshot, subscribe, set } = createStore<HoldState>({ ...saved, timedOut: false });
  let timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Compares against the clock instead of trusting the timer, because browsers
   * delay timers in background tabs and while a laptop sleeps.
   */
  const releaseIfExpired = () => {
    const { expiresAt } = getSnapshot();
    if (expiresAt === null || Date.now() < expiresAt) return;
    clearTimeout(timer);
    set({ seats: [], expiresAt: null, timedOut: true });
  };

  const waitForExpiry = () => {
    const { expiresAt } = getSnapshot();
    if (expiresAt === null) return;
    timer = setTimeout(() => {
      releaseIfExpired();
      // Timers can also fire slightly early, so wait again if needed.
      waitForExpiry();
    }, expiresAt - Date.now());
  };
  waitForExpiry();

  return {
    getSnapshot,
    subscribe,
    releaseIfExpired,

    /** Holds all of these seats, or none if that would be too many. */
    hold(wanted: readonly number[]): boolean {
      releaseIfExpired();
      const { seats, expiresAt } = getSnapshot();
      const added = wanted.filter((seat) => !seats.includes(seat));
      if (added.length === 0) return true;
      if (seats.length + added.length > MAX_HELD_SEATS) return false;

      set({
        seats: [...seats, ...added],
        expiresAt: expiresAt ?? Date.now() + HOLD_MS,
        timedOut: false,
      });
      if (expiresAt === null) waitForExpiry();
      return true;
    },

    /** Lets go of everything at once, because the seats have been booked. */
    clear() {
      clearTimeout(timer);
      set({ seats: [], expiresAt: null, timedOut: false });
    },

    release(seat: number) {
      releaseIfExpired();
      const state = getSnapshot();
      if (!state.seats.includes(seat)) return;

      const seats = state.seats.filter((held) => held !== seat);
      if (seats.length === 0) clearTimeout(timer);
      set({ ...state, seats, expiresAt: seats.length === 0 ? null : state.expiresAt });
    },
  };
}
