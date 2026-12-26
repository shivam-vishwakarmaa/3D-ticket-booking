import { createHoldStore, type HoldStore } from '../booking/holdStore';
import type { PriceCategoryId } from '../venue/priceCategories';
import type { SeatRow, VenueConfig } from '../venue/types';
import type { ClientMessage, ConfirmedHolds, ServerMessage, Ticket } from './protocol';

/** The share of seats already sold in each category when the doors open. */
const DEMAND: Record<PriceCategoryId, number> = {
  front: 0.7,
  premium: 0.5,
  standard: 0.4,
  value: 0.3,
  budget: 0.2,
};
const LARGEST_GROUP = 4;
const CHANGE_OF_MIND_MS = 8_000;
/** How long someone's seats wait for them to come back after a refresh. */
export const AWAY_MS = 10_000;

/** A person. It outlives a refresh, and the server closing. */
interface Session {
  id: string;
  holds: HoldStore;
  tickets: readonly Ticket[];
  /** Null while they are away. */
  client: Client | null;
  awayTimer?: ReturnType<typeof setTimeout>;
}

/** One connection from a tab. A refresh ends it and starts another. */
interface Client {
  send: (message: ServerMessage) => void;
  session: Session;
  /** Counts the changes sent to this person. */
  version: number;
  /** Counts the changes to this person's own seats. */
  revision: number;
  /** The newest request handled, kept in case its reply gets lost. */
  lastReply: { requestId: number; ok: boolean; ticket?: Ticket } | null;
}

/** Owns every seat that is sold, to a simulated buyer or a real person. */
const SOLD = 'sold';
/** Leaves out letters and digits that look alike, such as O and 0. */
const TICKET_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface SeatChanges {
  taken?: readonly number[];
  freed?: readonly number[];
}

/** Everything needed to carry on after the server closes. */
export interface SavedServer {
  sold: readonly number[];
  sessions: readonly {
    id: string;
    seats: readonly number[];
    expiresAt: number | null;
    tickets: readonly Ticket[];
  }[];
}

interface SeatServerOptions {
  rows: readonly SeatRow[];
  prices: VenueConfig['prices'];
  saved?: SavedServer | null;
  /** Replaced in tests, so that they always see the same buyers. */
  random?: () => number;
}

/**
 * Decides who has each seat. There is one server for every open tab, and it
 * handles one message at a time, so two people can never both get a seat.
 */
export function createSeatServer({
  rows,
  prices,
  saved = null,
  random = Math.random,
}: SeatServerOptions) {
  const owners = new Map<number, Session | typeof SOLD>();
  const sessions = new Map<string, Session>();

  const holdsOf = ({ session, revision }: Client): ConfirmedHolds => {
    const { seats, expiresAt } = session.holds.getSnapshot();
    return { seats, expiresAt, revision };
  };

  const tell = (client: Client, changes: SeatChanges) => {
    client.version++;
    client.send({
      type: 'changes',
      version: client.version,
      taken: changes.taken ?? [],
      freed: changes.freed ?? [],
      yours: holdsOf(client),
    });
  };

  const tellOthers = (session: Session | null, changes: SeatChanges) => {
    for (const other of sessions.values()) {
      if (other !== session && other.client) tell(other.client, changes);
    }
  };

  /** Keeps `owners` in step with one person's holds, whatever changed them. */
  const watchHolds = (session: Session) => {
    let before = session.holds.getSnapshot().seats;
    for (const seat of before) owners.set(seat, session);

    session.holds.subscribe(() => {
      const { seats: after, timedOut } = session.holds.getSnapshot();
      const taken = after.filter((seat) => !before.includes(seat));
      // A booked seat also leaves the holds, but it belongs to nobody else.
      const freed = before.filter(
        (seat) => !after.includes(seat) && owners.get(seat) === session,
      );
      before = after;
      if (session.client) session.client.revision++;

      for (const seat of taken) owners.set(seat, session);
      for (const seat of freed) owners.delete(seat);
      if (taken.length + freed.length > 0) tellOthers(session, { taken, freed });
      // Other changes were asked for, so the reply already covers them.
      if (timedOut && session.client) tell(session.client, {});
    });
  };

  const isTakenFrom = (session: Session, seat: number): boolean => {
    const owner = owners.get(seat);
    // The seat may only look taken because its owner's timer is running late.
    if (owner && owner !== SOLD) owner.holds.releaseIfExpired();
    return owners.has(seat) && owners.get(seat) !== session;
  };

  /** A group wants to sit together, so half of the seats are no use to them. */
  const tryToHold = (session: Session, seats: readonly number[]): boolean =>
    !seats.some((seat) => isTakenFrom(session, seat)) && session.holds.hold(seats);

  const priceOf = (seat: number): number => {
    const row = rows.find(
      ({ firstSeat, seatCount }) => seat >= firstSeat && seat < firstSeat + seatCount,
    );
    return prices[row!.category];
  };

  const createTicketId = () =>
    Array.from(
      { length: 8 },
      () => TICKET_LETTERS[Math.floor(random() * TICKET_LETTERS.length)],
    ).join('');

  /**
   * Books exactly the seats the person saw, or nothing. If they lost one in the
   * meantime, they should decide again instead of paying for the rest.
   */
  const tryToBook = (client: Client, seats: readonly number[], name: string): Ticket | null => {
    const { session } = client;
    session.holds.releaseIfExpired();
    const { seats: held } = session.holds.getSnapshot();
    const isSame = held.length === seats.length && seats.every((seat) => held.includes(seat));
    if (!isSame || seats.length === 0) return null;

    for (const seat of seats) owners.set(seat, SOLD);
    session.holds.clear();
    // To everyone else these seats were already taken.
    tell(client, { taken: seats });
    const total = seats.reduce((sum, seat) => sum + priceOf(seat), 0);
    const ticket = { id: createTicketId(), name, seats, total };
    session.tickets = [...session.tickets, ticket];
    return ticket;
  };

  /** Also succeeds if the ticket is already gone, as that is what they wanted. */
  const cancelTicket = (client: Client, ticketId: string) => {
    const { session } = client;
    const ticket = session.tickets.find(({ id }) => id === ticketId);
    if (!ticket) return;

    session.tickets = session.tickets.filter((other) => other !== ticket);
    for (const seat of ticket.seats) owners.delete(seat);
    tell(client, { freed: ticket.seats });
    tellOthers(session, { freed: ticket.seats });
  };

  const handleRequest = (
    client: Client,
    request: Extract<ClientMessage, { requestId: number }>,
  ) => {
    const { requestId } = request;
    const lastId = client.lastReply?.requestId ?? 0;
    // A late copy of a request that was already answered. Acting on it could
    // take a seat back after the person released it.
    if (requestId < lastId) return;

    // The same request again means the reply was lost, so only reply again.
    if (requestId > lastId) {
      if (request.type === 'book') {
        const ticket = tryToBook(client, request.seats, request.name);
        client.lastReply = ticket
          ? { requestId, ok: true, ticket }
          : { requestId, ok: false };
      } else if (request.type === 'hold') {
        client.lastReply = { requestId, ok: tryToHold(client.session, request.seats) };
      } else if (request.type === 'cancel') {
        cancelTicket(client, request.ticketId);
        client.lastReply = { requestId, ok: true };
      } else {
        client.session.holds.release(request.seat);
        client.lastReply = { requestId, ok: true };
      }
    }
    client.send({ type: 'reply', ...client.lastReply!, yours: holdsOf(client) });
  };

  /** A refresh looks the same as leaving, so keep the seats for a moment. */
  const waitForReturn = (session: Session) => {
    session.client = null;
    clearTimeout(session.awayTimer);
    session.awayTimer = setTimeout(() => {
      for (const seat of session.holds.getSnapshot().seats) session.holds.release(seat);
    }, AWAY_MS);
  };

  const openSession = (
    id: string,
    holds: HoldStore = createHoldStore(),
    tickets: readonly Ticket[] = [],
  ): Session => {
    const session: Session = { id, holds, tickets, client: null };
    sessions.set(id, session);
    watchHolds(session);
    return session;
  };

  const join = (id: string, send: Client['send']): Client => {
    const known = sessions.get(id);
    // Duplicating a tab copies its session. The copy is somebody new, because two
    // tabs sharing the same seats would undo each other's choices.
    const isCopy = known !== undefined && known.client !== null;
    const session = isCopy || !known ? openSession(isCopy ? createTicketId() : id) : known;
    clearTimeout(session.awayTimer);
    session.client = { send, session, version: 0, revision: 0, lastReply: null };
    return session.client;
  };

  const connect = (send: Client['send']) => {
    let client: Client | null = null;
    let hasLeft = false;

    return (message: ClientMessage) => {
      // Slow messages from a page can arrive after it closed. Listening to them
      // would open the session again, and lock out the page that replaced it.
      if (hasLeft) return;

      if (message.type === 'goodbye') {
        // This counts even if the page closed before it managed to connect.
        hasLeft = true;
        if (client) waitForReturn(client.session);
        return;
      }
      if (message.type === 'sync') {
        client ??= join(message.session, send);
        const { session, version } = client;
        session.holds.releaseIfExpired();
        const taken = [...owners].filter(([, owner]) => owner !== session).map(([seat]) => seat);
        const { tickets } = session;
        send({ type: 'snapshot', version, taken, yours: holdsOf(client), tickets });
        return;
      }
      if (client) handleRequest(client, message);
    };
  };

  const groupSize = () => 1 + Math.floor(random() * LARGEST_GROUP);

  const sellEarlySeats = () => {
    for (const { firstSeat, seatCount, category } of rows) {
      const end = firstSeat + seatCount;
      // People come in groups and sit together, so sell neighbouring seats.
      for (let seat = firstSeat; seat < end; ) {
        const groupEnd = Math.min(seat + groupSize(), end);
        const isSold = random() < DEMAND[category];
        for (; seat < groupEnd; seat++) if (isSold) owners.set(seat, SOLD);
      }
    }
  };

  /** Free neighbouring seats for one group, or none if the first seat is taken. */
  const chooseGroup = (): number[] => {
    const row = rows[Math.floor(random() * rows.length)]!;
    // Popular rows are accepted more often, so they fill up sooner.
    if (random() > DEMAND[row.category]) return [];

    const seats: number[] = [];
    const first = row.firstSeat + Math.floor(random() * row.seatCount);
    const end = Math.min(first + groupSize(), row.firstSeat + row.seatCount);
    for (let seat = first; seat < end && !owners.has(seat); seat++) seats.push(seat);
    return seats;
  };

  const nextBuyer = () => {
    const seats = chooseGroup();
    if (seats.length > 0) {
      for (const seat of seats) owners.set(seat, SOLD);
      tellOthers(null, { taken: seats });

      if (random() < 0.25) {
        setTimeout(() => {
          for (const seat of seats) owners.delete(seat);
          tellOthers(null, { freed: seats });
        }, CHANGE_OF_MIND_MS);
      }
    }
    setTimeout(nextBuyer, 200 + random() * 600);
  };

  for (const seat of saved?.sold ?? []) owners.set(seat, SOLD);
  for (const { id, seats, expiresAt, tickets } of saved?.sessions ?? []) {
    waitForReturn(openSession(id, createHoldStore({ seats, expiresAt }), tickets));
  }

  return {
    /** Returns the function that handles messages from this connection. */
    connect,

    /** Sells some seats and starts a steady stream of simulated buyers. */
    openDoors() {
      if (!saved) sellEarlySeats();
      nextBuyer();
    },

    save(): SavedServer {
      return {
        sold: [...owners].filter(([, owner]) => owner === SOLD).map(([seat]) => seat),
        sessions: [...sessions.values()]
          .map(({ id, holds, tickets }) => {
            const { seats, expiresAt } = holds.getSnapshot();
            return { id, seats, expiresAt, tickets };
          })
          .filter(({ seats, tickets }) => seats.length > 0 || tickets.length > 0),
      };
    },
  };
}
