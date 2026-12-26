import { formatPrice, PRICE_CATEGORIES, type PriceCategoryId } from '../venue/priceCategories';
import type { VenueConfig } from '../venue/types';

interface PriceGuideProps {
  prices: VenueConfig['prices'];
  /** Null until the server has said which seats are taken. */
  takenCount: number | null;
  highlighted: PriceCategoryId | null;
  onHighlight: (category: PriceCategoryId | null) => void;
}

/** Explains the seat colours. Choosing a price fades all the other seats. */
export function PriceGuide({ prices, takenCount, highlighted, onHighlight }: PriceGuideProps) {
  return (
    <section className="panel price-guide" aria-labelledby="price-guide-title">
      <h2 id="price-guide-title">Choose a price to find its seats</h2>
      <ul>
        {PRICE_CATEGORIES.map(({ id, name, color }) => {
          const isHighlighted = highlighted === id;
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={isHighlighted}
                onClick={() => onHighlight(isHighlighted ? null : id)}
              >
                <span className="swatch" style={{ background: color }} />
                <span>{name}</span>
                <span className="price">{formatPrice(prices[id])}</span>
              </button>
            </li>
          );
        })}
        <li className="availability">
          <span className="swatch swatch-taken" />
          <span>Taken</span>
          <span className="price">
            {takenCount === null ? 'Checking…' : `${takenCount.toLocaleString('en-IN')} seats`}
          </span>
        </li>
      </ul>
    </section>
  );
}
