/**
 * The messages that travel between a browser tab and the seat server.
 *
 * Any message can be delayed, lost, repeated or overtaken by another, so each
 * one carries enough information for the receiver to notice.
 */

export type ClientMessage =
  /**
   * Asks for a snapshot. The first one also joins the server. After a refresh,
   * the session gives a person their seats and tickets back.
   */
  | { type: 'sync'; session: string }
  | { type: 'goodbye' }
  /** `requestId` goes up with each request, and stays the same on a retry. */
  | { type: 'release'; requestId: number; seat: number }
  /** Holds every one of these seats, or none of them. */
  | { type: 'hold'; requestId: number; seats: readonly number[] }
  /** Books every held seat, or none of them. */
  | { type: 'book'; requestId: number; seats: readonly number[]; name: string }
  /** Gives a ticket back, and puts its seats on sale again. */
  | { type: 'cancel'; requestId: number; ticketId: string };

/** The seats a person really holds, according to the server. */
export interface ConfirmedHolds {
  seats: readonly number[];
  expiresAt: number | null;
  /** Goes up with every change, so an older copy can be recognised. */
  revision: number;
}

export interface Ticket {
  id: string;
  name: string;
  seats: readonly number[];
  /** Worked out by the server, which never trusts a price from the browser. */
  total: number;
}

/** Seats that other people have just taken or given up. */
export interface Changes {
  type: 'changes';
  /** Goes up by one each time, so a missing message leaves a gap. */
  version: number;
  taken: readonly number[];
  freed: readonly number[];
  yours: ConfirmedHolds;
}

export type ServerMessage =
  /** The whole picture after `version`. `taken` leaves out the tab's own seats. */
  | {
      type: 'snapshot';
      version: number;
      taken: readonly number[];
      yours: ConfirmedHolds;
      tickets: readonly Ticket[];
    }
  | Changes
  | {
      type: 'reply';
      requestId: number;
      ok: boolean;
      /** Only for a successful booking. */
      ticket?: Ticket;
      yours: ConfirmedHolds;
    };
