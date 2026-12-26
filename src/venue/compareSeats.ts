import { formatPrice } from './priceCategories';

export interface ComparableSeat {
  name: string;
  price: number;
  distanceToStage: number;
}

/** Below this, the difference in size is too small to notice. */
const NOTICEABLE_RATIO = 1.1;

/**
 * Sums up two seats in a sentence. Something twice as far away looks half as
 * big, so comparing distances also compares how big the stage looks.
 */
export function compareSeats(a: ComparableSeat, b: ComparableSeat): string {
  const [closer, further] = a.distanceToStage <= b.distanceToStage ? [a, b] : [b, a];
  const ratio = further.distanceToStage / closer.distanceToStage;
  const extra = closer.price - further.price;

  if (ratio < NOTICEABLE_RATIO) {
    const size = 'The stage looks about the same size from both seats';
    if (extra === 0) return `${size}, and they cost the same.`;
    const cheaper = extra > 0 ? further : closer;
    return `${size}, but ${cheaper.name} costs ${formatPrice(Math.abs(extra))} less.`;
  }

  const size = `The stage looks ${ratio.toFixed(1)} times bigger from ${closer.name}`;
  if (extra === 0) return `${size}, for the same price.`;
  if (extra < 0) return `${size}, and it costs ${formatPrice(-extra)} less.`;
  return `${size}, for ${formatPrice(extra)} more.`;
}

/** `angle` is in degrees: 0 faces the stage and 90 is right beside it. */
export function describeAngle(angle: number): string {
  if (angle < 15) return 'Straight on';
  if (angle < 40) return 'Slightly to the side';
  return 'From the side';
}
