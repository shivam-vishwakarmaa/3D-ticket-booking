/**
 * Listed from most to least expensive. The colours get darker as the price
 * drops and also change hue, because the arena lights alter how bright a seat
 * looks. They were checked for the common types of colour blindness.
 */
export const PRICE_CATEGORIES = [
  { id: 'front', name: 'Front', color: '#fff8d2' },
  { id: 'premium', name: 'Premium', color: '#ffc650' },
  { id: 'standard', name: 'Standard', color: '#f07662' },
  { id: 'value', name: 'Value', color: '#bd4a94' },
  { id: 'budget', name: 'Budget', color: '#4558ce' },
] as const;

export type PriceCategory = (typeof PRICE_CATEGORIES)[number];
export type PriceCategoryId = PriceCategory['id'];

const byId = new Map<PriceCategoryId, PriceCategory>(
  PRICE_CATEGORIES.map((category) => [category.id, category]),
);

export function getPriceCategory(id: PriceCategoryId): PriceCategory {
  return byId.get(id)!;
}

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

/** 12000 becomes ₹12,000. */
export function formatPrice(price: number): string {
  return rupees.format(price);
}
