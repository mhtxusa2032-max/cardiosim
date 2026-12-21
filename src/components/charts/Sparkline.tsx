import { useMemo } from 'react';
import { cn } from '@/utils/cn';

interface SparklineProps {
  values: number[];
  color?: string;
  baseline?: number;
  width?: number;
  height?: number;
  className?: string;
  ariaLabel?: string;
  showBaseline?: boolean;
}

/**
 * Tiny declarative SVG trend graph used inside metric cards. Every point is a
 * real history sample; no synthetic smoothing is applied beyond path rounding.
 */
export function Sparkline({
  values,
  color = '#5799E8',
  baseline,
  width = 110,
  height = 32,
  className,
  ariaLabel = 'Trend sparkline',
  showBaseline = false,
}: SparklineProps) {
  const path = useMemo(() => {
    const finite = values.filter((v) => Number.isFinite(v));
    if (finite.length < 2) return null;
    const minRaw = Math.min(...finite);
    const maxRaw = Math.max(...finite);
    const pad = (maxRaw - minRaw) * 0.16 || Math.max(1, Math.abs(maxRaw) * 0.02);
    const min = minRaw - pad;
    const max = maxRaw + pad;
    const span = max - min || 1;
    const w = 100;
    const h = 30;
    const pts = finite.map((v, i) => {
      const x = (i / (finite.length - 1)) * w;
      const y = h - ((v - min) / span) * h;
      return [x, y] as const;
    });
    const line = pts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
      .join(' ');
    const area = `${line} L${w},${h + 2} L0,${h + 2} Z`;
    const last = pts[pts.length - 1];
    let baselineY: number | null = null;
    if (showBaseline && baseline !== undefined && Number.isFinite(baseline)) {
      baselineY = h - ((baseline - min) / span) * h;
    }
    return { line, area, last, baselineY };
  }, [values, baseline, showBaseline]);

  if (!path) {
    return (
      <div
        className={cn('flex items-center justify-center text-[10px] text-faint', className)}
        style={{ width, height }}
        aria-label="Not enough samples for a trend yet"
      >
        collecting…
      </div>
    );
  }

  const gradientId = `spark-${color.replace('#', '')}`;

  return (
    <svg
      viewBox="0 0 100 32"
      width={width}
      height={height}
      preserveAspectRatio="none"
      className={cn('overflow-visible', className)}
      role="img"
      aria-label={ariaLabel}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {path.baselineY !== null ? (
        <line
          x1="0"
          x2="100"
          y1={path.baselineY}
          y2={path.baselineY}
          stroke="#8996A8"
          strokeOpacity="0.4"
          strokeWidth="0.7"
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      <path d={path.area} fill={`url(#${gradientId})`} />
      <path
        d={path.line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={path.last[0]} cy={path.last[1]} r="1.8" fill={color} stroke="#151E2B" strokeWidth="0.8" />
    </svg>
  );
}
