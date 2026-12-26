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

const ACTIVE_KEY = 'seatstorm-active-concerts';

/** The concerts where this person holds seats or has tickets. */
export function getActiveConcerts(): string[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(ACTIVE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function setActiveConcert(concertId: string, isActive: boolean) {
  const others = getActiveConcerts().filter((id) => id !== concertId);
  try {
    const active = isActive ? [...others, concertId] : others;
    sessionStorage.setItem(ACTIVE_KEY, JSON.stringify(active));
  } catch {
    // Without storage, a refresh starts over anyway.
  }
}
