import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../booking/holdStore';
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
  send({ type: 'hello' });
  return {
    received,
    send: (message: ClientMessage) => send(message),
    hold: (seat: number) => send({ type: 'hold', seat, requestId: ++requestId }),
    release: (seat: number) => send({ type: 'release', seat, requestId: ++requestId }),
    last: () => received.at(-1),
  };
}

/** Always gives the same "random" numbers, so that every run is the same. */
function seededRandom(seed = 1) {
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('two people and one seat', () => {
  it('gives the seat to whoever asks first', () => {
    const server = createSeatServer({ rows });
    const first = join(server);
    const second = join(server);

    first.hold(5);
    expect(first.last()).toMatchObject({ type: 'reply', ok: true, yours: { seats: [5] } });
    expect(second.last()).toEqual({ type: 'changes', taken: [5], freed: [] });

    second.hold(5);
    expect(second.last()).toMatchObject({ type: 'reply', ok: false, yours: { seats: [] } });
  });

  it('lets the second person have it after it is released', () => {
    const server = createSeatServer({ rows });
    const first = join(server);
    const second = join(server);

    first.hold(5);
    first.release(5);
    expect(second.last()).toEqual({ type: 'changes', taken: [], freed: [5] });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it('frees the seat when time runs out, and tells both people', () => {
    const server = createSeatServer({ rows });
    const first = join(server);
    const second = join(server);

    first.hold(5);
    vi.advanceTimersByTime(HOLD_MS);
    expect(first.last()).toEqual({ type: 'expired' });
    expect(second.last()).toEqual({ type: 'changes', taken: [], freed: [5] });
  });

  it('frees an expired seat on request, even if the timer is late', () => {
    const server = createSeatServer({ rows });
    const first = join(server);
    const second = join(server);

    first.hold(5);
    vi.setSystemTime(Date.now() + HOLD_MS + 1);
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true, yours: { seats: [5] } });
  });

  it('frees the seats of someone who leaves', () => {
    const server = createSeatServer({ rows });
    const first = join(server);
    const second = join(server);

    first.hold(5);
    first.send({ type: 'goodbye' });
    second.hold(5);
    expect(second.last()).toMatchObject({ ok: true });
  });

  it('shows someone who joins late which seats are gone', () => {
    const server = createSeatServer({ rows });
    join(server).hold(5);
    expect(join(server).last()).toMatchObject({ type: 'snapshot', taken: [5] });
  });
});

describe('simulated buyers', () => {
  it('sell popular seats first', () => {
    const server = createSeatServer({ rows, random: seededRandom() });
    server.openDoors();
    const snapshot = join(server).received[0];
    if (snapshot?.type !== 'snapshot') throw new Error('Expected a snapshot');

    const front = snapshot.taken.filter((seat) => seat < 100).length;
    const budget = snapshot.taken.length - front;
    expect(front).toBeGreaterThan(budget);
    expect(budget).toBeGreaterThan(0);
  });

  it('never take a seat that someone is holding', () => {
    const server = createSeatServer({ rows, random: seededRandom() });
    const person = join(server);
    person.hold(150);
    server.openDoors();
    person.received.length = 0;

    // Keep holding for less than the limit while many buyers come and go.
    vi.advanceTimersByTime(HOLD_MS - 1);
    const taken = person.received.flatMap((message) =>
      message.type === 'changes' ? message.taken : [],
    );
    expect(taken.length).toBeGreaterThan(0);
    expect(taken).not.toContain(150);
  });
});
