import type { Changes, ConfirmedHolds, ServerMessage } from '../server/protocol';
import { createStore } from '../store';
import type { Connection } from './connection';
import { HOLD_MS, MAX_HELD_SEATS } from './holdStore';

const FIRST_RETRY_MS = 1_000;
const LONGEST_RETRY_MS = 4_000;
/** Messages often arrive slightly out of order, so give a late one a chance. */
const GAP_PATIENCE_MS = 600;
const FINISHED_REQUESTS_KEPT = 5;

export type Notice = { type: 'expired' } | { type: 'lost'; seat: number };

export interface SeatRequest {
  id: number;
  type: 'hold' | 'release';
  seat: number;
  /** How many times it has been sent. */
  attempts: number;
  status: 'waiting' | 'confirmed' | 'refused' | 'timed-out';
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
}

/**
 * This tab's view of the booking. A change appears at once, before the server
 * has agreed to it.
 *
 * What the server has confirmed is kept apart from the requests still waiting
 * for a reply, and the screen shows the first with the second applied on top.
 * So undoing a refused request takes no special code: it just stops waiting.
 *
 * Messages can be lost or arrive in any order:
 * - Requests are sent one at a time, and repeated until the server replies.
 * - Changes are applied in order. If one stays missing, ask for a snapshot.
 */
export function createBookingStore(connection: Connection) {
  const { getSnapshot, subscribe, set } = createStore<BookingState>({
    isConnected: false,
    taken: new Set(),
    seats: [],
    expiresAt: null,
    notice: null,
    requests: [],
  });

  let confirmed: ConfirmedHolds = { seats: [], expiresAt: null, revision: -1 };
  let requests: readonly SeatRequest[] = [];
  let guessedDeadline = 0;
  let nextId = 1;

  /** The last change applied, and later ones that arrived too early. */
  let version = -1;
  const early = new Map<number, Changes>();

  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let syncTimer: ReturnType<typeof setTimeout> | undefined;

  const waiting = () => requests.filter(({ status }) => status === 'waiting');

  const update = (changes: Partial<Pick<BookingState, 'isConnected' | 'taken' | 'notice'>>) => {
    const seats = waiting().reduce(applyRequest, confirmed.seats);
    const expiresAt = seats.length === 0 ? null : (confirmed.expiresAt ?? guessedDeadline);
    set({ ...getSnapshot(), ...changes, seats, expiresAt, requests });
  };

  const changeRequest = (id: number, changes: Partial<SeatRequest>) => {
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

    const { id, type, seat } = oldest;
    const attempts = oldest.attempts + 1;
    changeRequest(id, { attempts });
    connection.send({ type, seat, requestId: id });
    // Wait longer each time, so a struggling server is not flooded.
    const wait = Math.min(FIRST_RETRY_MS * 2 ** (attempts - 1), LONGEST_RETRY_MS);
    retryTimer = setTimeout(() => {
      sendOldest();
      update({});
    }, wait);
  };

  const addRequest = (type: SeatRequest['type'], seat: number) => {
    const isFirst = waiting().length === 0;
    requests = [...requests, { id: nextId++, type, seat, attempts: 0, status: 'waiting' }];
    if (isFirst) sendOldest();
  };

  /** Asks for a snapshot until one arrives. */
  const sync = () => {
    clearTimeout(syncTimer);
    connection.send({ type: 'sync' });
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
    const ranOut = expiresAt !== null && Date.now() >= expiresAt && yours.seats.length === 0;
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

  const handleMessage = (message: ServerMessage) => {
    const news = confirm(message.yours);

    switch (message.type) {
      case 'snapshot': {
        let { taken } = getSnapshot();
        if (message.version >= version) {
          version = message.version;
          taken = applyInOrder(new Set(message.taken));
        }
        if (early.size === 0) stopSync();
        update({ ...news, isConnected: true, taken });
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
          sendOldest();
        }
        const isLost = answered?.type === 'hold' && !message.ok;
        update(isLost ? { notice: { type: 'lost', seat: answered.seat } } : news);
        break;
      }
    }
  };

  connection.onMessage(handleMessage);
  sync();

  return {
    getSnapshot,
    subscribe,

    hold(seat: number) {
      const { isConnected, taken, seats } = getSnapshot();
      if (!isConnected || taken.has(seat) || seats.includes(seat)) return;
      if (seats.length >= MAX_HELD_SEATS) return;

      // Only shown until the server replies with the real deadline.
      if (seats.length === 0) guessedDeadline = Date.now() + HOLD_MS;
      addRequest('hold', seat);
      update({ notice: null });
    },

    release(seat: number) {
      if (!getSnapshot().seats.includes(seat)) return;
      addRequest('release', seat);
      update({});
    },

    /**
     * Called when the countdown ends. The seats are gone whether or not the
     * server can be reached, so show that now and check with it afterwards.
     */
    checkExpiry() {
      const { expiresAt } = getSnapshot();
      if (expiresAt === null || Date.now() < expiresAt) return;

      confirmed = { ...confirmed, seats: [], expiresAt: null };
      for (const { id } of waiting()) changeRequest(id, { status: 'timed-out' });
      clearTimeout(retryTimer);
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

function applyRequest(
  seats: readonly number[],
  { type, seat }: SeatRequest,
): readonly number[] {
  if (type === 'release') return seats.filter((held) => held !== seat);
  return seats.includes(seat) ? seats : [...seats, seat];
}
