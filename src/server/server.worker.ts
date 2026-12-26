import { createSeatLayout } from '../venue/seatLayout';
import { findVenue } from '../venue/venues';
import type { ClientMessage, ServerMessage } from './protocol';
import { createSeatServer } from './seatServer';

/** Makes the server feel as far away as a real one. */
const LATENCY_MS = 200;

interface Port {
  postMessage(message: ServerMessage): void;
  onmessage: ((event: MessageEvent<ClientMessage>) => void) | null;
}

const venue = findVenue(self.name);
const server = createSeatServer({ rows: createSeatLayout(venue).rows, prices: venue.prices });
server.openDoors();

function serve(port: Port) {
  const receive = server.connect((message) => port.postMessage(message));
  port.onmessage = ({ data }) => {
    // A tab says goodbye as it closes, so there is no time to wait.
    if (data.type === 'goodbye') receive(data);
    else setTimeout(() => receive(data), LATENCY_MS);
  };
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
