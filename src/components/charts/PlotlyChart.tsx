import { useEffect, useRef, useState } from 'react';
import Plotly from 'plotly.js-basic-dist-min';
import { useSettingsStore } from '@/store/useSettingsStore';
import { cn } from '@/utils/cn';

export type PlotlyTrace = Record<string, unknown>;
export type PlotlyLayout = Record<string, unknown>;

interface PlotlyChartProps {
  data: PlotlyTrace[];
  layout?: PlotlyLayout;
  className?: string;
  ariaLabel: string;
  containerRef?: React.MutableRefObject<HTMLDivElement | null>;
  fallbackHeight?: number;
}

function cloneWithFontScale(
  input: Record<string, unknown> | undefined,
  scale: number,
): Record<string, unknown> {
  if (!input) return {};
  const out: Record<string, unknown> = { ...input };
  const scaleFont = (font: unknown) => {
    if (font && typeof font === 'object') {
      const f = font as Record<string, unknown>;
      return { ...f, size: typeof f.size === 'number' ? f.size * scale : f.size };
    }
    return font;
  };
  if (out.font) out.font = scaleFont(out.font);
  if (out.title) {
    const t = out.title;
    if (typeof t === 'object' && t !== null) {
      const tt = { ...(t as Record<string, unknown>) };
      if (tt.font) tt.font = scaleFont(tt.font);
      out.title = tt;
    }
  }
  for (const axis of ['xaxis', 'yaxis', 'xaxis2', 'yaxis2']) {
    const a = out[axis];
    if (a && typeof a === 'object') {
      const copy = { ...(a as Record<string, unknown>) };
      if (copy.tickfont) copy.tickfont = scaleFont(copy.tickfont);
      if (copy.title) {
        const title = copy.title;
        if (typeof title === 'object' && title !== null) {
          const tt = { ...(title as Record<string, unknown>) };
          if (tt.font) tt.font = scaleFont(tt.font);
          copy.title = tt;
        }
      }
      out[axis] = copy;
    }
  }
  if (out.legend && typeof out.legend === 'object') {
    const l = { ...(out.legend as Record<string, unknown>) };
    if (l.font) l.font = scaleFont(l.font);
    out.legend = l;
  }
  if (out.hoverlabel && typeof out.hoverlabel === 'object') {
    const h = { ...(out.hoverlabel as Record<string, unknown>) };
    if (h.font) h.font = scaleFont(h.font);
    out.hoverlabel = h;
  }
  if (Array.isArray(out.annotations)) {
    out.annotations = out.annotations.map((ann) => {
      if (ann && typeof ann === 'object') {
        const a = { ...(ann as Record<string, unknown>) };
        if (a.font) a.font = scaleFont(a.font);
        return a;
      }
      return ann;
    });
  }
  return out;
}

/**
 * Thin React wrapper around Plotly.js. Uses Plotly.react for efficient updates
 * and purges on unmount. A payload fingerprint avoids redundant redraws.
 */
export function PlotlyChart({
  data,
  layout,
  className,
  ariaLabel,
  containerRef,
  fallbackHeight = 240,
}: PlotlyChartProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const lastPayload = useRef<string>('');
  const [error, setError] = useState<string | null>(null);
  const graphTextScale = useSettingsStore((s) => s.graphTextScale);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setError(null);
    const scaledLayout = cloneWithFontScale(layout, graphTextScale);
    const payload = JSON.stringify({ data, layout: scaledLayout });
    if (payload === lastPayload.current) return;
    lastPayload.current = payload;
    let cancelled = false;
    try {
      const result = Plotly.react(el, data, scaledLayout, {
        displayModeBar: false,
        responsive: true,
        displaylogo: false,
        scrollZoom: false,
      });
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Graph rendering failed.');
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Graph rendering failed.');
    }
    return () => {
      cancelled = true;
    };
  }, [data, layout, graphTextScale]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      try {
        if (lastPayload.current) Plotly.Plots.resize(el);
      } catch {
        // Resize is best-effort only.
      }
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      lastPayload.current = '';
      try {
        Plotly.purge(el);
      } catch {
        // Element may already be removed.
      }
    };
  }, []);

  return (
    <div className={cn('relative w-full', className)} style={{ minHeight: fallbackHeight }}>
      <div
        ref={(node) => {
          ref.current = node;
          if (containerRef) containerRef.current = node;
        }}
        className="h-full w-full"
        role="img"
        aria-label={ariaLabel}
      />
      {error ? (
        <div className="absolute inset-0 flex items-center justify-center rounded-xl border border-arterial/25 bg-arterial/5 p-4 text-center text-xs text-[#ff9b9f]">
          {error}
        </div>
      ) : null}
    </div>
  );
}

export { Plotly };
