import type { Changes, ClientMessage, ConfirmedHolds, ServerMessage, Ticket } from '../server/protocol';
import { createStore } from '../store';
import type { Connection } from './connection';
import { HOLD_MS, MAX_HELD_SEATS } from './holdStore';

const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 2_000;
/** Messages often arrive slightly out of order, so give a late one a chance. */
const GAP_PATIENCE_MS = 600;
/**
 * A lost change is noticed when the next one arrives. If it was the last one,
 * nothing arrives, so check in after this long without news.
 */
const LONGEST_SILENCE_MS = 10_000;
const FINISHED_REQUESTS_KEPT = 5;

export type Notice =
  | { type: 'expired' }
  /** Someone else was first to at least one of these. */
  | { type: 'lost'; seats: readonly number[] }
  /** The held seats had changed, so none of them were booked. */
  | { type: 'not-booked' };

type Action =
  | { type: 'hold'; seats: readonly number[] }
  | { type: 'release'; seat: number }
  | { type: 'book'; seats: readonly number[]; name: string; deadline: number }
  | { type: 'cancel'; ticketId: string };

export type SeatRequest = Action & {
  id: number;
  /** How many times it has been sent. */
  attempts: number;
  status: 'waiting' | 'confirmed' | 'refused' | 'timed-out';
};

/** A ticket, and the request that bought it, unless that was before a refresh. */
export interface BoughtTicket extends Ticket {
  requestId: number | null;
}

export interface BookingState {
  isConnected: boolean;
  /** Seats that belong to other people. */
  taken: ReadonlySet<number>;
  /** This person's seats, including ones the server has not confirmed yet. */
  seats: readonly number[];
  expiresAt: number | null;
  notice: Notice | null;
  /** Every waiting request and the last few finished ones, oldest first. */
  requests: readonly SeatRequest[];
  /** True from asking to book until the server answers. */
  isBooking: boolean;
  tickets: readonly BoughtTicket[];
  /** Tickets that the server has been asked to cancel, by id. */
  cancelling: ReadonlySet<string>;
}

/**
 * This tab's view of the booking. Holding or releasing a seat shows at once,
 * before the server has agreed to it. Booking does not, because telling someone
 * they have a ticket and then taking it back would be far worse than waiting.
 *
 * What the server has confirmed is kept apart from the requests still waiting
 * for a reply, and the screen shows the first with the second applied on top.
 * So undoing a refused request takes no special code: it just stops waiting.
 *
 * Messages can be lost or arrive in any order:
 * - Requests are sent one at a time, and repeated until the server replies.
 * - Changes are applied in order. If one stays missing, or everything goes
 *   quiet, ask for a snapshot.
 */
export function createBookingStore(connection: Connection, session: string) {
  const { getSnapshot, subscribe, set } = createStore<BookingState>({
    isConnected: false,
    taken: new Set(),
    seats: [],
    expiresAt: null,
    notice: null,
    requests: [],
    isBooking: false,
    tickets: [],
    cancelling: new Set(),
  });

  let confirmed: ConfirmedHolds = { seats: [], expiresAt: null, revision: -1 };
  let requests: readonly SeatRequest[] = [];
  let guessedDeadline = 0;
  /** An old snapshot can still list a ticket after it was cancelled. */
  const cancelled = new Set<string>();
  let nextId = 1;

  /** The last change applied, and later ones that arrived too early. */
  let version = -1;
  const early = new Map<number, Changes>();

  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  const waiting = () => requests.filter(({ status }) => status === 'waiting');

  const isBooking = () => waiting().some(({ type }) => type === 'book');

  const update = (
    changes: Partial<Pick<BookingState, 'isConnected' | 'taken' | 'notice' | 'tickets'>>,
  ) => {
    const seats = waiting().reduce(applyRequest, confirmed.seats);
    const expiresAt = seats.length === 0 ? null : (confirmed.expiresAt ?? guessedDeadline);
    const cancelling = new Set(
      waiting().flatMap((request) => (request.type === 'cancel' ? [request.ticketId] : [])),
    );
    set({
      ...getSnapshot(),
      ...changes,
      seats,
      expiresAt,
      requests,
      isBooking: isBooking(),
      cancelling,
    });
  };

  const changeRequest = (
    id: number,
    changes: Partial<Pick<SeatRequest, 'attempts' | 'status'>>,
  ) => {
    const next = requests.map((request) =>
      request.id === id ? { ...request, ...changes } : request,
    );
    const finished = next.filter(({ status }) => status !== 'waiting');
    const forgotten = new Set(finished.slice(0, -FINISHED_REQUESTS_KEPT));
    requests = next.filter((request) => !forgotten.has(request));
  };

  /**
   * Sends the oldest waiting request, and keeps sending it until the reply
   * comes. The next one has to wait, or a release could overtake its own hold.
   */
  const sendOldest = () => {
    clearTimeout(retryTimer);
    const [oldest] = waiting();
    if (!oldest) return;

    const attempts = oldest.attempts + 1;
    changeRequest(oldest.id, { attempts });
    connection.send(toMessage(oldest));
    // Wait longer each time, so a struggling server is not flooded.
    const wait = Math.min(FIRST_RETRY_MS * 2 ** (attempts - 1), LONGEST_RETRY_MS);
    retryTimer = setTimeout(() => {
      sendOldest();
      update({});
    }, wait);
  };

  const addRequest = (action: Action): number => {
    const isFirst = waiting().length === 0;
    const id = nextId++;
    requests = [...requests, { ...action, id, attempts: 0, status: 'waiting' }];
    if (isFirst) sendOldest();
    return id;
  };

  /** Asks for a snapshot until one arrives. */
  const sync = () => {
    clearTimeout(syncTimer);
    connection.send({ type: 'sync', session });
    syncTimer = setTimeout(sync, FIRST_RETRY_MS * 2);
  };

  const stopSync = () => {
    clearTimeout(syncTimer);
    syncTimer = undefined;
  };

  /** Accepts the server's word on our seats, unless we already know better. */
  const confirm = (yours: ConfirmedHolds): { notice?: Notice } => {
    if (yours.revision <= confirmed.revision) return {};
    const { expiresAt } = confirmed;
    const isLate = expiresAt !== null && Date.now() >= expiresAt;
    // During a booking, the seats may be gone because they were just bought.
    const ranOut = isLate && yours.seats.length === 0 && !isBooking();
    confirmed = yours;
    return ranOut ? { notice: { type: 'expired' } } : {};
  };

  /** Applies the changes that are next in line, and leaves any after a gap. */
  const applyInOrder = (start: ReadonlySet<number>): ReadonlySet<number> => {
    const taken = new Set(start);
    for (let next = early.get(version + 1); next; next = early.get(version + 1)) {
      for (const seat of next.taken) taken.add(seat);
      for (const seat of next.freed) taken.delete(seat);
      version = next.version;
    }
    for (const old of early.keys()) if (old <= version) early.delete(old);
    return taken;
  };

  const finishBooking = (
    { id, deadline }: Extract<SeatRequest, { type: 'book' }>,
    ticket: Ticket | undefined,
  ): Partial<Pick<BookingState, 'notice' | 'tickets'>> => {
    if (ticket) {
      // A snapshot can bring the ticket before the reply does.
      const others = getSnapshot().tickets.filter((other) => other.id !== ticket.id);
      return { notice: null, tickets: [...others, { ...ticket, requestId: id }] };
    }
    return { notice: { type: Date.now() >= deadline ? 'expired' : 'not-booked' } };
  };

  const handleMessage = (message: ServerMessage) => {
    const news = confirm(message.yours);
    if (message.type !== 'reply') {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(sync, LONGEST_SILENCE_MS);
    }

    switch (message.type) {
      case 'snapshot': {
        let { taken } = getSnapshot();
        if (message.version >= version) {
          version = message.version;
          taken = applyInOrder(new Set(message.taken));
        }
        if (early.size === 0) stopSync();
        const { tickets } = getSnapshot();
        const added = message.tickets
          .filter(({ id }) => !cancelled.has(id) && !tickets.some((ticket) => ticket.id === id))
          .map((ticket) => ({ ...ticket, requestId: null }));
        update({ ...news, isConnected: true, taken, tickets: [...tickets, ...added] });
        break;
      }

      case 'changes': {
        // Changes mean nothing until a snapshot says where to start.
        const isUseful = version >= 0 && message.version > version;
        if (isUseful) early.set(message.version, message);
        const taken = isUseful ? applyInOrder(getSnapshot().taken) : getSnapshot().taken;
        if (early.size > 0) syncTimer ??= setTimeout(sync, GAP_PATIENCE_MS);
        update({ ...news, taken });
        break;
      }

      case 'reply': {
        const answered = waiting().find(({ id }) => id === message.requestId);
        // Otherwise it is a second reply, because the request was sent twice.
        if (answered) {
          changeRequest(answered.id, { status: message.ok ? 'confirmed' : 'refused' });
        }
        if (answered?.type === 'book') update(finishBooking(answered, message.ticket));
        else if (answered?.type === 'hold' && !message.ok) {
          update({ notice: { type: 'lost', seats: answered.seats } });
        } else if (answered?.type === 'cancel') {
          cancelled.add(answered.ticketId);
          const tickets = getSnapshot().tickets.filter(({ id }) => !cancelled.has(id));
          update({ ...news, tickets });
        } else update(news);

        // Last, because the next answer could come before this one is dealt with.
        if (answered) {
          sendOldest();
          update({});
        }
        break;
      }
    }
  };

  connection.onMessage(handleMessage);
  sync();

  return {
    getSnapshot,
    subscribe,

    /** Asks to hold all of these seats. The server gives all of them or none. */
    hold(wanted: readonly number[]) {
      const { isConnected, taken, seats } = getSnapshot();
      const added = wanted.filter((seat) => !seats.includes(seat));
      if (!isConnected || isBooking() || added.length === 0) return;
      if (added.some((seat) => taken.has(seat))) return;
      if (seats.length + added.length > MAX_HELD_SEATS) return;

      // Only shown until the server replies with the real deadline.
      if (seats.length === 0) guessedDeadline = Date.now() + HOLD_MS;
      addRequest({ type: 'hold', seats: added });
      update({ notice: null });
    },

    release(seat: number) {
      if (isBooking() || !getSnapshot().seats.includes(seat)) return;
      addRequest({ type: 'release', seat });
      update({});
    },

    /**
     * Asks to buy every held seat, and returns the id of the request. A second
     * press while the first is waiting does nothing.
     */
    book(name: string): number | null {
      const { seats, expiresAt } = getSnapshot();
      if (isBooking() || expiresAt === null) return null;
      const id = addRequest({ type: 'book', seats, name, deadline: expiresAt });
      update({ notice: null });
      return id;
    },

    /** Gives a ticket back. It stays on the screen until the server confirms it. */
    cancel(ticketId: string) {
      const { tickets, cancelling } = getSnapshot();
      if (cancelling.has(ticketId) || !tickets.some(({ id }) => id === ticketId)) return;
      addRequest({ type: 'cancel', ticketId });
      update({});
    },

    /**
     * Called when the countdown ends. The seats are gone whether or not the
     * server can be reached, so show that now and check with it afterwards.
     *
     * A booking on its way is the exception. It may have arrived in time with only
     * the reply lost, so keep asking instead of guessing.
     */
    checkExpiry() {
      const { expiresAt } = getSnapshot();
      if (expiresAt === null || Date.now() < expiresAt || isBooking()) return;

      confirmed = { ...confirmed, seats: [], expiresAt: null };
      // Cancelling a ticket has nothing to do with this countdown.
      for (const { id, type } of waiting()) {
        if (type !== 'cancel') changeRequest(id, { status: 'timed-out' });
      }
      sendOldest();
      sync();
      update({ notice: { type: 'expired' } });
    },

    /** Catches up at once after being offline, instead of at the next retry. */
    reconnect() {
      sync();
      sendOldest();
      update({});
    },

    dismissNotice() {
      update({ notice: null });
    },
  };
}

export type BookingStore = ReturnType<typeof createBookingStore>;

function applyRequest(seats: readonly number[], request: SeatRequest): readonly number[] {
  switch (request.type) {
    case 'hold':
      return [...seats, ...request.seats.filter((seat) => !seats.includes(seat))];
    case 'release':
      return seats.filter((held) => held !== request.seat);
    case 'book':
    case 'cancel':
      return seats;
  }
}

function toMessage(request: SeatRequest): ClientMessage {
  const { id: requestId } = request;
  switch (request.type) {
    case 'hold':
      return { type: 'hold', requestId, seats: request.seats };
    case 'release':
      return { type: 'release', requestId, seat: request.seat };
    case 'book':
      return { type: 'book', requestId, seats: request.seats, name: request.name };
    case 'cancel':
      return { type: 'cancel', requestId, ticketId: request.ticketId };
  }
}
