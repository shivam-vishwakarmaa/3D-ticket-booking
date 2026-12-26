import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServerMessage } from '../server/protocol';
import { createSeatServer, type SavedServer } from '../server/seatServer';
import { seededRandom } from '../testing/seededRandom';
import type { SeatRow } from '../venue/types';
import { createBookingStore } from './bookingStore';
import { CALM, type ChaosSettings, disturb } from './chaos';
import type { Connection } from './connection';

const SEATS = 60;
const prices = { front: 12_000, premium: 8_000, standard: 5_000, value: 3_000, budget: 1_500 };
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
 * The real app talks to the real server through a terrible network, presses
 * buttons at random and refreshes the page now and then. It gets no help to
 * recover: once the network is calm, both must come to agree by themselves.
 */
describe('a storm', () => {
  it.each(Array.from({ length: 50 }, (_, i) => i + 1))('ends in agreement (seed %i)', (seed) => {
    const random = seededRandom(seed);
    let server = createSeatServer({ rows, prices, random });
    server.openDoors();
    let settings = STORM;

    // Every ticket the server hands out, including replies that get lost later.
    const sold = new Map<string, readonly number[]>();
    // A seat the person let go of must never come back, not even for a moment.
    const letGo = new Set<number>();
    const cameBack = new Set<number>();
    const askedToCancel = new Set<string>();
    const askedOnThisPage = new Set<string>();

    const openPage = () => {
      let deliver: (message: ServerMessage) => void = () => {};
      const send = server.connect((message) => {
        if (message.type === 'reply' && message.ticket) {
          sold.set(message.ticket.id, message.ticket.seats);
        }
        deliver(message);
      });
      const direct: Connection = {
        send,
        onMessage: (listener) => {
          deliver = listener;
        },
      };
      const store = createBookingStore(disturb(direct, () => settings, random), 'me');
      // A release that was not sent before a refresh is forgotten, like any
      // other change on a page that was not saved yet.
      letGo.clear();
      askedOnThisPage.clear();
      store.subscribe(() => {
        if (page.store !== store) return;
        for (const seat of store.getSnapshot().seats) if (letGo.has(seat)) cameBack.add(seat);
      });
      return { store, close: () => send({ type: 'goodbye' }) };
    };
    let page = openPage();

    for (let press = 0; press < 40; press++) {
      const { store } = page;
      const { seats, isBooking, tickets } = store.getSnapshot();
      const held = seats[Math.floor(random() * seats.length)];
      if (random() < 0.08) {
        page.close();
        // With only one tab open, the server closes with it and starts again.
        if (random() < 0.5) {
          const saved: SavedServer = JSON.parse(JSON.stringify(server.save()));
          server = createSeatServer({ rows, prices, random, saved });
          server.openDoors();
        }
        page = openPage();
      } else if (random() < 0.05 && tickets.length > 0) {
        const { id } = tickets[Math.floor(random() * tickets.length)]!;
        askedToCancel.add(id);
        askedOnThisPage.add(id);
        store.cancel(id);
      } else if (isBooking) {
        // Impatient people press the button again.
        store.book('Asha');
      } else if (random() < 0.15 && seats.length > 0) {
        store.book('Asha');
      } else if (random() < 0.4 && held !== undefined) {
        letGo.add(held);
        store.release(held);
      } else {
        // Choosing from few seats makes people return to one they let go of.
        const first = Math.floor(random() * (SEATS - 2));
        const group = [first, first + 1, first + 2].slice(0, 1 + Math.floor(random() * 3));
        for (const seat of group) letGo.delete(seat);
        store.hold(group);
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
    })({ type: 'sync', session: 'somebody else' });
    if (truth?.type !== 'snapshot') throw new Error('Expected a snapshot');

    const { seats, taken, requests, tickets } = page.store.getSnapshot();
    const ids = tickets.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    // The person has every ticket they were sold and did not cancel, and no
    // imaginary ones. A cancellation can get lost, but only in a refresh.
    for (const { id, seats } of tickets) expect(sold.get(id)).toEqual(seats);
    for (const id of sold.keys()) if (!askedToCancel.has(id)) expect(ids).toContain(id);
    for (const id of askedOnThisPage) expect(ids).not.toContain(id);
    const mine = server.save().sessions.find(({ id }) => id === 'me');
    expect(sorted(tickets.flatMap(({ seats }) => seats))).toEqual(
      sorted((mine?.tickets ?? []).flatMap(({ seats }) => seats)),
    );
    const booked = tickets.flatMap((ticket) => ticket.seats);
    expect(new Set(booked).size).toBe(booked.length);
    expect([...cameBack]).toEqual([]);
    expect(requests.filter(({ status }) => status === 'waiting')).toEqual([]);
    expect(seats.filter((seat) => taken.has(seat))).toEqual([]);
    expect(sorted([...seats, ...taken])).toEqual(sorted(truth.taken));
  });
});
