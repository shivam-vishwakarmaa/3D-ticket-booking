import type { SavedServer } from './seatServer';

const DATABASE = 'seatstorm';
const STORE = 'servers';
/** Older data is ignored, so the arena is not sold out from last week. */
const LONGEST_AGE_MS = 12 * 60 * 60 * 1000;

interface SavedRecord {
  savedAt: number;
  server: SavedServer;
}

/** Remembers one concert's seats in the browser's own database. */
export function createStorage(concertId: string) {
  const database = openDatabase();

  return {
    /** Resolves to null if there is nothing useful, or if saving is blocked. */
    async load(): Promise<SavedServer | null> {
      try {
        const store = (await database).transaction(STORE).objectStore(STORE);
        const record = await finish<SavedRecord | undefined>(store.get(concertId));
        const isFresh = record && Date.now() - record.savedAt < LONGEST_AGE_MS;
        return isFresh ? record.server : null;
      } catch {
        return null;
      }
    },

    /** Never fails. Without storage the app still works, but forgets on refresh. */
    async save(server: SavedServer): Promise<void> {
      try {
        const transaction = (await database).transaction(STORE, 'readwrite');
        const record: SavedRecord = { savedAt: Date.now(), server };
        await finish(transaction.objectStore(STORE).put(record, concertId));
      } catch {
        // Private windows can block storage, and disks can be full.
      }
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DATABASE, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  const database = finish(request);
  // Handled where it is used. This only stops a warning before that.
  database.catch(() => {});
  return database;
}

/** IndexedDB is older than promises. */
function finish<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
