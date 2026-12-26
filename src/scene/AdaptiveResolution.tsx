import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Quaternion, Vector3 } from 'three';
import { createQualityJudge } from './resolution';

/** Very dense phone screens would otherwise draw up to nine times the pixels. */
const HIGHEST_RATIO = 2;
/** How long the camera must be still before the picture gets sharp again. */
const STILL_MS = 180;

/**
 * Draws fewer pixels while the camera moves, if the device needs it, and a sharp
 * picture once it stops. The eye forgives a soft moving picture, but not a
 * stuttering one.
 */
export function AdaptiveResolution() {
  const setDpr = useThree((state) => state.setDpr);
  const judge = useRef(createQualityJudge());
  const last = useRef({ time: 0, position: new Vector3(), rotation: new Quaternion() });
  const sharpen = useRef<ReturnType<typeof setTimeout>>(undefined);

  useFrame(({ camera }) => {
    const { time, position, rotation } = last.current;
    // Frames are also drawn when a seat is sold. Those should stay sharp.
    if (position.equals(camera.position) && rotation.equals(camera.quaternion)) return;
    position.copy(camera.position);
    rotation.copy(camera.quaternion);

    const now = performance.now();
    const gap = now - time;
    last.current.time = now;
    judge.current.addFrame(gap);

    const full = Math.min(window.devicePixelRatio, HIGHEST_RATIO);
    setDpr(full * judge.current.getQuality());
    clearTimeout(sharpen.current);
    // On a slow device the next frame of the same movement can take a while.
    sharpen.current = setTimeout(() => setDpr(full), Math.max(STILL_MS, gap * 1.5));
  });

  useEffect(() => () => clearTimeout(sharpen.current), []);
  return null;
}
