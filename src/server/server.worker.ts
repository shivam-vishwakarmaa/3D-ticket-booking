import { findConcert } from '../concerts/concerts';
import { createSeatLayout } from '../venue/seatLayout';
import type { ClientMessage, ServerMessage } from './protocol';
import { createSeatServer } from './seatServer';
import { createStorage } from './storage';

/** Makes the server feel as far away as a real one. */
const LATENCY_MS = 200;
/** Seats change all the time, so save now and then instead of every time. */
const SAVE_EVERY_MS = 500;

interface Port {
  postMessage(message: ServerMessage): void;
  onmessage: ((event: MessageEvent<ClientMessage>) => void) | null;
}

const concert = findConcert(self.name);
if (!concert) throw new Error(`There is no concert called "${self.name}"`);
const { venue } = concert;
const storage = createStorage(concert.id);

const starting = storage.load().then((saved) => {
  const server = createSeatServer({
    rows: createSeatLayout(venue).rows,
    prices: venue.prices,
    saved,
  });
  server.openDoors();
  setInterval(() => storage.save(server.save()), SAVE_EVERY_MS);
  return server;
});

async function serve(port: Port) {
  // Tabs can connect before the saved seats are loaded, so keep what they say.
  const early: ClientMessage[] = [];
  port.onmessage = ({ data }) => early.push(data);

  const server = await starting;
  const receive = server.connect((message) => {
    // Nobody should hear that a ticket is bought or cancelled before that is
    // safely stored.
    if (message.type === 'reply') {
      storage.save(server.save()).then(() => port.postMessage(message));
    } else {
      port.postMessage(message);
    }
  });

  const handle = (message: ClientMessage) => {
    // A tab says goodbye as it closes, so there is no time to wait.
    if (message.type === 'goodbye') {
      receive(message);
      storage.save(server.save());
    } else {
      setTimeout(() => receive(message), LATENCY_MS);
    }
  };
  early.forEach(handle);
  port.onmessage = ({ data }) => handle(data);
}

const scope = self as unknown as Port & {
  onconnect?: ((event: MessageEvent) => void) | null;
};

if ('onconnect' in scope) {
  // A shared worker: every tab connects to this same server.
  scope.onconnect = ({ ports }) => serve(ports[0] as unknown as Port);
} else {
  // A normal worker, for browsers without shared workers: one tab only.
  serve(scope);
}
