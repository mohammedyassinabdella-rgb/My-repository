import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  calm?: boolean;
  small?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  calm = false,
  small = false,
  className = '',
  ariaLabel,
}: SegmentedProps<T>) {
  return (
    <div
      className={`segmented ${calm ? 'calm' : ''} ${small ? 'sm' : ''} ${className}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? 'active' : ''}
            onClick={() => onChange(opt.value)}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="seg-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
              />
            )}
            {opt.icon}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' ? <span className="seg-count num">{opt.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
