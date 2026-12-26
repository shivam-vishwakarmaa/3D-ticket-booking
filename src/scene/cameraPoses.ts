import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { seatPosition } from '../venue/seatQueries';
import type { SeatLayout } from '../venue/types';
import { STAGE } from './dimensions';

/** Where the camera is, where it points and how wide it sees. */
export interface Pose {
  position: Vector3;
  rotation: Quaternion;
  fov: number;
}

/** The direction someone is looking, in radians. */
export interface Gaze {
  yaw: number;
  pitch: number;
}

/** Eye level of a seated adult. */
const EYE_HEIGHT = 1.2;
export const SEATED_FOV = 60;
const MAX_TURN = MathUtils.degToRad(110);
const MAX_LOOK_DOWN = MathUtils.degToRad(-55);
const MAX_LOOK_UP = MathUtils.degToRad(70);
const PERFORMER = new Vector3(0, STAGE.height + 2.5, STAGE.z);

const UP = new Vector3(0, 1, 0);

const STRAIGHT_AHEAD: Gaze = { yaw: 0, pitch: 0 };

/** `turn` is how far the head has moved away from `gaze`. */
export function gazeRotation(gaze: Gaze, turn: Gaze = STRAIGHT_AHEAD): Quaternion {
  // Turn first and then tilt, as a neck does, so the horizon stays level.
  const euler = new Euler(gaze.pitch + turn.pitch, gaze.yaw + turn.yaw, 0, 'YXZ');
  return new Quaternion().setFromEuler(euler);
}

/** Turns the head after a drag, but no further than a neck can. */
export function turnHead(turn: Gaze, dx: number, dy: number, radiansPerPixel: number): Gaze {
  return {
    yaw: MathUtils.clamp(turn.yaw + dx * radiansPerPixel, -MAX_TURN, MAX_TURN),
    pitch: MathUtils.clamp(turn.pitch + dy * radiansPerPixel, MAX_LOOK_DOWN, MAX_LOOK_UP),
  };
}

/** Sitting in a seat and looking at the performer. */
export function seatedPose(layout: SeatLayout, seat: number): { pose: Pose; gaze: Gaze } {
  const { x, y, z } = seatPosition(layout, seat);
  const position = new Vector3(x, y + EYE_HEIGHT, z);
  const direction = PERFORMER.clone().sub(position);

  const gaze = {
    yaw: Math.atan2(-direction.x, -direction.z),
    pitch: Math.atan2(direction.y, Math.hypot(direction.x, direction.z)),
  };
  return { pose: { position, rotation: gazeRotation(gaze), fov: SEATED_FOV }, gaze };
}

/**
 * The point that bends the flight path. A straight line to a lower seat would
 * pass through the upper stand, so fly in over the arena floor and drop down.
 */
export function approachPoint(layout: SeatLayout, seat: number): Vector3 {
  const { x, y, z } = seatPosition(layout, seat);
  const yaw = layout.yaws[seat]!;
  const inward = new Vector3(0, 0, -1).applyAxisAngle(UP, yaw);
  return new Vector3(x, y + 22, z).addScaledVector(inward, 14);
}

/** Between two seats, rise in proportion to the distance. */
export function hopPoint(from: Vector3, to: Vector3): Vector3 {
  const rise = Math.min(15, from.distanceTo(to) * 0.25);
  return from.clone().lerp(to, 0.5).addScaledVector(UP, rise);
}
