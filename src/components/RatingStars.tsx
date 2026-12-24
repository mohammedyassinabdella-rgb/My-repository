import { useState } from 'react';
import { Star } from 'lucide-react';

interface RatingStarsProps {
  value: number;
  onChange?: (value: number) => void;
  size?: number;
  className?: string;
  showValue?: boolean;
}

const RATING_LABELS = ['', 'مش ليا', 'عادي', 'حلو', 'جامد', 'تحفة'];

export function ratingWord(value: number): string {
  return RATING_LABELS[Math.max(0, Math.min(5, Math.round(value)))] || '';
}

export function RatingStars({ value, onChange, size = 20, className = '', showValue = false }: RatingStarsProps) {
  const [hover, setHover] = useState(0);
  const active = hover || value;
  const interactive = Boolean(onChange);

  return (
    <span className={`stars ${interactive ? 'interactive' : ''} ${className}`} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= active;
        const star = (
          <Star size={size} strokeWidth={2} aria-hidden="true" />
        );
        return interactive ? (
          <button
            key={n}
            type="button"
            className={`star-btn ${on ? 'on' : ''}`}
            aria-label={`${n} من 5`}
            title={RATING_LABELS[n]}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
            onClick={() => onChange?.(value === n ? 0 : n)}
          >
            {star}
          </button>
        ) : (
          <span key={n} className={`star-btn ${on ? 'on' : ''}`} aria-hidden="true">
            {star}
          </span>
        );
      })}
      {showValue && value > 0 ? (
        <span className="stars-word">{ratingWord(hover || value)}</span>
      ) : null}
    </span>
  );
}
