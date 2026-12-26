import type { Oval } from './types';

/**
 * Angle 0 is the point facing the stage (+z). Positive angles go towards +x,
 * and the stage itself is at angle π.
 */
export function pointOnOval(oval: Oval, angle: number): { x: number; z: number } {
  return { x: oval.radiusX * Math.sin(angle), z: oval.radiusZ * Math.cos(angle) };
}

/** The rotation that makes a seat at this angle face straight in from the edge. */
export function inwardYaw(oval: Oval, angle: number): number {
  return Math.atan2(Math.sin(angle) / oval.radiusX, Math.cos(angle) / oval.radiusZ);
}

export function growOval(oval: Oval, by: number): Oval {
  return { radiusX: oval.radiusX + by, radiusZ: oval.radiusZ + by };
}

export interface ArcRuler {
  /** Total length of the arc in metres. */
  length: number;
  /** The angle you reach after walking this many metres along the arc. */
  angleAt(distance: number): number;
  /** How many metres you have walked when you reach this angle. */
  distanceAt(angle: number): number;
}

/**
 * Equal angles are not equal distances on an oval, so seats placed by angle
 * would bunch up at the ends. An oval has no simple formula for arc length, so
 * this measures many short straight steps and looks distances up in the result.
 */
export function measureArc(
  oval: Oval,
  startAngle: number,
  endAngle: number,
  steps = 512,
): ArcRuler {
  const stepAngle = (endAngle - startAngle) / steps;
  const walked = new Float64Array(steps + 1);

  let previous = pointOnOval(oval, startAngle);
  for (let i = 1; i <= steps; i++) {
    const point = pointOnOval(oval, startAngle + stepAngle * i);
    walked[i] = walked[i - 1]! + Math.hypot(point.x - previous.x, point.z - previous.z);
    previous = point;
  }

  const length = walked[steps]!;

  return {
    length,

    angleAt(distance) {
      const target = Math.min(Math.max(distance, 0), length);
      // Binary search for the step that contains the target distance.
      let low = 0;
      let high = steps;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (walked[middle]! <= target) low = middle;
        else high = middle;
      }
      const fraction = (target - walked[low]!) / (walked[high]! - walked[low]!);
      return startAngle + stepAngle * (low + fraction);
    },

    distanceAt(angle) {
      const position = Math.min(Math.max((angle - startAngle) / stepAngle, 0), steps);
      const low = Math.min(Math.floor(position), steps - 1);
      const fraction = position - low;
      return walked[low]! + (walked[low + 1]! - walked[low]!) * fraction;
    },
  };
}
