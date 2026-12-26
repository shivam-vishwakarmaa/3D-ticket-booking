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
  type Orbit,
  orbitByKey,
  type Pose,
  seatedPose,
  turnHead,
  turnHeadByKey,
} from './cameraPoses';
import { useDrag } from './useDrag';
import { useSceneKeys } from './useSceneKeys';

const FLIGHT_MS = 1800;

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
  orbit: Orbit;
  /** True while something else is on screen, so drags should not orbit. */
  isPaused: boolean;
}

/**
 * Owns the camera. It is always in one of three modes: orbiting the arena,
 * flying, or seated. Only one of them moves the camera at a time.
 */
export function CameraRig({ layout, selectedSeat, orbit: limits, isPaused }: CameraRigProps) {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const canvasHeight = useThree((state) => state.size.height);
  const invalidate = useThree((state) => state.invalidate);

  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null);
  const flight = useRef<Flight | null>(null);
  /** The view to return to. Null while orbiting. */
  const overview = useRef<Pose | null>(null);
  const previousSeat = useRef<number | null>(null);
  /** Where a seated person is looking. Null unless seated. */
  const seated = useRef<{ gaze: Gaze; turn: Gaze } | null>(null);
  const isPausedNow = useRef(isPaused);

  useEffect(() => {
    const lastSeat = previousSeat.current;
    previousSeat.current = selectedSeat;
    if (selectedSeat === lastSeat) return;

    const from: Pose = {
      position: camera.position.clone(),
      rotation: camera.quaternion.clone(),
      fov: camera.fov,
    };
    seated.current = null;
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
      const { pose, gaze } = seatedPose(layout, selectedSeat);
      const bend =
        lastSeat === null
          ? approachPoint(layout, selectedSeat)
          : hopPoint(from.position, pose.position);
      fly(pose, bend, () => {
        seated.current = { gaze, turn: { yaw: 0, pitch: 0 } };
      });
    } else if (lastSeat !== null && overview.current) {
      fly(overview.current, approachPoint(layout, lastSeat), () => {
        overview.current = null;
        if (orbit.current) orbit.current.enabled = !isPausedNow.current;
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

  const lookWith = (move: (turn: Gaze) => Gaze) => {
    if (!seated.current) return;
    seated.current.turn = move(seated.current.turn);
    camera.quaternion.copy(gazeRotation(seated.current.gaze, seated.current.turn));
    invalidate();
  };

  useDrag((dx, dy) => {
    // Scaled so the point under the finger stays under the finger.
    const radiansPerPixel = MathUtils.degToRad(camera.fov) / canvasHeight;
    lookWith((turn) => turnHead(turn, dx, dy, radiansPerPixel));
  });

  useSceneKeys((key) => {
    if (seated.current) lookWith((turn) => turnHeadByKey(turn, key));
    else if (orbit.current?.enabled) {
      orbitByKey(camera.position, limits, key);
      orbit.current.update();
      invalidate();
    }
  });

  useEffect(() => {
    isPausedNow.current = isPaused;
    // Orbiting starts again on arrival if the camera is still on its way.
    if (orbit.current) orbit.current.enabled = !isPaused && overview.current === null;
  }, [isPaused]);

  return (
    <OrbitControls
      ref={orbit}
      target={limits.centre}
      enablePan={false}
      minDistance={limits.minDistance}
      maxDistance={limits.maxDistance}
      maxPolarAngle={limits.maxPolarAngle}
    />
  );
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
