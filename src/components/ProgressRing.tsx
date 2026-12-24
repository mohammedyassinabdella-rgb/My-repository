import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface ProgressRingProps {
  value: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  variant?: 'warm' | 'cool';
  id: string;
  className?: string;
}

/** Circular progress with a warm gradient stroke. `value` is 0–100. */
export function ProgressRing({ value, size = 148, stroke = 12, children, variant = 'warm', id, className = '' }: ProgressRingProps) {
  const reduce = useReducedMotion();
  const pct = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gradId = `ring-grad-${id}`;

  return (
    <div className={`ring ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {variant === 'warm' ? (
              <>
                <stop offset="0%" stopColor="#ffd89b" />
                <stop offset="55%" stopColor="#f6b45c" />
                <stop offset="100%" stopColor="#ff6f8e" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#58d6c2" />
                <stop offset="100%" stopColor="#8b7cf6" />
              </>
            )}
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - pct / 100) }}
          transition={{ type: 'spring', stiffness: 70, damping: 20, delay: 0.15 }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}
