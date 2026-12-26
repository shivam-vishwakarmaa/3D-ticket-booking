import { createStore } from '../store';
import type { Connection } from './connection';

export interface ChaosSettings {
  delayMs: number;
  /** How many messages out of 100 never arrive. */
  lossPercent: number;
  /** Gives every message a different delay, so they overtake each other. */
  isShuffled: boolean;
  isOffline: boolean;
}

export const CALM: ChaosSettings = {
  delayMs: 0,
  lossPercent: 0,
  isShuffled: false,
  isOffline: false,
};

const LONGEST_SHUFFLE_MS = 1_500;

export function createChaosStore() {
  const { getSnapshot, subscribe, set } = createStore(CALM);
  return {
    getSnapshot,
    subscribe,
    change: (changes: Partial<ChaosSettings>) => set({ ...getSnapshot(), ...changes }),
  };
}

/** Wraps a connection so that messages go wrong in both directions. */
export function disturb(
  connection: Connection,
  getSettings: () => ChaosSettings,
  random: () => number = Math.random,
): Connection {
  const pass = (deliver: () => void) => {
    const { delayMs, lossPercent, isShuffled, isOffline } = getSettings();
    if (isOffline || random() * 100 < lossPercent) return;

    const wait = delayMs + (isShuffled ? random() * LONGEST_SHUFFLE_MS : 0);
    if (wait === 0) {
      deliver();
      return;
    }
    setTimeout(() => {
      // Messages still on their way are lost when the connection drops.
      if (!getSettings().isOffline) deliver();
    }, wait);
  };

  return {
    send: (message) => pass(() => connection.send(message)),
    onMessage: (listener) => {
      connection.onMessage((message) => pass(() => listener(message)));
    },
  };
}
