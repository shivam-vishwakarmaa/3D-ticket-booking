import type { ClientMessage, ServerMessage } from '../server/protocol';

export interface Connection {
  send(message: ClientMessage): void;
  onMessage(listener: (message: ServerMessage) => void): void;
}

/**
 * Starts the pretend seat server, or joins it if another tab already has.
 * Replacing this one function is enough to talk to a real server instead.
 */
export function connectToServer(venueId: string): Connection {
  const port = openPort(venueId);
  const send = (message: ClientMessage) => port.postMessage(message);

  // Give up held seats when the tab closes, instead of blocking them.
  window.addEventListener('pagehide', () => send({ type: 'goodbye' }));
  // The Back button can bring a closed page back to life with old seat data.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload();
  });

  return {
    send,
    onMessage(listener) {
      port.onmessage = (event: MessageEvent<ServerMessage>) => listener(event.data);
    },
  };
}

// Vite only bundles a worker when it sees this exact way of writing it, which
// is why the address appears twice.
// The worker reads its own name to know which venue it is for. Workers with
// different names are separate, so each venue gets its own server.
function openPort(venueId: string): MessagePort | Worker {
  if ('SharedWorker' in window) {
    return new SharedWorker(new URL('../server/server.worker.ts', import.meta.url), {
      type: 'module',
      name: venueId,
    }).port;
  }
  return new Worker(new URL('../server/server.worker.ts', import.meta.url), {
    type: 'module',
    name: venueId,
  });
}
