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
 * Keeps track of the seats this person is holding. It lives outside React, and
 * components read it with useSyncExternalStore.
 *
 * All seats share one deadline, set by the first seat. Otherwise, adding seats
 * one at a time would let someone keep a whole row forever.
 */
export function createHoldStore() {
  let state: HoldState = { seats: [], expiresAt: null, timedOut: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const update = (next: HoldState) => {
    // Always a new object, because React compares snapshots by reference.
    state = next;
    for (const listener of listeners) listener();
  };

  /**
   * Compares against the clock instead of trusting the timer, because browsers
   * delay timers in background tabs and while a laptop sleeps.
   */
  const releaseIfExpired = () => {
    if (state.expiresAt === null || Date.now() < state.expiresAt) return;
    clearTimeout(timer);
    update({ seats: [], expiresAt: null, timedOut: true });
  };

  const waitForExpiry = () => {
    if (state.expiresAt === null) return;
    timer = setTimeout(() => {
      releaseIfExpired();
      // Timers can also fire slightly early, so wait again if needed.
      waitForExpiry();
    }, state.expiresAt - Date.now());
  };

  return {
    getSnapshot: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    releaseIfExpired,

    /** Returns false if the person already holds as many seats as allowed. */
    hold(seat: number): boolean {
      releaseIfExpired();
      if (state.seats.includes(seat)) return true;
      if (state.seats.length >= MAX_HELD_SEATS) return false;

      const isFirst = state.expiresAt === null;
      update({
        seats: [...state.seats, seat],
        expiresAt: state.expiresAt ?? Date.now() + HOLD_MS,
        timedOut: false,
      });
      if (isFirst) waitForExpiry();
      return true;
    },

    release(seat: number) {
      releaseIfExpired();
      if (!state.seats.includes(seat)) return;

      const seats = state.seats.filter((held) => held !== seat);
      if (seats.length === 0) clearTimeout(timer);
      update({ ...state, seats, expiresAt: seats.length === 0 ? null : state.expiresAt });
    },

    dismissTimedOut() {
      if (state.timedOut) update({ ...state, timedOut: false });
    },
  };
}
