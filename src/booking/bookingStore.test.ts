import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientMessage, ConfirmedHolds, ServerMessage, Ticket } from '../server/protocol';
import { createBookingStore } from './bookingStore';
import type { Connection } from './connection';
import { HOLD_MS, MAX_HELD_SEATS } from './holdStore';

/** A server that only answers when the test tells it to. */
function setUp() {
  const sent: ClientMessage[] = [];
  let deliver: (message: ServerMessage) => void = () => {};
  const connection: Connection = {
    send: (message) => sent.push(message),
    onMessage: (listener) => {
      deliver = listener;
    },
  };
  const store = createBookingStore(connection, 'me');
  return { sent, store, deliver: (message: ServerMessage) => deliver(message) };
}

const NOTHING: ConfirmedHolds = { seats: [], expiresAt: null, revision: 0 };
const holding = (seats: number[], revision: number): ConfirmedHolds => ({
  seats,
  revision,
  expiresAt: Date.now() + HOLD_MS,
});

let app: ReturnType<typeof setUp>;
const state = () => app.store.getSnapshot();
const requestsSent = () => app.sent.filter(({ type }) => type === 'hold' || type === 'release');

function snapshot(version: number, taken: number[], tickets: Ticket[] = []): ServerMessage {
  return { type: 'snapshot', version, taken, yours: NOTHING, tickets };
}

function changes(version: number, taken: number[], freed: number[] = []): ServerMessage {
  return { type: 'changes', version, taken, freed, yours: NOTHING };
}

beforeEach(() => {
  vi.useFakeTimers();
  app = setUp();
  app.deliver(snapshot(0, [1, 2]));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('holding a seat', () => {
  it('shows the seat as held before the server replies', () => {
    app.store.hold([7]);
    expect(state().seats).toEqual([7]);
    expect(state().expiresAt).not.toBeNull();
    expect(app.sent.at(-1)).toEqual({ type: 'hold', seats: [7], requestId: 1 });
  });

  it("switches to the server's deadline when it replies", () => {
    app.store.hold([7]);
    const yours = { seats: [7], expiresAt: 1_000_000, revision: 1 };
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours });
    expect(state()).toMatchObject({ seats: [7], expiresAt: 1_000_000 });
  });

  it('puts the seat back and explains why when someone else was first', () => {
    app.store.hold([7]);
    app.deliver(changes(1, [7]));
    app.deliver({ type: 'reply', requestId: 1, ok: false, yours: NOTHING });

    expect(state()).toMatchObject({ seats: [], expiresAt: null });
    expect(state().notice).toEqual({ type: 'lost', seats: [7] });
    expect(state().taken.has(7)).toBe(true);
  });

  it('only undoes the refused seat when several are waiting', () => {
    app.store.hold([7]);
    app.store.hold([8]);
    app.deliver({ type: 'reply', requestId: 1, ok: false, yours: NOTHING });
    expect(state().seats).toEqual([8]);
  });

  it('holds a group in one request, and undoes all of it if refused', () => {
    app.store.hold([7, 8, 9]);
    expect(state().seats).toEqual([7, 8, 9]);
    expect(requestsSent()).toEqual([{ type: 'hold', seats: [7, 8, 9], requestId: 1 }]);

    app.deliver({ type: 'reply', requestId: 1, ok: false, yours: NOTHING });
    expect(state()).toMatchObject({ seats: [], notice: { type: 'lost', seats: [7, 8, 9] } });
  });

  it('does not ask for a group when one of its seats is taken', () => {
    app.store.hold([2, 3]);
    expect(requestsSent()).toEqual([]);
  });

  it('does not ask for a seat that is taken, or for too many', () => {
    app.store.hold([1]);
    for (let seat = 10; seat < 10 + MAX_HELD_SEATS + 1; seat++) app.store.hold([seat]);
    expect(state().seats).toHaveLength(MAX_HELD_SEATS);
  });
});

describe('lost messages', () => {
  it('repeats a request, with the same id, until the reply comes', () => {
    app.store.hold([7]);
    vi.advanceTimersByTime(1_000 + 2_000 + 2_000);
    expect(requestsSent()).toEqual(Array(4).fill({ type: 'hold', seats: [7], requestId: 1 }));

    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([7], 1) });
    vi.advanceTimersByTime(20_000);
    expect(requestsSent()).toHaveLength(4);
    expect(state().requests).toMatchObject([{ status: 'confirmed', attempts: 4 }]);
  });

  it('sends a release only after its hold has been answered', () => {
    app.store.hold([7]);
    app.store.release(7);
    expect(state().seats).toEqual([]);
    expect(requestsSent()).toHaveLength(1);

    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([7], 1) });
    expect(state().seats).toEqual([]);
    expect(app.sent.at(-1)).toEqual({ type: 'release', seat: 7, requestId: 2 });
  });

  it('asks for a snapshot when a change never arrives', () => {
    app.deliver(changes(2, [4]));
    expect(state().taken.has(4)).toBe(false);

    app.sent.length = 0;
    vi.advanceTimersByTime(600);
    expect(app.sent).toEqual([{ type: 'sync', session: 'me' }]);

    app.deliver(snapshot(2, [1, 2, 3, 4]));
    expect([...state().taken]).toEqual([1, 2, 3, 4]);
  });
});

describe('silence', () => {
  it('checks in when it has heard nothing, in case the last change was lost', () => {
    app.sent.length = 0;
    vi.advanceTimersByTime(9_000);
    app.deliver(changes(1, [3]));
    vi.advanceTimersByTime(9_000);
    expect(app.sent).toEqual([]);

    vi.advanceTimersByTime(1_000);
    expect(app.sent).toEqual([{ type: 'sync', session: 'me' }]);
  });
});

describe('messages in the wrong order', () => {
  it('applies changes in the order they were sent', () => {
    // Seat 3 was taken and then freed, but the news arrives backwards.
    app.deliver(changes(2, [], [3]));
    app.deliver(changes(1, [3]));
    expect([...state().taken]).toEqual([1, 2]);
  });

  it('ignores a change it has already applied', () => {
    app.deliver(changes(1, [3]));
    app.deliver(changes(2, [], [3]));
    app.deliver(changes(1, [3]));
    expect(state().taken.has(3)).toBe(false);
  });

  it('ignores a snapshot that is older than what it knows', () => {
    app.deliver(changes(1, [3]));
    app.deliver(snapshot(0, [1, 2]));
    expect(state().taken.has(3)).toBe(true);
  });

  it('does not bring seats back when an old reply arrives late', () => {
    app.store.hold([7]);
    const newer = { ...NOTHING, revision: 2 };
    app.deliver({ type: 'changes', version: 1, taken: [], freed: [], yours: newer });
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([7], 1) });
    expect(state().seats).toEqual([]);
  });
});

describe('booking', () => {
  const ticket = { id: 'ABC', name: 'Asha', seats: [7], total: 8_000 };

  beforeEach(() => {
    app.store.hold([7]);
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([7], 1) });
  });

  it('does not claim success before the server confirms it', () => {
    app.store.book('Asha');
    expect(state()).toMatchObject({ isBooking: true, seats: [7], tickets: [] });

    const yours = { ...NOTHING, revision: 2 };
    app.deliver({ type: 'reply', requestId: 2, ok: true, ticket, yours });
    expect(state()).toMatchObject({ isBooking: false, seats: [], tickets: [ticket] });
  });

  it('sends one booking for a double click', () => {
    expect(app.store.book('Asha')).toBe(2);
    expect(app.store.book('Asha')).toBeNull();
    expect(app.sent.filter(({ type }) => type === 'book')).toHaveLength(1);
  });

  it('keeps asking after the deadline, because the reply may have been lost', () => {
    app.store.book('Asha');
    vi.advanceTimersByTime(HOLD_MS);
    app.store.checkExpiry();
    expect(state()).toMatchObject({ isBooking: true, notice: null });

    // The seats left our holds because they were bought, not because we were late.
    const yours = { ...NOTHING, revision: 2 };
    app.deliver({ type: 'changes', version: 1, taken: [7], freed: [], yours });
    expect(state().notice).toBeNull();
    app.deliver({ type: 'reply', requestId: 2, ok: true, ticket, yours });
    expect(state()).toMatchObject({ notice: null, tickets: [ticket] });
  });

  it('shows a ticket once, whether the snapshot or the reply comes first', () => {
    app.store.book('Asha');
    app.deliver(snapshot(0, [1, 2, 7], [ticket]));
    expect(state().tickets).toEqual([{ ...ticket, requestId: null }]);

    const yours = { ...NOTHING, revision: 2 };
    app.deliver({ type: 'reply', requestId: 2, ok: true, ticket, yours });
    expect(state().tickets).toEqual([{ ...ticket, requestId: 2 }]);
    app.deliver(snapshot(0, [1, 2, 7], [ticket]));
    expect(state().tickets).toHaveLength(1);
  });

  it('explains a refusal', () => {
    app.store.book('Asha');
    app.deliver({ type: 'reply', requestId: 2, ok: false, yours: holding([7], 1) });
    expect(state()).toMatchObject({ seats: [7], notice: { type: 'not-booked' }, tickets: [] });
  });

  it('says that time ran out when that is why it was refused', () => {
    app.store.book('Asha');
    vi.advanceTimersByTime(HOLD_MS);
    app.deliver({ type: 'reply', requestId: 2, ok: false, yours: { ...NOTHING, revision: 2 } });
    expect(state().notice).toEqual({ type: 'expired' });
  });

  it('leaves the seats alone while a booking is being confirmed', () => {
    app.store.book('Asha');
    app.store.release(7);
    app.store.hold([8]);
    expect(state().seats).toEqual([7]);
  });
});

describe('cancelling a ticket', () => {
  const ticket = { id: 'ABC', name: 'Asha', seats: [7], total: 8_000 };
  beforeEach(() => app.deliver(snapshot(0, [1, 2, 7], [ticket])));

  it('keeps the ticket until the server confirms, and asks only once', () => {
    app.store.cancel('ABC');
    app.store.cancel('ABC');
    expect(state().tickets).toHaveLength(1);
    expect(state().cancelling).toEqual(new Set(['ABC']));
    expect(app.sent.filter(({ type }) => type === 'cancel')).toHaveLength(1);

    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: NOTHING });
    expect(state().tickets).toEqual([]);
    expect(state().cancelling.size).toBe(0);
  });

  it('does not bring it back when an old snapshot arrives late', () => {
    app.store.cancel('ABC');
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: NOTHING });
    app.deliver(snapshot(0, [1, 2, 7], [ticket]));
    expect(state().tickets).toEqual([]);
  });

  it('stays cancelled when both answers come at once', () => {
    app.store.hold([8]);
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([8], 1) });
    app.store.book('Asha');
    // A snapshot brings the ticket before the reply does, and it is cancelled.
    const bought = { ...ticket, id: 'NEW', seats: [8] };
    app.deliver(snapshot(0, [1, 2, 7, 8], [ticket, bought]));
    app.store.cancel('NEW');
    // This server answers the cancellation in the same instant that it is sent.
    const yours = { ...NOTHING, revision: 2 };
    app.sent.push = (message) => {
      if (message.type === 'cancel') app.deliver({ type: 'reply', requestId: 3, ok: true, yours });
      return 0;
    };
    app.deliver({ type: 'reply', requestId: 2, ok: true, ticket: bought, yours });
    expect(state().tickets.map(({ id }) => id)).toEqual(['ABC']);
  });

  it('carries on when the countdown of other seats ends', () => {
    app.store.hold([8]);
    app.store.cancel('ABC');
    vi.advanceTimersByTime(HOLD_MS);
    app.sent.length = 0;
    app.store.checkExpiry();
    expect(app.sent).toContainEqual({ type: 'cancel', requestId: 2, ticketId: 'ABC' });
  });
});

describe('running out of time', () => {
  it('releases the seats at the deadline, even with no connection', () => {
    app.store.hold([7]);
    vi.advanceTimersByTime(HOLD_MS);
    app.store.checkExpiry();
    expect(state()).toMatchObject({ seats: [], expiresAt: null, notice: { type: 'expired' } });

    // It must also stop asking for the seat.
    app.sent.length = 0;
    vi.advanceTimersByTime(10_000);
    expect(requestsSent()).toEqual([]);
  });

  it('explains it when the news comes from the server first', () => {
    app.store.hold([7]);
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: holding([7], 1) });
    vi.advanceTimersByTime(HOLD_MS);
    const yours = { ...NOTHING, revision: 2 };
    app.deliver({ type: 'changes', version: 1, taken: [], freed: [], yours });
    expect(state()).toMatchObject({ seats: [], notice: { type: 'expired' } });
  });
});
