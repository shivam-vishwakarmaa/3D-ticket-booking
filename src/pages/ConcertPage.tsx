import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { BookingState } from '../booking/bookingStore';
import { MAX_HELD_SEATS } from '../booking/holdStore';
import { useBooking } from '../booking/useBooking';
import { ChaosPanel } from '../components/ChaosPanel';
import { Checkout, type ShownBooking } from '../components/Checkout';
import { Comparison } from '../components/Comparison';
import { HeldSeats } from '../components/HeldSeats';
import type { SeatStatus } from '../components/HoldButton';
import { PriceGuide } from '../components/PriceGuide';
import { SceneBoundary } from '../components/SceneBoundary';
import { SeatBrowser } from '../components/SeatBrowser';
import { SeatFinder } from '../components/SeatFinder';
import { SeatPanel } from '../components/SeatPanel';
import type { Concert } from '../concerts/concerts';
import { useFocus, VIEW_PANEL_ID } from '../useFocus';
import type { PriceCategoryId } from '../venue/priceCategories';
import { createSeatLayout } from '../venue/seatLayout';
import { seatName } from '../venue/seatQueries';
import { ARENA, goBack, pickSeat, type View } from '../view';

// Three.js is large, so the page text appears first and the 3D code loads after it.
const VenueScene = lazy(() => import('../scene/VenueScene'));

interface ConcertPageProps {
  concert: Concert;
  /** A seat to sit in straight away, if the address names one. */
  startSeat: number | null;
  isChaosOpen: boolean;
}

/** Everything about choosing and booking seats for one concert. */
export function ConcertPage({ concert, startSeat, isChaosOpen }: ConcertPageProps) {
  const { venue } = concert;
  const layout = useMemo(() => createSeatLayout(venue), [venue]);
  const [view, setView] = useState<View>(() =>
    // The address can name a seat that this venue does not have.
    startSeat !== null && startSeat < layout.count ? { type: 'seat', seat: startSeat } : ARENA,
  );
  const [highlighted, setHighlighted] = useState<PriceCategoryId | null>(null);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [lastSeat, setLastSeat] = useState<number | null>(null);
  /** The booking shown in the checkout, or null for a new one. */
  const [shownBooking, setShownBooking] = useState<ShownBooking | null>(null);
  const finder = useRef<HTMLDialogElement>(null);
  const checkout = useRef<HTMLDialogElement>(null);
  const booking = useBooking();
  const rescueFocus = useFocus(view);

  const pick = (seat: number) => {
    setLastSeat(seat);
    setView((current) => pickSeat(current, seat));
  };
  const back = () => setView(goBack);
  const openCheckout = (booking: ShownBooking | null) => {
    setShownBooking(booking);
    checkout.current?.showModal();
  };
  const yourSeats = useMemo(
    () => [...booking.seats, ...booking.tickets.flatMap(({ seats }) => seats)],
    [booking.seats, booking.tickets],
  );
  const isInArena = view.type === 'arena' || view.type === 'choosing';

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      // An open dialog uses this key to close itself.
      const isInDialog = document.querySelector('dialog[open]') !== null;
      if (event.key === 'Escape' && !isInDialog) setView(goBack);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <main className="app-main">
      <div className="scene">
        <SceneBoundary>
          <Suspense fallback={<p className="scene-loading">Loading the arena…</p>}>
            <VenueScene
              venue={venue}
              poster={concert.poster}
              layout={layout}
              view={view}
              yourSeats={yourSeats}
              takenSeats={booking.taken}
              // Faded seats would spoil the view from a seat.
              highlighted={isInArena ? highlighted : null}
              onPickSeat={pick}
            />
          </Suspense>
        </SceneBoundary>
        {/* Shown while the scene has the focus. Its label says the same. */}
        <p className="key-hint" aria-hidden="true">
          Arrow keys turn the view. Plus and minus zoom.
        </p>
      </div>

      {view.type === 'arena' && (
        <section
          id={VIEW_PANEL_ID}
          className="intro"
          tabIndex={-1}
          aria-labelledby="view-title"
        >
          <div>
            <h1 id="view-title">See the view before you book the seat.</h1>
            <p>Click any seat to sit in it. Drag to turn the arena, scroll or pinch to zoom.</p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="button"
              onClick={() => finder.current?.showModal()}
            >
              Find the best seats
            </button>
            <button
              type="button"
              className="button button-quiet"
              onClick={() => setIsBrowsing(true)}
            >
              Browse by section
            </button>
          </div>
        </section>
      )}
      {view.type === 'choosing' && (
        <section
          id={VIEW_PANEL_ID}
          className="intro"
          tabIndex={-1}
          aria-labelledby="view-title"
          aria-describedby="view-details"
        >
          <div>
            <h1 id="view-title">Choose a second seat</h1>
            <p id="view-details">
              Click any seat to compare it with {seatName(layout, view.first)}.
            </p>
          </div>
          <div className="actions">
            <button type="button" className="button" onClick={() => setIsBrowsing(true)}>
              Browse by section
            </button>
            <button type="button" className="button button-quiet" onClick={back}>
              Cancel
            </button>
          </div>
        </section>
      )}
      {view.type === 'seat' && (
        <SeatPanel
          layout={layout}
          prices={venue.prices}
          seat={view.seat}
          status={seatStatus(booking, view.seat)}
          onCompare={() => setView({ type: 'choosing', first: view.seat })}
          onLeave={back}
        />
      )}
      {view.type === 'comparison' && (
        <Comparison
          layout={layout}
          prices={venue.prices}
          seats={view.seats}
          statusOf={(seat) => seatStatus(booking, seat)}
          onSit={pick}
          onClose={back}
        />
      )}

      <SeatFinder dialog={finder} layout={layout} prices={venue.prices} onViewSeat={pick} />
      <Checkout
        dialog={checkout}
        concert={concert}
        layout={layout}
        shown={shownBooking}
        onBook={(requestId) => setShownBooking({ requestId })}
        onClose={rescueFocus}
      />
      {isBrowsing && (
        <SeatBrowser
          venue={venue}
          layout={layout}
          yourSeats={yourSeats}
          startSeat={lastSeat}
          onPick={pick}
          onClose={() => setIsBrowsing(false)}
        />
      )}
      {isChaosOpen && <ChaosPanel layout={layout} />}

      <div className="dock">
        {isInArena && (
          <PriceGuide
            prices={venue.prices}
            takenCount={booking.isConnected ? booking.taken.size : null}
            highlighted={highlighted}
            onHighlight={setHighlighted}
          />
        )}
        <HeldSeats
          layout={layout}
          prices={venue.prices}
          onViewSeat={pick}
          // While a booking is being confirmed, go back to that one.
          onCheckout={() => openCheckout(booking.isBooking ? shownBooking : null)}
          onShowTicket={(ticketId) => openCheckout({ ticketId })}
        />
      </div>
    </main>
  );
}

function seatStatus(state: BookingState, seat: number): SeatStatus {
  const { isConnected, taken, seats, isBooking, tickets } = state;
  if (tickets.some((ticket) => ticket.seats.includes(seat))) return 'booked';
  if (isBooking) return 'booking';
  // Checked first, so a seat stays yours on screen until the server says no.
  if (seats.includes(seat)) return 'held';
  if (!isConnected) return 'connecting';
  if (taken.has(seat)) return 'taken';
  return seats.length >= MAX_HELD_SEATS ? 'limit-reached' : 'free';
}
