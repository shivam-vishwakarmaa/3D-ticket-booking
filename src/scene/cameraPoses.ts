import { Euler, MathUtils, Quaternion, Spherical, Vector3 } from 'three';
import { seatPosition } from '../venue/seatQueries';
import type { SeatLayout, VenueConfig } from '../venue/types';
import { EYE_HEIGHT } from '../venue/viewScore';
import { STAGE } from './dimensions';
import type { SceneKey } from './useSceneKeys';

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

export const SEATED_FOV = 60;
const MAX_TURN = MathUtils.degToRad(110);
const MAX_LOOK_DOWN = MathUtils.degToRad(-55);
const MAX_LOOK_UP = MathUtils.degToRad(70);
/** Where people look: the head of someone standing on the stage. */
const LOOK_HEIGHT = STAGE.height + 2.5;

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

/** How far one key press turns the view. */
const KEY_TURN = MathUtils.degToRad(5);
const KEY_ZOOM = 0.9;

/** Turns the head after a key press. Looking right means a negative yaw. */
export function turnHeadByKey(turn: Gaze, { right, up }: SceneKey): Gaze {
  return turnHead(turn, -right, up, KEY_TURN);
}

/** How the camera may move around the arena. */
export interface Orbit {
  centre: Vector3;
  start: Vector3;
  minDistance: number;
  maxDistance: number;
  maxPolarAngle: number;
}

/** The size, in metres, that these camera distances were chosen for. */
const REFERENCE_SIZE = 102.7;

/** Backs away from big venues and moves in on small ones. */
export function orbitFor({ floor, stands }: VenueConfig): Orbit & { scale: number } {
  const furthest = Math.max(
    ...stands.map(({ offset, rows, rowDepth }) => offset + rows * rowDepth),
  );
  const scale = (floor.radiusZ + furthest) / REFERENCE_SIZE;
  return {
    scale,
    centre: new Vector3(0, 4, -8 * scale),
    start: new Vector3(70, 92, 128).multiplyScalar(scale),
    minDistance: 25,
    maxDistance: 280 * scale,
    // Stops just above the horizon, so the camera never goes underground.
    maxPolarAngle: Math.PI / 2 - 0.05,
  };
}

/** Moves the camera around the arena after a key press. */
export function orbitByKey(position: Vector3, orbit: Orbit, key: SceneKey) {
  const offset = new Spherical().setFromVector3(position.clone().sub(orbit.centre));
  offset.theta += key.right * KEY_TURN;
  offset.phi = MathUtils.clamp(offset.phi - key.up * KEY_TURN, 0.01, orbit.maxPolarAngle);
  offset.radius = MathUtils.clamp(
    offset.radius * KEY_ZOOM ** key.closer,
    orbit.minDistance,
    orbit.maxDistance,
  );
  position.setFromSpherical(offset).add(orbit.centre);
}

/** Sitting in a seat and looking at the performer. */
export function seatedPose(layout: SeatLayout, seat: number): { pose: Pose; gaze: Gaze } {
  const { x, y, z } = seatPosition(layout, seat);
  const position = new Vector3(x, y + EYE_HEIGHT, z);
  const direction = new Vector3(0, LOOK_HEIGHT, layout.stageZ).sub(position);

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
