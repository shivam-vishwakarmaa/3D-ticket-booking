export interface Store<State> {
  getSnapshot: () => State;
  subscribe: (listener: () => void) => () => void;
  /** Always pass a new object, because React compares snapshots by reference. */
  set: (next: State) => void;
}

/** A value that can be watched. It has the shape useSyncExternalStore needs. */
export function createStore<State>(initial: State): Store<State> {
  let state = initial;
  const listeners = new Set<() => void>();

  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(next) {
      state = next;
      for (const listener of listeners) listener();
    },
  };
}
