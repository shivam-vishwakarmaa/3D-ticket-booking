import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import { growOval, pointOnOval } from '../venue/oval';
import type { Oval, StandConfig } from '../venue/types';

const CURVE_STEPS = 96;
const BACK_WALL_HEIGHT = 1.1;
const BACK_WALL_THICKNESS = 0.3;

/**
 * Builds the concrete steps under the seats by taking the side view of the
 * stand and sweeping it around the oval.
 */
export function createStandGeometry(floor: Oval, stand: StandConfig): BufferGeometry {
  const profile = createProfile(stand);
  const positions: number[] = [];
  const indices: number[] = [];

  for (let step = 0; step <= CURVE_STEPS; step++) {
    const angle = -stand.halfAngle + (2 * stand.halfAngle * step) / CURVE_STEPS;
    for (const { x: offset, y: height } of profile) {
      const { x, z } = pointOnOval(growOval(floor, offset), angle);
      positions.push(x, height, z);
    }
  }

  // Join each side view to the next with two triangles per edge.
  for (let step = 0; step < CURVE_STEPS; step++) {
    for (let i = 0; i < profile.length - 1; i++) {
      const a = step * profile.length + i;
      const b = a + profile.length;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  // Close both open ends.
  const lastRing = CURVE_STEPS * profile.length;
  for (const triangle of ShapeUtils.triangulateShape(profile, [])) {
    for (const corner of triangle) indices.push(corner);
    for (const corner of triangle) indices.push(lastRing + corner);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The side view of a stand: x is the distance outwards and y is the height. */
function createProfile(stand: StandConfig): Vector2[] {
  const points = [new Vector2(stand.offset, 0)];

  for (let row = 0; row < stand.rows; row++) {
    const height = stand.baseHeight + row * stand.rowRise;
    points.push(new Vector2(stand.offset + row * stand.rowDepth, height));
    points.push(new Vector2(stand.offset + (row + 1) * stand.rowDepth, height));
  }

  const back = stand.offset + stand.rows * stand.rowDepth;
  const wallTop = stand.baseHeight + (stand.rows - 1) * stand.rowRise + BACK_WALL_HEIGHT;
  points.push(
    new Vector2(back, wallTop),
    new Vector2(back + BACK_WALL_THICKNESS, wallTop),
    new Vector2(back + BACK_WALL_THICKNESS, 0),
  );
  return points;
}
