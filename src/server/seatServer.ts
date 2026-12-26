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

interface Client {
  send: (message: ServerMessage) => void;
  holds: HoldStore;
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

interface SeatServerOptions {
  rows: readonly SeatRow[];
  prices: VenueConfig['prices'];
  /** Replaced in tests, so that they always see the same buyers. */
  random?: () => number;
}

/**
 * Decides who has each seat. There is one server for every open tab, and it
 * handles one message at a time, so two people can never both get a seat.
 */
export function createSeatServer({ rows, prices, random = Math.random }: SeatServerOptions) {
  const owners = new Map<number, Client | typeof SOLD>();
  const clients = new Set<Client>();

  const holdsOf = ({ holds, revision }: Client): ConfirmedHolds => {
    const { seats, expiresAt } = holds.getSnapshot();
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

  const tellOthers = (client: Client | null, changes: SeatChanges) => {
    for (const other of clients) if (other !== client) tell(other, changes);
  };

  /** Keeps `owners` in step with one person's holds, whatever changed them. */
  const watchHolds = (client: Client) => {
    let before: readonly number[] = [];
    client.holds.subscribe(() => {
      const { seats: after, timedOut } = client.holds.getSnapshot();
      const taken = after.filter((seat) => !before.includes(seat));
      // A booked seat also leaves the holds, but it belongs to nobody else.
      const freed = before.filter(
        (seat) => !after.includes(seat) && owners.get(seat) === client,
      );
      before = after;
      client.revision++;

      for (const seat of taken) owners.set(seat, client);
      for (const seat of freed) owners.delete(seat);
      if (taken.length + freed.length > 0) tellOthers(client, { taken, freed });
      // Other changes were asked for, so the reply already covers them.
      if (timedOut) tell(client, {});
    });
  };
  const tryToHold = (client: Client, seat: number): boolean => {
    const owner = owners.get(seat);
    // The seat may only look taken because its owner's timer is running late.
    if (owner && owner !== SOLD) owner.holds.releaseIfExpired();

    const isTaken = owners.has(seat) && owners.get(seat) !== client;
    return !isTaken && client.holds.hold(seat);
  };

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
    client.holds.releaseIfExpired();
    const { seats: held } = client.holds.getSnapshot();
    const isSame = held.length === seats.length && seats.every((seat) => held.includes(seat));
    if (!isSame || seats.length === 0) return null;

    for (const seat of seats) owners.set(seat, SOLD);
    client.holds.clear();
    // To everyone else these seats were already taken.
    tell(client, { taken: seats });
    const total = seats.reduce((sum, seat) => sum + priceOf(seat), 0);
    return { id: createTicketId(), name, seats, total };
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
        client.lastReply = { requestId, ok: tryToHold(client, request.seat) };
      } else {
        client.holds.release(request.seat);
        client.lastReply = { requestId, ok: true };
      }
    }
    client.send({ type: 'reply', ...client.lastReply!, yours: holdsOf(client) });
  };

  const join = (send: Client['send']): Client => {
    const client = { send, holds: createHoldStore(), version: 0, revision: 0, lastReply: null };
    watchHolds(client);
    clients.add(client);
    return client;
  };

  const connect = (send: Client['send']) => {
    let client: Client | null = null;

    return (message: ClientMessage) => {
      if (message.type === 'sync') {
        client ??= join(send);
        client.holds.releaseIfExpired();
        const taken = [...owners].filter(([, owner]) => owner !== client).map(([seat]) => seat);
        send({ type: 'snapshot', version: client.version, taken, yours: holdsOf(client) });
        return;
      }
      if (!client) return;

      if (message.type === 'goodbye') {
        clients.delete(client);
        for (const seat of client.holds.getSnapshot().seats) client.holds.release(seat);
        client = null;
        return;
      }
      handleRequest(client, message);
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

  return {
    /** Returns the function that handles messages from this connection. */
    connect,

    /** Sells some seats and starts a steady stream of simulated buyers. */
    openDoors() {
      sellEarlySeats();
      nextBuyer();
    },
  };
}
