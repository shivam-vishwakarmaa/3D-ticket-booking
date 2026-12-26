import { useSyncExternalStore } from 'react';
import { createHoldStore, type HoldState } from './holdStore';

export const holds = createHoldStore();

export function useHolds(): HoldState {
  return useSyncExternalStore(holds.subscribe, holds.getSnapshot);
}
