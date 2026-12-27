import type { ClientMessage, ServerMessage } from '../server/protocol';

export interface Connection {
  send(message: ClientMessage): void;
  onMessage(listener: (message: ServerMessage) => void): void;
}

/**
 * Starts the pretend seat server, or joins it if another tab already has.
 * A connection to a real server would go here. The README lists what else
 * that would need.
 */
export function connectToServer(concertId: string): Connection {
  const port = openPort(concertId);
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
// The worker reads its own name to know which concert it is for. Workers with
// different names are separate, so each concert gets its own server.
function openPort(concertId: string): MessagePort | Worker {
  if ('SharedWorker' in window) {
    return new SharedWorker(new URL('../server/server.worker.ts', import.meta.url), {
      type: 'module',
      name: concertId,
    }).port;
  }
  return new Worker(new URL('../server/server.worker.ts', import.meta.url), {
    type: 'module',
    name: concertId,
  });
}
