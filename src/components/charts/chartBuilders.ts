import type { HistorySample, CycleWaveforms, SimulationSnapshot, CardiovascularParameters } from '@/engine/types';
import { oxygenDissociationCurve } from '@/engine/math';
import type { PlotlyLayout, PlotlyTrace } from './PlotlyChart';

export const CHART_COLORS = {
  arterial: '#F06469',
  arterialSoft: '#F58F93',
  venous: '#5799E8',
  venousSoft: '#8FBEF2',
  positive: '#43C6A1',
  warning: '#E8B45B',
  ink: '#F3F6FA',
  muted: '#8996A8',
  faint: '#5E6B7E',
  violet: '#9A8BE8',
  grid: 'rgba(38, 50, 67, 0.55)',
  axis: '#223044',
} as const;

const FONT_FAMILY = "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif";

export interface ChartLayoutOptions {
  height?: number;
  xTitle?: string;
  yTitle?: string;
  xRange?: [number, number];
  yRange?: [number, number];
  showLegend?: boolean;
  compact?: boolean;
  hoverMode?: 'x unified' | 'closest' | 'x';
  xType?: 'linear' | 'category' | 'log';
  yType?: 'linear' | 'log';
  margin?: { l?: number; r?: number; t?: number; b?: number };
  annotations?: Record<string, unknown>[];
  shapes?: Record<string, unknown>[];
  yRangemode?: 'tozero' | 'normal';
  xSuffix?: string;
  ySuffix?: string;
}

export function chartLayout(options: ChartLayoutOptions = {}): PlotlyLayout {
  const {
    xTitle,
    yTitle,
    xRange,
    yRange,
    showLegend = false,
    compact = false,
    hoverMode = 'closest',
    xType = 'linear',
    yType = 'linear',
    margin,
    annotations,
    shapes,
    yRangemode,
    xSuffix,
    ySuffix,
  } = options;
  return {
    margin: {
      l: margin?.l ?? (compact ? 38 : 50),
      r: margin?.r ?? (compact ? 8 : 16),
      t: margin?.t ?? (showLegend ? (compact ? 26 : 32) : 12),
      b: margin?.b ?? (compact ? 32 : 42),
    },
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { family: FONT_FAMILY, color: CHART_COLORS.muted, size: compact ? 10 : 11 },
    showlegend: showLegend,
    legend: {
      orientation: 'h',
      x: 0,
      y: 1.12,
      xanchor: 'left',
      yanchor: 'top',
      font: { family: FONT_FAMILY, size: compact ? 9.5 : 10.5, color: CHART_COLORS.muted },
      bgcolor: 'rgba(0,0,0,0)',
      itemsizing: 'constant',
      tracegroupgap: 8,
    },
    hovermode: hoverMode,
    hoverlabel: {
      bgcolor: '#0C131D',
      bordercolor: '#263243',
      font: { family: FONT_FAMILY, color: CHART_COLORS.ink, size: compact ? 10 : 11 },
      align: 'left',
    },
    xaxis: {
      title: xTitle
        ? {
            text: xTitle,
            font: { family: FONT_FAMILY, size: compact ? 9.5 : 10.5, color: CHART_COLORS.faint },
            standoff: 8,
          }
        : undefined,
      type: xType,
      range: xRange,
      showgrid: false,
      zeroline: false,
      showline: true,
      linecolor: CHART_COLORS.axis,
      linewidth: 1,
      ticks: 'outside',
      ticklen: 4,
      tickcolor: CHART_COLORS.axis,
      tickfont: { family: FONT_FAMILY, size: compact ? 9.5 : 10.5, color: CHART_COLORS.faint },
      ticksuffix: xSuffix,
      automargin: true,
      fixedrange: false,
    },
    yaxis: {
      title: yTitle
        ? {
            text: yTitle,
            font: { family: FONT_FAMILY, size: compact ? 9.5 : 10.5, color: CHART_COLORS.faint },
            standoff: 8,
          }
        : undefined,
      type: yType,
      range: yRange,
      rangemode: yRangemode,
      showgrid: true,
      gridcolor: CHART_COLORS.grid,
      gridwidth: 1,
      zeroline: false,
      showline: false,
      ticks: 'outside',
      ticklen: 4,
      tickcolor: CHART_COLORS.axis,
      tickfont: { family: FONT_FAMILY, size: compact ? 9.5 : 10.5, color: CHART_COLORS.faint },
      ticksuffix: ySuffix,
      automargin: true,
      fixedrange: false,
    },
    annotations: annotations ?? [],
    shapes: shapes ?? [],
  };
}

const decimate = <T,>(items: T[], maxPoints: number): T[] => {
  if (items.length <= maxPoints) return items;
  const stride = Math.ceil(items.length / maxPoints);
  const out: T[] = [];
  for (let i = 0; i < items.length; i += stride) out.push(items[i]);
  const last = items[items.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
};

/** Slice a rolling window and shift time so the window ends at its right edge. */
export function sliceRollingWindow(
  samples: HistorySample[],
  windowSeconds: number,
): HistorySample[] {
  if (samples.length === 0) return [];
  const latest = samples[samples.length - 1].t;
  const start = Math.max(0, latest - windowSeconds);
  const filtered = samples.filter((s) => s.t >= start);
  // Only decimate very dense windows; ECG keeps full resolution in its own builder.
  return filtered;
}

function timeX(samples: HistorySample[], start: number): number[] {
  return samples.map((s) => s.t - start);
}

export function rollingXRange(samples: HistorySample[], windowSeconds: number): [number, number] {
  const latest = samples.length ? samples[samples.length - 1].t : 0;
  const start = Math.max(0, latest - windowSeconds);
  if (latest < windowSeconds) return [0, windowSeconds];
  return [start, start + windowSeconds].map((v, i) => (i === 0 ? 0 : windowSeconds)) as [number, number];
}

/** Time axis always spans 0..windowSeconds relative to the current window start. */
function normalizedTimeX(samples: HistorySample[], windowSeconds: number): number[] {
  if (samples.length === 0) return [];
  const latest = samples[samples.length - 1].t;
  const start = Math.max(0, latest - windowSeconds);
  return samples.map((s) => Math.min(windowSeconds, s.t - start));
}

export function pressureTimeTraces(
  samples: HistorySample[],
  windowSeconds: number,
  options: { compact?: boolean } = {},
): PlotlyTrace[] {
  const compact = options.compact ?? false;
  const windowed = sliceRollingWindow(samples, windowSeconds);
  const data = compact ? decimate(windowed, 500) : decimate(windowed, 900);
  const x = normalizedTimeX(data, windowSeconds);
  return [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Aorta',
      x,
      y: data.map((s) => s.pAorta),
      line: { color: CHART_COLORS.arterial, width: compact ? 1.8 : 2, shape: 'linear' },
      hovertemplate: '%{y:.1f} mmHg<extra>Aorta</extra>',
    },
    {
      type: 'scatter',
      mode: 'lines',
      name: 'LV',
      x,
      y: data.map((s) => s.pLv),
      line: { color: CHART_COLORS.arterialSoft, width: compact ? 1.3 : 1.6, dash: 'dot' },
      hovertemplate: '%{y:.1f} mmHg<extra>LV</extra>',
    },
    ...(compact
      ? []
      : [
          {
            type: 'scatter',
            mode: 'lines',
            name: 'LA',
            x,
            y: data.map((s) => s.pLa),
            line: { color: CHART_COLORS.venous, width: 1.4 },
            hovertemplate: '%{y:.1f} mmHg<extra>LA</extra>',
          },
        ]),
  ] as PlotlyTrace[];
}

export function volumeTimeTraces(
  samples: HistorySample[],
  windowSeconds: number,
  options: { compact?: boolean } = {},
): PlotlyTrace[] {
  const compact = options.compact ?? false;
  const data = decimate(sliceRollingWindow(samples, windowSeconds), compact ? 500 : 900);
  const x = normalizedTimeX(data, windowSeconds);
  return [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'LV volume',
      x,
      y: data.map((s) => s.vLv),
      line: { color: CHART_COLORS.arterial, width: compact ? 1.8 : 2.1 },
      hovertemplate: '%{y:.1f} mL<extra>LV</extra>',
    },
    {
      type: 'scatter',
      mode: 'lines',
      name: 'RV volume',
      x,
      y: data.map((s) => s.vRv),
      line: { color: CHART_COLORS.venous, width: compact ? 1.3 : 1.6 },
      hovertemplate: '%{y:.1f} mL<extra>RV</extra>',
    },
  ] as PlotlyTrace[];
}

export function flowTimeTraces(
  samples: HistorySample[],
  windowSeconds: number,
  options: { compact?: boolean } = {},
): PlotlyTrace[] {
  const compact = options.compact ?? false;
  const data = decimate(sliceRollingWindow(samples, windowSeconds), compact ? 500 : 900);
  const x = normalizedTimeX(data, windowSeconds);
  return [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Aortic valve',
      x,
      y: data.map((s) => s.flowAortic),
      line: { color: CHART_COLORS.arterial, width: compact ? 1.8 : 2.1 },
      hovertemplate: '%{y:.0f} mL/s<extra>Aortic valve</extra>',
    },
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Mitral valve',
      x,
      y: data.map((s) => s.flowMitral),
      line: { color: CHART_COLORS.venous, width: compact ? 1.3 : 1.6 },
      hovertemplate: '%{y:.0f} mL/s<extra>Mitral valve</extra>',
    },
    ...(compact
      ? []
      : [
          {
            type: 'scatter',
            mode: 'lines',
            name: 'Systemic bed',
            x,
            y: data.map((s) => s.flowSystemic),
            line: { color: CHART_COLORS.positive, width: 1.5, dash: 'dot' },
            hovertemplate: '%{y:.0f} mL/s<extra>Systemic bed</extra>',
          },
        ]),
  ] as PlotlyTrace[];
}

export function ecgTraces(
  samples: HistorySample[],
  windowSeconds: number,
  options: { compact?: boolean; color?: string } = {},
): PlotlyTrace[] {
  const compact = options.compact ?? false;
  const windowed = sliceRollingWindow(samples, windowSeconds);
  const data = compact ? decimate(windowed, 1800) : windowed;
  const x = normalizedTimeX(data, windowSeconds);
  return [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Synthetic ECG',
      x,
      y: data.map((s) => s.ecg),
      line: { color: options.color ?? CHART_COLORS.positive, width: compact ? 1.4 : 1.7, shape: 'linear' },
      hovertemplate: '%{y:.3f} mV<extra>ECG</extra>',
    },
  ] as PlotlyTrace[];
}

export interface PvLoopOptions {
  compact?: boolean;
  baseline?: { vLv: number[]; pLv: number[]; label?: string } | null;
  edv?: number;
  esv?: number;
  edp?: number;
  esp?: number;
}

export function pvLoopTraces(samples: HistorySample[], options: PvLoopOptions = {}): PlotlyTrace[] {
  if (samples.length === 0) return [];
  const traces: PlotlyTrace[] = [];
  if (options.baseline) {
    traces.push({
      type: 'scatter',
      mode: 'lines',
      name: options.baseline.label ?? 'Baseline',
      x: options.baseline.vLv,
      y: options.baseline.pLv,
      line: { color: CHART_COLORS.muted, width: 1.4, dash: 'dash' },
      hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Baseline</extra>',
    });
  }
  traces.push({
    type: 'scatter',
    mode: 'lines',
    name: 'Current beat',
    x: samples.map((s) => s.vLv),
    y: samples.map((s) => s.pLv),
    line: { color: CHART_COLORS.arterial, width: options.compact ? 1.8 : 2.3, shape: 'linear' },
    fill: 'toself',
    fillcolor: 'rgba(240,100,105,0.075)',
    hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Current beat</extra>',
  });
  const markersX: number[] = [];
  const markersY: number[] = [];
  const labels: string[] = [];
  if (options.esv !== undefined && options.esp !== undefined) {
    markersX.push(options.esv);
    markersY.push(options.esp);
    labels.push('ESV');
  }
  if (options.edv !== undefined && options.edp !== undefined) {
    markersX.push(options.edv);
    markersY.push(options.edp);
    labels.push('EDV');
  }
  if (markersX.length > 0) {
    traces.push({
      type: 'scatter',
      mode: 'markers+text',
      name: 'Landmarks',
      x: markersX,
      y: markersY,
      text: labels,
      textposition: 'top center',
      textfont: { family: FONT_FAMILY, size: 9.5, color: CHART_COLORS.muted },
      marker: {
        color: [CHART_COLORS.venous, CHART_COLORS.warning].slice(0, markersX.length),
        size: 7,
        line: { color: '#0B111A', width: 1.5 },
      },
      showlegend: false,
      hoverinfo: 'skip',
    });
  }
  return traces;
}

export function pvLoopLayout(options: { compact?: boolean; showLegend?: boolean } = {}): PlotlyLayout {
  const compact = options.compact ?? false;
  return chartLayout({
    compact,
    xTitle: compact ? undefined : 'LV volume (mL)',
    yTitle: compact ? undefined : 'LV pressure (mmHg)',
    showLegend: options.showLegend ?? false,
    hoverMode: 'closest',
    margin: compact ? { l: 36, r: 8, t: 10, b: 30 } : undefined,
  });
}

export type WaveformSignal =
  | 'pLv'
  | 'pAorta'
  | 'pLa'
  | 'pRa'
  | 'pRv'
  | 'pPa'
  | 'vLv'
  | 'vRv'
  | 'flowAortic'
  | 'flowMitral'
  | 'ecg';

export function waveformOverlayTraces(
  baseline: CycleWaveforms | null | undefined,
  experimental: CycleWaveforms | null | undefined,
  signal: WaveformSignal,
  options: { x?: 'cycleFraction' | 'time'; baselineLabel?: string; experimentalLabel?: string } = {},
): PlotlyTrace[] {
  const xKey = options.x ?? 'cycleFraction';
  const traces: PlotlyTrace[] = [];
  if (baseline) {
    traces.push({
      type: 'scatter',
      mode: 'lines',
      name: options.baselineLabel ?? 'Baseline',
      x: baseline[xKey],
      y: baseline[signal] as number[],
      line: { color: CHART_COLORS.muted, width: 1.5, dash: 'dash' },
      hovertemplate: `%{x:.3f}, %{y:.2f}<extra>${options.baselineLabel ?? 'Baseline'}</extra>`,
    });
  }
  if (experimental) {
    traces.push({
      type: 'scatter',
      mode: 'lines',
      name: options.experimentalLabel ?? 'Experimental',
      x: experimental[xKey],
      y: experimental[signal] as number[],
      line: { color: CHART_COLORS.arterial, width: 2.1 },
      hovertemplate: `%{x:.3f}, %{y:.2f}<extra>${options.experimentalLabel ?? 'Experimental'}</extra>`,
    });
  }
  return traces;
}

export function dissociationTraces(
  params: CardiovascularParameters,
  snapshot: SimulationSnapshot,
): PlotlyTrace[] {
  const current = oxygenDissociationCurve(params, 120, 121);
  const standard = oxygenDissociationCurve(
    { ph: 7.4, temperature: 37, paCO2: 40, dpg: 4.7 },
    120,
    121,
  );
  return [
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Standard curve',
      x: standard.po2,
      y: standard.saturation,
      line: { color: CHART_COLORS.faint, width: 1.3, dash: 'dash' },
      hovertemplate: 'PO₂ %{x:.0f} mmHg → %{y:.1f}%<extra>Standard</extra>',
    },
    {
      type: 'scatter',
      mode: 'lines',
      name: 'Current conditions',
      x: current.po2,
      y: current.saturation,
      line: { color: CHART_COLORS.venous, width: 2.2 },
      hovertemplate: 'PO₂ %{x:.0f} mmHg → %{y:.1f}%<extra>Current</extra>',
    },
    {
      type: 'scatter',
      mode: 'markers+text',
      name: 'Arterial',
      x: [snapshot.oxygen.paO2],
      y: [snapshot.oxygen.saO2 * 100],
      text: ['Arterial'],
      textposition: 'bottom right',
      textfont: { family: FONT_FAMILY, size: 10, color: CHART_COLORS.arterialSoft },
      marker: { color: CHART_COLORS.arterial, size: 8, line: { color: '#0B111A', width: 1.5 } },
      hovertemplate: 'Arterial: %{x:.1f} mmHg, %{y:.1f}%<extra></extra>',
    },
    {
      type: 'scatter',
      mode: 'markers+text',
      name: 'Venous',
      x: [snapshot.oxygen.pvO2],
      y: [snapshot.oxygen.svO2 * 100],
      text: ['Venous'],
      textposition: 'bottom left',
      textfont: { family: FONT_FAMILY, size: 10, color: CHART_COLORS.venousSoft },
      marker: { color: CHART_COLORS.venous, size: 8, line: { color: '#0B111A', width: 1.5 } },
      hovertemplate: 'Venous: %{x:.1f} mmHg, %{y:.1f}%<extra></extra>',
    },
  ] as PlotlyTrace[];
}

/**
 * Extract the most recent complete mechanical cycle from history samples.
 * A cycle is bounded by two successive entries into isovolumetric
 * contraction, which gives a closed pressure–volume loop. Falls back to the
 * last available tail when fewer than two cycles are present.
 */
export function extractLastCycle(samples: HistorySample[]): HistorySample[] {
  if (samples.length < 2) return samples;
  const starts: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    if (
      samples[i].phase === 'isovolumetric-contraction' &&
      samples[i - 1].phase !== 'isovolumetric-contraction'
    ) {
      starts.push(i);
    }
  }
  if (starts.length >= 2) {
    const from = starts[starts.length - 2];
    const to = starts[starts.length - 1];
    // Include the sample that starts the next cycle so the loop closes.
    return samples.slice(from, to + 1);
  }
  if (starts.length === 1) {
    return samples.slice(starts[0]);
  }
  // Fallback: last 1.5 seconds.
  const latest = samples[samples.length - 1].t;
  return samples.filter((s) => s.t >= latest - 1.5);
}

/** Convert live samples to exportable rows for CSV. */
export function historyCsvRows(samples: HistorySample[]): Record<string, unknown>[] {
  return samples.map((s) => ({
    time_s: Number(s.t.toFixed(3)),
    heart_rate_bpm: Number(s.hr.toFixed(2)),
    cardiac_output_l_min: Number(s.co.toFixed(3)),
    stroke_volume_ml: Number(s.sv.toFixed(2)),
    sbp_mmhg: Number(s.sbp.toFixed(2)),
    dbp_mmhg: Number(s.dbp.toFixed(2)),
    map_mmhg: Number(s.map.toFixed(2)),
    lv_pressure_mmhg: Number(s.pLv.toFixed(2)),
    aortic_pressure_mmhg: Number(s.pAorta.toFixed(2)),
    la_pressure_mmhg: Number(s.pLa.toFixed(2)),
    ra_pressure_mmhg: Number(s.pRa.toFixed(2)),
    rv_pressure_mmhg: Number(s.pRv.toFixed(2)),
    pa_pressure_mmhg: Number(s.pPa.toFixed(2)),
    lv_volume_ml: Number(s.vLv.toFixed(2)),
    rv_volume_ml: Number(s.vRv.toFixed(2)),
    la_volume_ml: Number(s.vLa.toFixed(2)),
    ra_volume_ml: Number(s.vRa.toFixed(2)),
    aortic_flow_ml_s: Number(s.flowAortic.toFixed(2)),
    mitral_flow_ml_s: Number(s.flowMitral.toFixed(2)),
    systemic_flow_ml_s: Number(s.flowSystemic.toFixed(2)),
    pulmonary_flow_ml_s: Number(s.flowPulmonary.toFixed(2)),
    venous_return_ml_s: Number(s.flowVenousReturn.toFixed(2)),
    ecg_mv: Number(s.ecg.toFixed(4)),
    sao2_fraction: Number(s.saO2.toFixed(4)),
    do2_ml_min: Number(s.do2.toFixed(1)),
    phase: s.phase,
  }));
}
