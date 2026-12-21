import { useEffect, useMemo, useRef, useState } from 'react';
import { useSimulationStore, getSimulationHistory } from '@/store/useSimulationStore';
import type { HistorySample } from '@/engine/types';

/**
 * Returns a buffered window of history samples. Recomputes only when the
 * history revision changes (at a lower rate than the render loop).
 */
export function useSimulationHistory(seconds = 8): HistorySample[] {
  const version = useSimulationStore((s) => s.historyVersion);
  return useMemo(() => getSimulationHistory(seconds), [version, seconds]);
}

/**
 * History window throttled to a fixed minimum interval. Use this for Plotly
 * graphs so redraw frequency stays independent from the 250 Hz engine sampling.
 */
export function useThrottledHistory(seconds = 8, intervalMs = 90): HistorySample[] {
  const version = useSimulationStore((s) => s.historyVersion);
  const [throttled, setThrottled] = useState(version);
  const lastRef = useRef(0);
  useEffect(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const wait = Math.max(0, intervalMs - (now - lastRef.current));
    if (wait <= 0) {
      lastRef.current = now;
      setThrottled(version);
      return;
    }
    const timer = setTimeout(() => {
      lastRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
      setThrottled(version);
    }, wait);
    return () => clearTimeout(timer);
  }, [version, intervalMs]);
  return useMemo(() => getSimulationHistory(seconds), [throttled, seconds]);
}

export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · CardioSim`;
    return () => {
      document.title = 'CardioSim — Cardiovascular Engineering Laboratory';
    };
  }, [title]);
}
