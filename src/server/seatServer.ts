import { createHoldStore, type HoldStore } from '../booking/holdStore';
import type { PriceCategoryId } from '../venue/priceCategories';
import type { SeatRow } from '../venue/types';
import type { ClientMessage, ServerMessage } from './protocol';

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
}

/** Stands in for all the simulated buyers. */
const PUBLIC = 'public';

interface SeatServerOptions {
  rows: readonly SeatRow[];
  /** Replaced in tests, so that they always see the same buyers. */
  random?: () => number;
}

/**
 * Decides who has each seat. There is one server for every open tab, and it
 * handles one message at a time, so two people can never both get a seat.
 */
export function createSeatServer({ rows, random = Math.random }: SeatServerOptions) {
  const owners = new Map<number, Client | typeof PUBLIC>();
  const clients = new Set<Client>();

  const tellOthers = (
    client: Client | null,
    changes: { taken?: readonly number[]; freed?: readonly number[] },
  ) => {
    const message = { type: 'changes', taken: [], freed: [], ...changes } as const;
    for (const other of clients) if (other !== client) other.send(message);
  };

  const holdsOf = (client: Client) => {
    const { seats, expiresAt } = client.holds.getSnapshot();
    return { seats, expiresAt };
  };

  /** Keeps `owners` in step with one person's holds, whatever changed them. */
  const watchHolds = (client: Client) => {
    let before: readonly number[] = [];
    client.holds.subscribe(() => {
      const { seats: after, timedOut } = client.holds.getSnapshot();
      const taken = after.filter((seat) => !before.includes(seat));
      const freed = before.filter((seat) => !after.includes(seat));
      before = after;

      for (const seat of taken) owners.set(seat, client);
      for (const seat of freed) owners.delete(seat);
      tellOthers(client, { taken, freed });
      if (timedOut) client.send({ type: 'expired' });
    });
  };

  const tryToHold = (client: Client, seat: number): boolean => {
    const owner = owners.get(seat);
    // The seat may only look taken because its owner's timer is running late.
    if (owner && owner !== PUBLIC) owner.holds.releaseIfExpired();

    const isTaken = owners.has(seat) && owners.get(seat) !== client;
    return !isTaken && client.holds.hold(seat);
  };

  const connect = (send: Client['send']) => {
    let client: Client | null = null;

    return (message: ClientMessage) => {
      if (message.type === 'hello') {
        client = { send, holds: createHoldStore() };
        watchHolds(client);
        clients.add(client);
        send({ type: 'snapshot', taken: [...owners.keys()], yours: holdsOf(client) });
        return;
      }
      if (!client) return;

      switch (message.type) {
        case 'hold': {
          const ok = tryToHold(client, message.seat);
          send({ type: 'reply', requestId: message.requestId, ok, yours: holdsOf(client) });
          break;
        }
        case 'release':
          client.holds.release(message.seat);
          send({
            type: 'reply',
            requestId: message.requestId,
            ok: true,
            yours: holdsOf(client),
          });
          break;
        case 'check-expiry':
          client.holds.releaseIfExpired();
          break;
        case 'goodbye':
          clients.delete(client);
          for (const seat of client.holds.getSnapshot().seats) client.holds.release(seat);
          client = null;
          break;
      }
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
        for (; seat < groupEnd; seat++) if (isSold) owners.set(seat, PUBLIC);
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
      for (const seat of seats) owners.set(seat, PUBLIC);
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
