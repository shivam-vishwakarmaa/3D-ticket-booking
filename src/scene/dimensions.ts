/**
 * Scene units are metres. The origin is the centre of the arena floor,
 * y points up, and the stage sits at the far end looking towards +z.
 */
export const FLOOR = {
  radiusX: 42,
  radiusZ: 60,
} as const;

export const STAGE = {
  width: 36,
  depth: 18,
  height: 2,
  /** Centre of the stage along z. */
  z: -44,
  /** Height of the lighting rig above the arena floor. */
  rigHeight: 17,
} as const;
