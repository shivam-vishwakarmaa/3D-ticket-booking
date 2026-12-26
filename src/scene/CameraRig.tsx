import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { type ComponentRef, useEffect, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, QuadraticBezierCurve3, type Vector3 } from 'three';
import type { SeatLayout } from '../venue/types';
import {
  approachPoint,
  type Gaze,
  gazeRotation,
  hopPoint,
  type Pose,
  seatedPose,
} from './cameraPoses';

const FLIGHT_MS = 1800;
const MAX_TURN = MathUtils.degToRad(110);
const MAX_LOOK_DOWN = MathUtils.degToRad(-60);
const MAX_LOOK_UP = MathUtils.degToRad(70);

interface Flight {
  path: QuadraticBezierCurve3;
  from: Pose;
  to: Pose;
  /** Set on the first frame, because the page may have been idle before it. */
  startedAt: number | null;
  onArrive: () => void;
}

interface CameraRigProps {
  layout: SeatLayout;
  selectedSeat: number | null;
  lookAt: Vector3;
}

/**
 * Owns the camera. It is always in one of three modes: orbiting the arena,
 * flying, or seated. Only one of them moves the camera at a time.
 */
export function CameraRig({ layout, selectedSeat, lookAt }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);

  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null);
  const flight = useRef<Flight | null>(null);
  /** The view to return to. Null while orbiting. */
  const overview = useRef<Pose | null>(null);
  const previousSeat = useRef<number | null>(null);
  /** Where a seated person is looking. Null unless seated. */
  const gaze = useRef<{ centre: Gaze; now: Gaze } | null>(null);

  useEffect(() => {
    const lastSeat = previousSeat.current;
    previousSeat.current = selectedSeat;
    if (selectedSeat === lastSeat) return;

    const from: Pose = {
      position: camera.position.clone(),
      rotation: camera.quaternion.clone(),
      fov: camera.fov,
    };
    gaze.current = null;
    if (orbit.current?.enabled) {
      // A drag leaves some spin behind, which would carry on after returning
      // from the seat. Updating without damping uses it all up in one go, and
      // then the camera goes back to where it was.
      orbit.current.enableDamping = false;
      orbit.current.update();
      orbit.current.enableDamping = true;
      orbit.current.enabled = false;
      camera.position.copy(from.position);
      camera.quaternion.copy(from.rotation);
    }

    const fly = (to: Pose, bend: Vector3, onArrive: () => void) => {
      flight.current = {
        path: new QuadraticBezierCurve3(from.position, bend, to.position),
        from,
        to,
        startedAt: null,
        onArrive,
      };
      invalidate();
    };

    if (selectedSeat !== null) {
      overview.current ??= from;
      const { pose, gaze: centre } = seatedPose(layout, selectedSeat);
      const bend =
        lastSeat === null
          ? approachPoint(layout, selectedSeat)
          : hopPoint(from.position, pose.position);
      fly(pose, bend, () => {
        gaze.current = { centre, now: { ...centre } };
      });
    } else if (lastSeat !== null && overview.current) {
      fly(overview.current, approachPoint(layout, lastSeat), () => {
        overview.current = null;
        if (orbit.current) orbit.current.enabled = true;
      });
    }
  }, [selectedSeat, layout, camera, invalidate]);

  useFrame(() => {
    const current = flight.current;
    if (!current) return;

    const now = performance.now();
    current.startedAt ??= now;
    const elapsed = now - current.startedAt;
    const progress = prefersReducedMotion() ? 1 : Math.min(elapsed / FLIGHT_MS, 1);
    const eased = MathUtils.smootherstep(progress, 0, 1);

    current.path.getPoint(eased, camera.position);
    camera.quaternion.slerpQuaternions(current.from.rotation, current.to.rotation, eased);
    camera.fov = MathUtils.lerp(current.from.fov, current.to.fov, eased);
    camera.updateProjectionMatrix();

    if (progress === 1) {
      flight.current = null;
      current.onArrive();
    }
    invalidate();
  });

  useEffect(() => {
    let last: { id: number; x: number; y: number } | null = null;

    const start = (event: PointerEvent) => {
      // Ignore a second finger, so two touches do not fight over the view.
      if (last || !gaze.current) return;
      last = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== last?.id || !gaze.current) return;
      const { centre, now } = gaze.current;
      // Scaled so the point under the finger stays under the finger.
      const radiansPerPixel = MathUtils.degToRad(camera.fov) / canvas.clientHeight;

      now.yaw = MathUtils.clamp(
        now.yaw + (event.clientX - last.x) * radiansPerPixel,
        centre.yaw - MAX_TURN,
        centre.yaw + MAX_TURN,
      );
      now.pitch = MathUtils.clamp(
        now.pitch + (event.clientY - last.y) * radiansPerPixel,
        MAX_LOOK_DOWN,
        MAX_LOOK_UP,
      );
      last = { id: event.pointerId, x: event.clientX, y: event.clientY };
      camera.quaternion.copy(gazeRotation(now));
      invalidate();
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId === last?.id) last = null;
    };

    canvas.addEventListener('pointerdown', start);
    // On the window, so a drag still ends if the pointer leaves the canvas.
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      canvas.removeEventListener('pointerdown', start);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [camera, canvas, invalidate]);

  return (
    <OrbitControls
      ref={orbit}
      target={lookAt}
      enablePan={false}
      minDistance={25}
      maxDistance={280}
      // Stop just above the horizon so the camera never goes underground.
      maxPolarAngle={Math.PI / 2 - 0.05}
    />
  );
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
