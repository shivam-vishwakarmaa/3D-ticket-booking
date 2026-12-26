import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../booking/holdStore';
import { seededRandom } from '../testing/seededRandom';
import type { SeatRow } from '../venue/types';
import type { ClientMessage, ServerMessage } from './protocol';
import { AWAY_MS, createSeatServer, type SavedServer } from './seatServer';

const prices = { front: 12_000, premium: 8_000, standard: 5_000, value: 3_000, budget: 1_500 };

const rows: SeatRow[] = [
  { section: 'F1', row: 'A', category: 'front', firstSeat: 0, seatCount: 100 },
  { section: '201', row: 'A', category: 'budget', firstSeat: 100, seatCount: 100 },
];

let people = 0;
function join(server: ReturnType<typeof createSeatServer>, session = `person-${++people}`) {
  const received: ServerMessage[] = [];
  const send = server.connect((message) => received.push(message));
  let requestId = 0;
  send({ type: 'sync', session });
  return {
    session,
    received,
    send: (message: ClientMessage) => send(message),
    hold: (...seats: number[]) => send({ type: 'hold', seats, requestId: ++requestId }),
    release: (seat: number) => send({ type: 'release', seat, requestId: ++requestId }),
    last: () => received.at(-1),
  };
}

let server: ReturnType<typeof createSeatServer>;
let first: ReturnType<typeof join>;
let second: ReturnType<typeof join>;

beforeEach(() => {
  vi.useFakeTimers();
  server = createSeatServer({ rows, prices, random: seededRandom(1) });
  first = join(server);
  second = join(server);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('two people and one seat', () => {
  it('gives the seat to whoever asks first', () => {
    first.hold(5);
    expect(first.last()).toMatchObject({ type: 'reply', ok: true, yours: { seats: [5] } });
    expect(second.last()).toMatchObject({ type: 'changes', taken: [5], freed: [] });

    second.hold(5);
    expect(second.last()).toMatchObject({ type: 'reply', ok: false, yours: { seats: [] } });
  });

  it('gives a group all of its seats or none', () => {
    first.hold(5);
    second.hold(4, 5, 6);
    expect(second.last()).toMatchObject({ ok: false, yours: { seats: [] } });
    // The others in the group are still free for someone else.
    first.hold(4, 6);
    expect(first.last()).toMatchObject({ ok: true, yours: { seats: [5, 4, 6] } });
  });

  it('lets the second person have it after it is released', () => {
    first.hold(5);
    first.release(5);
    expect(second.last()).toMatchObject({ type: 'changes', taken: [], freed: [5] });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it('frees the seat when time runs out, and tells both people', () => {
    first.hold(5);
    vi.advanceTimersByTime(HOLD_MS);
    expect(first.last()).toMatchObject({ type: 'changes', yours: { seats: [] } });
    expect(second.last()).toMatchObject({ type: 'changes', freed: [5] });
  });

  it('frees an expired seat on request, even if the timer is late', () => {
    first.hold(5);
    vi.setSystemTime(Date.now() + HOLD_MS + 1);
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true, yours: { seats: [5] } });
  });

  it('frees the seats of someone who leaves and stays away', () => {
    first.hold(5);
    first.send({ type: 'goodbye' });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: false });

    vi.advanceTimersByTime(AWAY_MS);
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it("leaves a person's own seats out of their list of taken seats", () => {
    first.hold(5);
    first.send({ type: 'sync', session: first.session });
    expect(first.last()).toMatchObject({ type: 'snapshot', taken: [], yours: { seats: [5] } });
    second.send({ type: 'sync', session: second.session });
    expect(second.last()).toMatchObject({ type: 'snapshot', taken: [5] });
  });
});

describe('coming back after a refresh', () => {
  it('gives back the seats, with the same deadline, and the tickets', () => {
    first.hold(5);
    first.send({ type: 'book', requestId: 2, seats: [5], name: 'Asha' });
    first.send({ type: 'hold', requestId: 3, seats: [6] });
    const expiresAt = Date.now() + HOLD_MS;
    first.send({ type: 'goodbye' });
    vi.advanceTimersByTime(AWAY_MS - 1);

    const again = join(server, first.session);
    expect(again.last()).toMatchObject({
      type: 'snapshot',
      yours: { seats: [6], expiresAt },
      tickets: [{ name: 'Asha', seats: [5] }],
    });
    // They are back, so the seats must not be released any more.
    vi.advanceTimersByTime(AWAY_MS);
    second.hold(6);
    expect(second.last()).toMatchObject({ ok: false });
  });

  it('starts counting requests again', () => {
    first.hold(5);
    first.hold(6);
    first.send({ type: 'goodbye' });
    const again = join(server, first.session);
    again.hold(7);
    expect(again.last()).toMatchObject({ requestId: 1, ok: true, yours: { seats: [5, 6, 7] } });
  });

  it('is not confused by a message from the old page that arrives late', () => {
    first.hold(5);
    first.send({ type: 'goodbye' });
    first.send({ type: 'sync', session: first.session });
    expect(join(server, first.session).last()).toMatchObject({ yours: { seats: [5] } });
  });

  it('is not confused by a page that closed before it could connect', () => {
    first.hold(5);
    first.send({ type: 'goodbye' });
    const quick = server.connect(() => {});
    quick({ type: 'goodbye' });
    quick({ type: 'sync', session: first.session });
    expect(join(server, first.session).last()).toMatchObject({ yours: { seats: [5] } });
  });

  it('treats a copied tab as somebody new', () => {
    first.hold(5);
    const copy = join(server, first.session);
    expect(copy.last()).toMatchObject({ taken: [5], yours: { seats: [] }, tickets: [] });
  });

  it('remembers everything when the server itself starts again', () => {
    first.hold(5);
    first.send({ type: 'book', requestId: 2, seats: [5], name: 'Asha' });
    first.send({ type: 'hold', requestId: 3, seats: [6] });
    // A round trip through text, to be sure that it can be stored.
    const saved: SavedServer = JSON.parse(JSON.stringify(server.save()));

    const restarted = createSeatServer({ rows, prices, saved });
    expect(join(restarted, first.session).last()).toMatchObject({
      taken: [5],
      yours: { seats: [6] },
      tickets: [{ seats: [5] }],
    });
    expect(join(restarted).last()).toMatchObject({ taken: [5, 6], yours: { seats: [] } });
  });
});

describe('repeated and late requests', () => {
  it('answers a repeated request again without acting on it again', () => {
    first.send({ type: 'hold', seats: [5], requestId: 1 });
    const reply = first.last();
    second.received.length = 0;

    first.send({ type: 'hold', seats: [5], requestId: 1 });
    expect(first.last()).toEqual(reply);
    expect(second.received).toEqual([]);
  });

  it('gives the same refusal, even if the seat has become free since', () => {
    first.hold(5);
    second.send({ type: 'hold', seats: [5], requestId: 1 });
    first.release(5);
    second.send({ type: 'hold', seats: [5], requestId: 1 });
    expect(second.last()).toMatchObject({ type: 'reply', ok: false });
  });

  it('ignores an old hold that turns up after the release', () => {
    first.send({ type: 'hold', seats: [5], requestId: 1 });
    first.send({ type: 'release', seat: 5, requestId: 2 });
    first.received.length = 0;

    first.send({ type: 'hold', seats: [5], requestId: 1 });
    expect(first.received).toEqual([]);
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it('numbers the changes it sends one by one', () => {
    first.hold(5);
    first.hold(6);
    first.release(5);
    const versions = second.received.flatMap((message) =>
      message.type === 'changes' ? [message.version] : [],
    );
    expect(versions).toEqual([1, 2, 3]);
  });
});

describe('booking', () => {
  const book = (seats: number[], requestId: number): ClientMessage => ({
    type: 'book',
    requestId,
    seats,
    name: 'Asha',
  });

  it('gives a ticket with the total worked out from its own prices', () => {
    first.hold(5);
    first.hold(150);
    first.send(book([5, 150], 3));
    expect(first.last()).toMatchObject({
      ok: true,
      ticket: { name: 'Asha', seats: [5, 150], total: 13_500 },
      yours: { seats: [], expiresAt: null },
    });
  });

  it('gives the same ticket again when the request is repeated', () => {
    first.hold(5);
    first.send(book([5], 2));
    const reply = first.last();
    first.send(book([5], 2));
    expect(first.last()).toEqual(reply);
  });

  it('keeps the seat sold for good, even after the hold would have ended', () => {
    first.hold(5);
    second.received.length = 0;
    first.send(book([5], 2));
    vi.advanceTimersByTime(HOLD_MS * 2);
    first.send({ type: 'goodbye' });

    // Nobody else hears that it is free, and nobody can hold it.
    expect(second.received).toEqual([]);
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: false });
  });

  it('puts the seats back on sale when a ticket is cancelled', () => {
    first.hold(5);
    first.send(book([5], 2));
    const reply = first.last();
    const ticketId = (reply?.type === 'reply' && reply.ticket?.id) || '';
    second.received.length = 0;

    first.send({ type: 'cancel', requestId: 3, ticketId });
    expect(first.last()).toMatchObject({ requestId: 3, ok: true });
    expect(second.last()).toMatchObject({ freed: [5] });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });

    // The same request again must not take the seat from its new owner.
    first.send({ type: 'cancel', requestId: 3, ticketId });
    first.send({ type: 'hold', requestId: 4, seats: [5] });
    expect(first.last()).toMatchObject({ ok: false });
    first.send({ type: 'sync', session: first.session });
    expect(first.last()).toMatchObject({ tickets: [] });
  });

  it("does not let anyone cancel someone else's ticket", () => {
    first.hold(5);
    first.send(book([5], 2));
    const reply = first.last();
    const ticketId = (reply?.type === 'reply' && reply.ticket?.id) || '';

    second.send({ type: 'cancel', requestId: 1, ticketId });
    second.send({ type: 'hold', requestId: 2, seats: [5] });
    expect(second.last()).toMatchObject({ ok: false });
    first.send({ type: 'sync', session: first.session });
    expect(first.last()).toMatchObject({ tickets: [{ id: ticketId }] });
  });

  it('books nothing when the time has run out', () => {
    first.hold(5);
    vi.setSystemTime(Date.now() + HOLD_MS + 1);
    first.send(book([5], 2));
    expect(first.last()).toMatchObject({ ok: false });
    expect(first.last()).not.toHaveProperty('ticket');
  });

  it('books nothing when the held seats are not the ones the person saw', () => {
    first.hold(5);
    first.send(book([5, 6], 2));
    expect(first.last()).toMatchObject({ ok: false, yours: { seats: [5] } });
    first.send(book([], 3));
    expect(first.last()).toMatchObject({ ok: false });
  });
});

describe('simulated buyers', () => {
  it('sell popular seats first', () => {
    server.openDoors();
    const snapshot = join(server).received[0];
    if (snapshot?.type !== 'snapshot') throw new Error('Expected a snapshot');

    const front = snapshot.taken.filter((seat) => seat < 100).length;
    const budget = snapshot.taken.length - front;
    expect(front).toBeGreaterThan(budget);
    expect(budget).toBeGreaterThan(0);
  });

  it('never take a seat that someone is holding', () => {
    first.hold(150);
    server.openDoors();
    first.received.length = 0;

    // Keep holding for less than the limit while many buyers come and go.
    vi.advanceTimersByTime(HOLD_MS - 1);
    const taken = first.received.flatMap((message) =>
      message.type === 'changes' ? message.taken : [],
    );
    expect(taken.length).toBeGreaterThan(0);
    expect(taken).not.toContain(150);
  });
});
