/** The messages that travel between a browser tab and the seat server. */

export type ClientMessage =
  | { type: 'hello' }
  | { type: 'goodbye' }
  | { type: 'hold' | 'release'; requestId: number; seat: number }
  /** Sent when the countdown reaches zero, in case the server's timer is late. */
  | { type: 'check-expiry' };

/** The seats a person really holds, according to the server. */
export interface ConfirmedHolds {
  seats: readonly number[];
  expiresAt: number | null;
}

export type ServerMessage =
  /** Everything a tab needs to start. `taken` leaves out the tab's own seats. */
  | { type: 'snapshot'; taken: readonly number[]; yours: ConfirmedHolds }
  /** Seats that other people have just taken or given up. */
  | { type: 'changes'; taken: readonly number[]; freed: readonly number[] }
  | { type: 'reply'; requestId: number; ok: boolean; yours: ConfirmedHolds }
  | { type: 'expired' };
