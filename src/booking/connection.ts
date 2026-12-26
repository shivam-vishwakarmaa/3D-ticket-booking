import type { ClientMessage, ServerMessage } from '../server/protocol';

export interface Connection {
  send(message: ClientMessage): void;
  onMessage(listener: (message: ServerMessage) => void): void;
}

/**
 * Starts the pretend seat server, or joins it if another tab already has.
 * Replacing this one function is enough to talk to a real server instead.
 */
export function connectToServer(): Connection {
  const port = openPort();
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
function openPort(): MessagePort | Worker {
  if ('SharedWorker' in window) {
    return new SharedWorker(new URL('../server/server.worker.ts', import.meta.url), {
      type: 'module',
      name: 'seat-server',
    }).port;
  }
  return new Worker(new URL('../server/server.worker.ts', import.meta.url), { type: 'module' });
}
