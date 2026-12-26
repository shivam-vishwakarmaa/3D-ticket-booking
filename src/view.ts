/**
 * What the screen is showing. It is always exactly one of these, so mixed-up
 * states, such as comparing seats while sitting in a third, cannot exist.
 */
export type View =
  | { type: 'arena' }
  | { type: 'seat'; seat: number }
  /** Back in the arena, choosing what to compare the first seat with. */
  | { type: 'choosing'; first: number }
  | { type: 'comparison'; seats: readonly [number, number] };

export const ARENA: View = { type: 'arena' };

/** What happens when a seat is picked, in the arena or from a list. */
export function pickSeat(view: View, seat: number): View {
  if (view.type !== 'choosing') return { type: 'seat', seat };
  // A seat cannot be compared with itself, so keep waiting for another.
  return seat === view.first ? view : { type: 'comparison', seats: [view.first, seat] };
}

/** One step back, for the Back buttons and the Escape key. */
export function goBack(view: View): View {
  return view.type === 'choosing' ? { type: 'seat', seat: view.first } : ARENA;
}
