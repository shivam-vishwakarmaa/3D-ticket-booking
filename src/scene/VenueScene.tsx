import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { PriceCategoryId } from '../venue/priceCategories';
import { nearestSeat } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import type { View } from '../view';
import { CameraRig } from './CameraRig';
import { STAGE } from './dimensions';
import { Ground } from './Ground';
import { HeldSeatMarkers } from './HeldSeatMarkers';
import { Seats } from './Seats';
import { SplitView } from './SplitView';
import { Stage } from './Stage';
import { Stand } from './Stand';

const LOOK_AT = new Vector3(0, 4, -8);
const CAMERA_START = new Vector3(70, 92, 128);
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
  layout: SeatLayout;
  view: View;
  heldSeats: readonly number[];
  takenSeats: ReadonlySet<number>;
  highlighted: PriceCategoryId | null;
  onPickSeat: (seat: number) => void;
}

export default function VenueScene({
  venue,
  layout,
  view,
  heldSeats,
  takenSeats,
  highlighted,
  onPickSeat,
}: VenueSceneProps) {
  const selectedSeat = view.type === 'seat' ? view.seat : null;
  const isComparing = view.type === 'comparison';

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    // The nearest object is reported first. Stop there, so that a click cannot
    // reach a seat hidden behind a wall.
    event.stopPropagation();
    // Clicks are worked out from the arena camera, which a comparison hides.
    if (isComparing || event.delta > CLICK_TOLERANCE) return;

    // Seats are tiny from far away, so a click between two rows picks the
    // closest seat instead of doing nothing.
    const seat = event.instanceId ?? nearestSeat(layout, event.point, SEAT_REACH);
    if (seat !== null) onPickSeat(seat);
  };

  return (
    <Canvas
      // Draw a frame only when something changes, so an idle page costs no battery.
      frameloop="demand"
      // Very dense phone screens would otherwise draw up to nine times the pixels.
      dpr={[1, 2]}
      camera={{ position: CAMERA_START, fov: 45, near: 0.1, far: 1000 }}
      onCreated={({ camera, size }) => {
        if (size.width < size.height) {
          camera.position.sub(LOOK_AT).multiplyScalar(PORTRAIT_PULL_BACK).add(LOOK_AT);
        }
      }}
      role="img"
      aria-label={`3D view of ${venue.name}: ${layout.count} seats in curved stands around an oval floor, with the stage at the far end`}
    >
      <color attach="background" args={['#10131c']} />
      <fog attach="fog" args={['#10131c', 260, 560]} />

      <hemisphereLight args={['#aebcff', '#2a2433', 1.6]} />
      <directionalLight position={[40, 70, 50]} intensity={1.2} />
      <pointLight
        position={[0, STAGE.rigHeight - 3, STAGE.z + 4]}
        color="#ffcf8a"
        intensity={1400}
        distance={90}
      />

      <group onClick={handleClick}>
        <Ground floor={venue.floor} />
        <Stage />
        {venue.stands.map((stand) => (
          <Stand key={stand.id} floor={venue.floor} stand={stand} />
        ))}
        <Seats
          layout={layout}
          selectedSeat={selectedSeat}
          heldSeats={heldSeats}
          takenSeats={takenSeats}
          highlighted={highlighted}
        />
      </group>
      {/* Hidden from a seat, where they would block the view. */}
      {view.type === 'arena' && <HeldSeatMarkers layout={layout} seats={heldSeats} />}
      {view.type === 'choosing' && <HeldSeatMarkers layout={layout} seats={[view.first]} />}

      <CameraRig
        layout={layout}
        selectedSeat={selectedSeat}
        lookAt={LOOK_AT}
        isPaused={isComparing}
      />
      {isComparing && <SplitView layout={layout} seats={view.seats} />}
    </Canvas>
  );
}
