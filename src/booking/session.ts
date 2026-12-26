const KEY = 'seatstorm-session';

/**
 * Says which person this tab belongs to. Session storage is kept through a
 * refresh, but each tab has its own, so two tabs are still two people.
 */
export function getSession(): string {
  try {
    const known = sessionStorage.getItem(KEY);
    if (known) return known;
    const created = crypto.randomUUID();
    sessionStorage.setItem(KEY, created);
    return created;
  } catch {
    // Storage can be blocked. Then a refresh simply starts over.
    return crypto.randomUUID();
  }
}
