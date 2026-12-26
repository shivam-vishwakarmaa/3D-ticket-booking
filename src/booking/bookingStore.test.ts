import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientMessage, ServerMessage } from '../server/protocol';
import { createBookingStore } from './bookingStore';
import { MAX_HELD_SEATS } from './holdStore';

/** A server that only answers when the test tells it to. */
function setUp() {
  const sent: ClientMessage[] = [];
  let deliver: (message: ServerMessage) => void = () => {};
  const store = createBookingStore({
    send: (message) => sent.push(message),
    onMessage: (listener) => {
      deliver = listener;
    },
  });
  return { sent, store, deliver: (message: ServerMessage) => deliver(message) };
}

const DEADLINE = 1_000_000;
let app: ReturnType<typeof setUp>;

beforeEach(() => {
  app = setUp();
  app.deliver({ type: 'snapshot', taken: [1, 2], yours: { seats: [], expiresAt: null } });
});

describe('holding a seat', () => {
  it('shows the seat as held before the server replies', () => {
    app.store.hold(7);
    expect(app.store.getSnapshot().seats).toEqual([7]);
    expect(app.store.getSnapshot().expiresAt).not.toBeNull();
    expect(app.sent.at(-1)).toEqual({ type: 'hold', seat: 7, requestId: 1 });
  });

  it("switches to the server's deadline when it replies", () => {
    app.store.hold(7);
    const yours = { seats: [7], expiresAt: DEADLINE };
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours });
    expect(app.store.getSnapshot()).toMatchObject({ seats: [7], expiresAt: DEADLINE });
  });

  it('puts the seat back and explains why when someone else was first', () => {
    app.store.hold(7);
    app.deliver({ type: 'changes', taken: [7], freed: [] });
    const yours = { seats: [], expiresAt: null };
    app.deliver({ type: 'reply', requestId: 1, ok: false, yours });

    const state = app.store.getSnapshot();
    expect(state).toMatchObject({ seats: [], expiresAt: null });
    expect(state.notice).toEqual({ type: 'lost', seat: 7 });
    expect(state.taken.has(7)).toBe(true);
  });

  it('only undoes the refused seat when several are waiting', () => {
    app.store.hold(7);
    app.store.hold(8);
    const nothing = { seats: [], expiresAt: null };
    app.deliver({ type: 'reply', requestId: 1, ok: false, yours: nothing });
    expect(app.store.getSnapshot().seats).toEqual([8]);
  });

  it('keeps a quick release after a hold, whichever reply comes first', () => {
    app.store.hold(7);
    app.store.release(7);
    expect(app.store.getSnapshot().seats).toEqual([]);

    const held = { seats: [7], expiresAt: DEADLINE };
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours: held });
    expect(app.store.getSnapshot().seats).toEqual([]);
  });

  it('does not ask for a seat that is taken, or for too many', () => {
    app.store.hold(1);
    for (let seat = 10; seat < 10 + MAX_HELD_SEATS + 1; seat++) app.store.hold(seat);
    expect(app.sent.filter(({ type }) => type === 'hold')).toHaveLength(MAX_HELD_SEATS);
  });
});

describe('news from the server', () => {
  it('follows seats being taken and given up', () => {
    app.deliver({ type: 'changes', taken: [3], freed: [1] });
    expect([...app.store.getSnapshot().taken]).toEqual([2, 3]);
  });

  it('gives React a new set each time, so that it notices the change', () => {
    const before = app.store.getSnapshot().taken;
    app.deliver({ type: 'changes', taken: [3], freed: [] });
    expect(app.store.getSnapshot().taken).not.toBe(before);
  });

  it('empties the list when time runs out', () => {
    app.store.hold(7);
    const yours = { seats: [7], expiresAt: DEADLINE };
    app.deliver({ type: 'reply', requestId: 1, ok: true, yours });
    app.deliver({ type: 'expired' });
    expect(app.store.getSnapshot()).toMatchObject({
      seats: [],
      expiresAt: null,
      notice: { type: 'expired' },
    });
  });

  it('tells listeners until they unsubscribe', () => {
    const listener = vi.fn();
    const unsubscribe = app.store.subscribe(listener);
    app.store.hold(7);
    unsubscribe();
    app.store.release(7);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
