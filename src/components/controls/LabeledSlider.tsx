import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { InfoTip } from '@/components/ui/tooltip';

export interface LabeledSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  digits?: number;
  description?: string;
  defaultValue?: number;
  baselineValue?: number;
  onChange: (value: number) => void;
  onReset?: () => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  accent?: 'arterial' | 'venous' | 'positive' | 'neutral';
  valueFormatter?: (value: number) => string;
}

function formatValue(value: number, digits: number): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function LabeledSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  digits = 2,
  description,
  defaultValue,
  baselineValue,
  onChange,
  onReset,
  disabled = false,
  compact = false,
  className,
  accent = 'venous',
  valueFormatter,
}: LabeledSliderProps) {
  const span = Math.max(1e-9, max - min);
  const pct = Math.min(100, Math.max(0, ((value - min) / span) * 100));
  const changed = defaultValue !== undefined && Math.abs(value - defaultValue) > step / 2 + 1e-9;
  const display = valueFormatter ? valueFormatter(value) : formatValue(value, digits);
  const accentClass =
    accent === 'arterial'
      ? 'before:bg-arterial/15'
      : accent === 'positive'
        ? 'before:bg-positive/15'
        : accent === 'neutral'
          ? 'before:bg-ink/10'
          : 'before:bg-venous/15';
  const thumbAccent =
    accent === 'arterial'
      ? 'border-arterial'
      : accent === 'positive'
        ? 'border-positive'
        : accent === 'neutral'
          ? 'border-ink'
          : 'border-venous';

  return (
    <div className={cn('group', compact ? 'space-y-1.5' : 'space-y-2.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-xs font-medium text-ink">{label}</span>
          {description ? <InfoTip side="top">{description}</InfoTip> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="mono text-xs font-medium text-ink">
            {display}
            {unit ? <span className="ml-1 font-sans text-[10.5px] font-normal text-faint">{unit}</span> : null}
          </span>
          {onReset && changed ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex size-5 items-center justify-center rounded text-faint transition-colors hover:bg-card-2 hover:text-ink"
              aria-label={`Reset ${label} to baseline`}
              title="Reset to baseline"
            >
              <RotateCcw className="size-3" />
            </button>
          ) : null}
        </div>
      </div>

      <div className={cn('relative pt-5', compact ? 'pb-1' : 'pb-2')}>
        {/* Floating value bubble that follows the handle */}
        <div
          className={cn(
            'pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-line bg-[#0e1723] px-1.5 py-0.5 text-[10px] font-medium text-ink opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100',
            changed ? 'opacity-100' : '',
          )}
          style={{ left: `clamp(26px, ${pct}%, calc(100% - 26px))` }}
          aria-hidden="true"
        >
          {display}
        </div>

        {baselineValue !== undefined && baselineValue >= min && baselineValue <= max ? (
          <div
            className="pointer-events-none absolute bottom-[9px] h-2.5 w-px -translate-x-1/2 bg-faint/70"
            style={{ left: `${((baselineValue - min) / span) * 100}%` }}
            aria-hidden="true"
          />
        ) : null}

        <SliderPrimitive.Root
          className="relative flex h-5 w-full touch-none select-none items-center disabled:opacity-50"
          value={[Math.min(max, Math.max(min, value))]}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onValueChange={(values) => {
            const next = values[0];
            if (Number.isFinite(next)) onChange(next);
          }}
          aria-label={label}
        >
          <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-[#223044]">
            <SliderPrimitive.Range
              className={cn(
                'absolute h-full rounded-full',
                accent === 'arterial'
                  ? 'bg-arterial'
                  : accent === 'positive'
                    ? 'bg-positive'
                    : accent === 'neutral'
                      ? 'bg-[#9aa8bb]'
                      : 'bg-venous',
              )}
            />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            className={cn(
              'relative block size-4 rounded-full border-2 bg-[#0c131d] shadow-[0_2px_8px_rgba(0,0,0,0.5)] transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-venous focus-visible:ring-offset-2 focus-visible:ring-offset-card active:scale-105',
              thumbAccent,
            )}
          />
        </SliderPrimitive.Root>
      </div>
    </div>
  );
}
