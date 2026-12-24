import { useEffect, useRef, useState } from 'react';
import { useInView } from 'framer-motion';
import { formatNumber } from '../lib/format';

interface CountUpProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}

/** Animated number that counts up when it scrolls into view and reacts to live changes. */
export function CountUp({ value, decimals = 0, prefix = '', suffix = '', duration = 1400, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -8% 0px' });
  const [display, setDisplay] = useState(0);
  const currentRef = useRef(0);
  const ranRef = useRef(false);

  useEffect(() => {
    if (!inView) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isFirst = !ranRef.current;
    ranRef.current = true;
    const from = isFirst ? 0 : currentRef.current;
    if (reduce) {
      currentRef.current = value;
      setDisplay(value);
      return;
    }
    const total = isFirst ? duration : 700;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / total);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (value - from) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : formatNumber(display);
  return (
    <span ref={ref} className={className}>
      {prefix}
      <span className="num">{formatted}</span>
      {suffix}
    </span>
  );
}
