import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, PerspectiveCamera } from 'three';
import type { SeatLayout } from '../venue/types';
import {
  type Gaze,
  gazeRotation,
  SEATED_FOV,
  seatedPose,
  turnHead,
  turnHeadByKey,
} from './cameraPoses';
import { useDrag } from './useDrag';
import { useSceneKeys } from './useSceneKeys';

/** Must match the width in global.css where the layout changes. */
const STACKED = '(max-width: 48rem)';
/**
 * On a phone, each seat's details cover the top of its view. Moving the picture
 * down by this share of the height keeps the stage in sight below them.
 */
const STACKED_SHIFT = 0.17;

interface SplitViewProps {
  layout: SeatLayout;
  seats: readonly [number, number];
}

/**
 * Shows the view from two seats at once. There is still only one scene and one
 * canvas: it is drawn twice per frame, each time with a different camera and
 * into a different half.
 */
export function SplitView({ layout, seats }: SplitViewProps) {
  const invalidate = useThree((state) => state.invalidate);
  const canvasHeight = useThree((state) => state.size.height);
  /** Shared, so both people look the same way and the views stay comparable. */
  const turn = useRef<Gaze>({ yaw: 0, pitch: 0 });

  const views = useMemo(
    () =>
      seats.map((seat) => {
        const { pose, gaze } = seatedPose(layout, seat);
        const camera = new PerspectiveCamera(SEATED_FOV, 1, 0.1, 1000);
        camera.position.copy(pose.position);
        return { camera, gaze };
      }),
    [layout, seats],
  );

  useEffect(() => {
    turn.current = { yaw: 0, pitch: 0 };
    invalidate();
    // Draw the arena again once the comparison closes.
    return () => invalidate();
  }, [views, invalidate]);

  useDrag((dx, dy) => {
    const viewHeight = isStacked() ? canvasHeight / 2 : canvasHeight;
    turn.current = turnHead(turn.current, dx, dy, MathUtils.degToRad(SEATED_FOV) / viewHeight);
    invalidate();
  });

  useSceneKeys((key) => {
    turn.current = turnHeadByKey(turn.current, key);
    invalidate();
  });

  // The priority of 1 tells React Three Fiber to leave the drawing to us.
  useFrame(({ gl, scene, size }) => {
    const stacked = isStacked();
    const width = stacked ? size.width : size.width / 2;
    const height = stacked ? size.height / 2 : size.height;

    // Without the scissor, clearing the second half would wipe the first.
    gl.setScissorTest(true);
    views.forEach(({ camera, gaze }, index) => {
      const x = stacked ? 0 : index * width;
      // WebGL measures from the bottom, so the first view goes on top.
      const y = stacked ? (1 - index) * height : 0;
      gl.setViewport(x, y, width, height);
      gl.setScissor(x, y, width, height);

      const shift = stacked ? height * STACKED_SHIFT : 0;
      camera.setViewOffset(width, height, 0, -shift, width, height);
      camera.quaternion.copy(gazeRotation(gaze, turn.current));
      gl.render(scene, camera);
    });
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
  }, 1);

  return null;
}

function isStacked() {
  return window.matchMedia(STACKED).matches;
}
