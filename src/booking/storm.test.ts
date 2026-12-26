import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerMessage } from '../server/protocol';
import { createSeatServer } from '../server/seatServer';
import { seededRandom } from '../testing/seededRandom';
import type { SeatRow } from '../venue/types';
import { createBookingStore } from './bookingStore';
import { CALM, type ChaosSettings, disturb } from './chaos';
import type { Connection } from './connection';

const SEATS = 60;
const rows: SeatRow[] = [
  { section: 'F1', row: 'A', category: 'premium', firstSeat: 0, seatCount: SEATS },
];
const STORM: ChaosSettings = {
  delayMs: 300,
  lossPercent: 50,
  isShuffled: true,
  isOffline: false,
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const sorted = (seats: Iterable<number>) => [...seats].sort((a, b) => a - b);

/**
 * The real app talks to the real server through a terrible network, and presses
 * buttons at random. It gets no help to recover: once the network is calm, both
 * must come to agree by themselves.
 */
describe('a storm', () => {
  it.each(Array.from({ length: 50 }, (_, i) => i + 1))('ends in agreement (seed %i)', (seed) => {
    const random = seededRandom(seed);
    const server = createSeatServer({ rows, random });

    let settings = STORM;
    let deliver: (message: ServerMessage) => void = () => {};
    const receive = server.connect((message) => deliver(message));
    const direct: Connection = {
      send: receive,
      onMessage: (listener) => {
        deliver = listener;
      },
    };
    const store = createBookingStore(disturb(direct, () => settings, random));
    server.openDoors();

    // A seat the person let go of must never come back, not even for a moment.
    const letGo = new Set<number>();
    const cameBack = new Set<number>();
    store.subscribe(() => {
      for (const seat of store.getSnapshot().seats) if (letGo.has(seat)) cameBack.add(seat);
    });

    for (let press = 0; press < 40; press++) {
      const { seats } = store.getSnapshot();
      const held = seats[Math.floor(random() * seats.length)];
      if (random() < 0.4 && held !== undefined) {
        letGo.add(held);
        store.release(held);
      } else {
        // Choosing from few seats makes people return to one they let go of.
        const seat = Math.floor(random() * SEATS);
        letGo.delete(seat);
        store.hold(seat);
      }

      settings = { ...STORM, isOffline: random() < 0.1 };
      vi.advanceTimersByTime(random() * 2_000);
    }

    settings = CALM;
    vi.advanceTimersByTime(20_000);

    // Someone new asks the server for the truth.
    let truth: ServerMessage | undefined;
    server.connect((message) => {
      truth ??= message;
    })({ type: 'sync' });
    if (truth?.type !== 'snapshot') throw new Error('Expected a snapshot');

    const { seats, taken, requests } = store.getSnapshot();
    expect([...cameBack]).toEqual([]);
    expect(requests.filter(({ status }) => status === 'waiting')).toEqual([]);
    expect(seats.filter((seat) => taken.has(seat))).toEqual([]);
    expect(sorted([...seats, ...taken])).toEqual(sorted(truth.taken));
  });
});
