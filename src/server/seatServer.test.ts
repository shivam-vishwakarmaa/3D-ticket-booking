import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../booking/holdStore';
import { seededRandom } from '../testing/seededRandom';
import type { SeatRow } from '../venue/types';
import type { ClientMessage, ServerMessage } from './protocol';
import { createSeatServer } from './seatServer';

const rows: SeatRow[] = [
  { section: 'F1', row: 'A', category: 'front', firstSeat: 0, seatCount: 100 },
  { section: '201', row: 'A', category: 'budget', firstSeat: 100, seatCount: 100 },
];

function join(server: ReturnType<typeof createSeatServer>) {
  const received: ServerMessage[] = [];
  const send = server.connect((message) => received.push(message));
  let requestId = 0;
  send({ type: 'sync' });
  return {
    received,
    send: (message: ClientMessage) => send(message),
    hold: (seat: number) => send({ type: 'hold', seat, requestId: ++requestId }),
    release: (seat: number) => send({ type: 'release', seat, requestId: ++requestId }),
    last: () => received.at(-1),
  };
}

let server: ReturnType<typeof createSeatServer>;
let first: ReturnType<typeof join>;
let second: ReturnType<typeof join>;

beforeEach(() => {
  vi.useFakeTimers();
  server = createSeatServer({ rows, random: seededRandom(1) });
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

  it('frees the seats of someone who leaves', () => {
    first.hold(5);
    first.send({ type: 'goodbye' });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it("leaves a person's own seats out of their list of taken seats", () => {
    first.hold(5);
    first.send({ type: 'sync' });
    expect(first.last()).toMatchObject({ type: 'snapshot', taken: [], yours: { seats: [5] } });
    second.send({ type: 'sync' });
    expect(second.last()).toMatchObject({ type: 'snapshot', taken: [5] });
  });
});

describe('repeated and late requests', () => {
  it('answers a repeated request again without acting on it again', () => {
    first.send({ type: 'hold', seat: 5, requestId: 1 });
    const reply = first.last();
    second.received.length = 0;

    first.send({ type: 'hold', seat: 5, requestId: 1 });
    expect(first.last()).toEqual(reply);
    expect(second.received).toEqual([]);
  });

  it('gives the same refusal, even if the seat has become free since', () => {
    first.hold(5);
    second.send({ type: 'hold', seat: 5, requestId: 1 });
    first.release(5);
    second.send({ type: 'hold', seat: 5, requestId: 1 });
    expect(second.last()).toMatchObject({ type: 'reply', ok: false });
  });

  it('ignores an old hold that turns up after the release', () => {
    first.send({ type: 'hold', seat: 5, requestId: 1 });
    first.send({ type: 'release', seat: 5, requestId: 2 });
    first.received.length = 0;

    first.send({ type: 'hold', seat: 5, requestId: 1 });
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
