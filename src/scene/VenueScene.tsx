import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { useMemo } from 'react';
import type { PosterDesign } from '../concerts/poster';
import type { PriceCategoryId } from '../venue/priceCategories';
import { nearestSeat, seatName } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import type { View } from '../view';
import { AdaptiveResolution } from './AdaptiveResolution';
import { CameraRig } from './CameraRig';
import { orbitFor } from './cameraPoses';
import { STAGE } from './dimensions';
import { Ground } from './Ground';
import { SeatMarkers } from './SeatMarkers';
import { clickedSeat } from './seatMeshes';
import { Seats } from './Seats';
import { SplitView } from './SplitView';
import { Stage } from './Stage';
import { Stand } from './Stand';

/** Tall, narrow screens see less from side to side, so start further back. */
const PORTRAIT_PULL_BACK = 1.5;
/** A press that moves further than this many pixels is a drag, not a click. */
const CLICK_TOLERANCE = 6;
/**
 * A click this close to a seat, in metres, still counts as choosing it. That
 * covers the walkways, which are easy to hit by accident with a finger.
 */
const SEAT_REACH = 2.5;

interface VenueSceneProps {
  venue: VenueConfig;
  /** Shown on the screens beside the stage. */
  poster: PosterDesign;
  layout: SeatLayout;
  view: View;
  yourSeats: readonly number[];
  takenSeats: ReadonlySet<number>;
  highlighted: PriceCategoryId | null;
  onPickSeat: (seat: number) => void;
}

export default function VenueScene({
  venue,
  poster,
  layout,
  view,
  yourSeats,
  takenSeats,
  highlighted,
  onPickSeat,
}: VenueSceneProps) {
  const selectedSeat = view.type === 'seat' ? view.seat : null;
  const isComparing = view.type === 'comparison';
  const orbit = useMemo(() => orbitFor(venue), [venue]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    // The nearest object is reported first. Stop there, so that a click cannot
    // reach a seat hidden behind a wall.
    event.stopPropagation();
    // Clicks are worked out from the arena camera, which a comparison hides.
    if (isComparing || event.delta > CLICK_TOLERANCE) return;

    // Seats are tiny from far away, so a click between two rows picks the
    // closest seat instead of doing nothing.
    const seat =
      clickedSeat(event.object, event.instanceId) ??
      nearestSeat(layout, event.point, SEAT_REACH);
    if (seat !== null) onPickSeat(seat);
  };

  return (
    <Canvas
      // Draw a frame only when something changes, so an idle page costs no battery.
      frameloop="demand"
      camera={{ position: orbit.start, fov: 45, near: 0.1, far: 1500 }}
      onCreated={({ camera, size }) => {
        if (size.width < size.height) {
          const { position } = camera;
          position.sub(orbit.centre).multiplyScalar(PORTRAIT_PULL_BACK).add(orbit.centre);
        }
      }}
      // An application receives the arrow keys. A screen reader would otherwise
      // use them to read the page.
      role="application"
      tabIndex={0}
      aria-roledescription="3D view"
      aria-label={`3D view of ${describeView(view, venue, layout)}. Arrow keys turn it, and plus and minus zoom.`}
    >
      <AdaptiveResolution />
      <color attach="background" args={['#10131c']} />
      <fog attach="fog" args={['#10131c', 260 * orbit.scale, 560 * orbit.scale]} />

      <hemisphereLight args={['#aebcff', '#2a2433', 1.6]} />
      <directionalLight position={[40, 70, 50]} intensity={1.2} />
      <pointLight
        position={[0, STAGE.rigHeight - 3, venue.stageZ + 4]}
        color="#ffcf8a"
        intensity={1400}
        distance={90}
      />

      <group onClick={handleClick}>
        <Ground floor={venue.floor} />
        <Stage z={venue.stageZ} poster={poster} />
        {venue.stands.map((stand) => (
          <Stand key={stand.id} floor={venue.floor} stand={stand} />
        ))}
        <Seats
          layout={layout}
          selectedSeat={selectedSeat}
          yourSeats={yourSeats}
          takenSeats={takenSeats}
          highlighted={highlighted}
        />
      </group>
      {/* Hidden from a seat, where they would block the view. */}
      {view.type === 'arena' && <SeatMarkers layout={layout} seats={yourSeats} />}
      {view.type === 'choosing' && <SeatMarkers layout={layout} seats={[view.first]} />}

      <CameraRig
        layout={layout}
        selectedSeat={selectedSeat}
        orbit={orbit}
        isPaused={isComparing}
      />
      {isComparing && <SplitView layout={layout} seats={view.seats} />}
    </Canvas>
  );
}

function describeView(view: View, venue: VenueConfig, layout: SeatLayout): string {
  switch (view.type) {
    case 'seat':
      return `the stage from ${seatName(layout, view.seat)}`;
    case 'comparison':
      return `the stage from ${view.seats.map((seat) => seatName(layout, seat)).join(' and ')}`;
    default:
      return `${venue.name}, with the stage at one end and curved stands facing it`;
  }
}
