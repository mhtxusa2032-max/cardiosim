import { useEffect, useRef, useState } from 'react';
import { useSettingsStore } from '@/store/useSettingsStore';
import { cn } from '@/utils/cn';

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

/**
 * Smoothly interpolates a numeric display between simulation updates. Purely
 * presentational: the underlying value is always the engine snapshot.
 */
export function AnimatedNumber({
  value,
  digits = 1,
  signed = false,
  duration = 240,
  className,
}: {
  value: number;
  digits?: number;
  signed?: boolean;
  duration?: number;
  className?: string;
}) {
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (reducedMotion || !Number.isFinite(value)) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }
    const from = fromRef.current;
    const to = value;
    if (Math.abs(to - from) < 1e-9) {
      setDisplay(to);
      return;
    }
    const start = performance.now();
    let cancelled = false;
    const step = (now: number) => {
      if (cancelled) return;
      const t = Math.min(1, (now - start) / duration);
      const next = from + (to - from) * easeOutCubic(t);
      setDisplay(next);
      fromRef.current = next;
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [value, duration, reducedMotion]);

  const safe = Number.isFinite(display) ? display : 0;
  const abs = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  const sign = signed && Number(abs.replace(/,/g, '')) > 0 ? (safe > 0 ? '+' : '−') : '';
  return (
    <span className={cn('tabular', className)}>
      {sign}
      {abs}
    </span>
  );
}
