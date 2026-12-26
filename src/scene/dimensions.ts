/**
 * Every venue uses the same touring stage, but puts it in a different place.
 * Scene units are metres. The origin is the centre of the floor, y points up,
 * and the stage looks towards +z.
 */
export const STAGE = {
  width: 36,
  depth: 18,
  height: 2,
  /** Height of the lighting rig above the arena floor. */
  rigHeight: 17,
} as const;
