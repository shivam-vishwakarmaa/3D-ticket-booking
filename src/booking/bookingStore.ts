import type { ConfirmedHolds, ServerMessage } from '../server/protocol';
import type { Connection } from './connection';
import { HOLD_MS, MAX_HELD_SEATS } from './holdStore';

export type Notice = { type: 'expired' } | { type: 'lost'; seat: number };

export interface BookingState {
  isConnected: boolean;
  /** Seats that belong to other people. */
  taken: ReadonlySet<number>;
  /** This person's seats, including ones the server has not confirmed yet. */
  seats: readonly number[];
  expiresAt: number | null;
  notice: Notice | null;
}

interface Request {
  id: number;
  type: 'hold' | 'release';
  seat: number;
}

const NOTHING_HELD: ConfirmedHolds = { seats: [], expiresAt: null };

/**
 * This tab's view of the booking. A change appears at once, before the server
 * has agreed to it.
 *
 * What the server has confirmed is kept apart from the requests still waiting
 * for a reply, and the screen shows the first with the second applied on top.
 * So undoing a refused request takes no special code: it just leaves the list.
 */
export function createBookingStore(connection: Connection) {
  let confirmed = NOTHING_HELD;
  let waiting: readonly Request[] = [];
  let guessedDeadline = 0;
  let nextId = 1;

  let state: BookingState = {
    isConnected: false,
    taken: new Set(),
    seats: [],
    expiresAt: null,
    notice: null,
  };
  const listeners = new Set<() => void>();

  const update = (changes: Partial<Pick<BookingState, 'isConnected' | 'taken' | 'notice'>>) => {
    const seats = waiting.reduce(applyRequest, confirmed.seats);
    const expiresAt = seats.length === 0 ? null : (confirmed.expiresAt ?? guessedDeadline);
    state = { ...state, ...changes, seats, expiresAt };
    for (const listener of listeners) listener();
  };

  const request = (type: Request['type'], seat: number) => {
    const id = nextId++;
    waiting = [...waiting, { id, type, seat }];
    connection.send({ type, seat, requestId: id });
  };

  const handleMessage = (message: ServerMessage) => {
    switch (message.type) {
      case 'snapshot':
        confirmed = message.yours;
        waiting = [];
        update({ isConnected: true, taken: new Set(message.taken) });
        break;

      case 'changes': {
        const taken = new Set(state.taken);
        for (const seat of message.taken) taken.add(seat);
        for (const seat of message.freed) taken.delete(seat);
        update({ taken });
        break;
      }

      case 'reply': {
        const answered = waiting.find(({ id }) => id === message.requestId);
        waiting = waiting.filter((other) => other !== answered);
        confirmed = message.yours;
        const isLost = answered?.type === 'hold' && !message.ok;
        update(isLost ? { notice: { type: 'lost', seat: answered.seat } } : {});
        break;
      }

      case 'expired':
        confirmed = NOTHING_HELD;
        update({ notice: { type: 'expired' } });
        break;
    }
  };

  connection.onMessage(handleMessage);
  connection.send({ type: 'hello' });

  return {
    getSnapshot: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    hold(seat: number) {
      const { isConnected, taken, seats } = state;
      if (!isConnected || taken.has(seat) || seats.includes(seat)) return;
      if (seats.length >= MAX_HELD_SEATS) return;

      // Only shown until the server replies with the real deadline.
      if (seats.length === 0) guessedDeadline = Date.now() + HOLD_MS;
      request('hold', seat);
      update({ notice: null });
    },

    release(seat: number) {
      if (!state.seats.includes(seat)) return;
      request('release', seat);
      update({});
    },

    checkExpiry() {
      connection.send({ type: 'check-expiry' });
    },

    dismissNotice() {
      update({ notice: null });
    },
  };
}

function applyRequest(seats: readonly number[], { type, seat }: Request): readonly number[] {
  if (type === 'release') return seats.filter((held) => held !== seat);
  return seats.includes(seat) ? seats : [...seats, seat];
}
