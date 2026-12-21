import { useEffect, useMemo, useState } from 'react';
import { LineChart, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { GraphCard } from '@/components/charts/GraphCard';
import {
  CHART_COLORS,
  chartLayout,
  ecgTraces,
  extractLastCycle,
  flowTimeTraces,
  pressureTimeTraces,
  pvLoopLayout,
  pvLoopTraces,
  volumeTimeTraces,
} from '@/components/charts/chartBuilders';
import { METRIC_DEFINITIONS, runParameterSweep, type MetricKey, type SweepResult } from '@/engine/analysis';
import { PARAMETER_DEFS } from '@/engine/parameters';
import type { CardiovascularParameters, ModelFidelity, ParameterKey, SimulationSnapshot } from '@/engine/types';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useThrottledHistory } from '@/hooks/useSimulationHistory';
import { getBaselineAnalysis } from '@/data/baselineReference';
import { cn } from '@/utils/cn';

type GraphMode = 'sweep' | 'live-pressure' | 'live-flow' | 'live-volume' | 'live-ecg' | 'pv';

interface SweepSpec {
  variable: ParameterKey;
  min: number;
  max: number;
  steps: number;
  metrics: MetricKey[];
  xMetric?: MetricKey;
  yMetric: MetricKey;
  xLabel: string;
  yLabel: string;
}

interface GraphDef {
  id: string;
  title: string;
  category: string;
  mode: GraphMode;
  description: string;
  sweep?: SweepSpec;
  controlled?: string;
  note?: string;
}

const GRAPHS: GraphDef[] = [
  {
    id: 'hr-co',
    title: 'Heart rate vs cardiac output',
    category: 'Input–output',
    mode: 'sweep',
    description: 'Sweep intrinsic heart rate and compute steady-state cardiac output at each point.',
    sweep: {
      variable: 'heartRate',
      min: 45,
      max: 150,
      steps: 11,
      metrics: ['cardiacOutput'],
      yMetric: 'cardiacOutput',
      xLabel: 'Intrinsic heart rate (bpm)',
      yLabel: 'Cardiac output (L/min)',
    },
    controlled: 'All other inputs fixed at the current configuration; baroreflex remains active in Level 2, so effective rate and tone can adjust.',
    note: 'The slope is not simply SV / 1000 because filling time and baroreflex buffering change stroke volume across the sweep.',
  },
  {
    id: 'sv-preload',
    title: 'Stroke volume vs preload',
    category: 'Input–output',
    mode: 'sweep',
    description: 'Sweep circulating blood volume to vary preload and observe forward stroke volume.',
    sweep: {
      variable: 'bloodVolume',
      min: 4300,
      max: 5700,
      steps: 12,
      metrics: ['strokeVolume'],
      yMetric: 'strokeVolume',
      xLabel: 'Circulating blood volume (mL)',
      yLabel: 'Stroke volume (mL)',
    },
    controlled: 'Heart rate, contractility, resistance, compliance, and autonomic tones fixed at current inputs.',
  },
  {
    id: 'map-svr',
    title: 'MAP vs systemic resistance',
    category: 'Input–output',
    mode: 'sweep',
    description: 'Sweep the systemic resistance input and observe the closed-loop mean arterial pressure.',
    sweep: {
      variable: 'systemicResistance',
      min: 0.5,
      max: 2.0,
      steps: 12,
      metrics: ['map', 'cardiacOutput'],
      yMetric: 'map',
      xLabel: 'Systemic resistance input (mmHg·s/mL)',
      yLabel: 'Mean arterial pressure (mmHg)',
    },
    controlled: 'Preload volume, heart rate input, contractility, and arterial compliance fixed at current inputs.',
    note: 'The simplified relation MAP ≈ CO × SVR + CVP assumes constant CO. Here CO falls as resistance rises, so the MAP slope is smaller.',
  },
  {
    id: 'resistance-radius',
    title: 'Resistance vs vessel radius',
    category: 'Input–output',
    mode: 'sweep',
    description: 'Sweep the arteriolar radius factor and compute effective systemic resistance.',
    sweep: {
      variable: 'arteriolarRadiusFactor',
      min: 0.75,
      max: 1.3,
      steps: 13,
      metrics: ['svrCalculated', 'svr'],
      yMetric: 'svrCalculated',
      xLabel: 'Arteriolar radius factor (× baseline)',
      yLabel: 'Calculated SVR (dyn·s·cm⁻⁵)',
    },
    controlled: 'Viscosity, vascular resistance inputs, and all cardiac inputs fixed at current inputs.',
    note: 'Poiseuille scaling gives R ∝ r⁻⁴ for the arteriolar segment; the curve steepens sharply at small radius.',
  },
  {
    id: 'pressure-time',
    title: 'Pressure vs time',
    category: 'Time-domain',
    mode: 'live-pressure',
    description: 'Live aortic, left ventricular, and left atrial pressures from the rolling history buffer.',
  },
  {
    id: 'flow-time',
    title: 'Flow vs time',
    category: 'Time-domain',
    mode: 'live-flow',
    description: 'Live aortic valve, mitral valve, and systemic bed flows from the rolling history buffer.',
  },
  {
    id: 'volume-time',
    title: 'Ventricular volume vs time',
    category: 'Time-domain',
    mode: 'live-volume',
    description: 'Live left and right ventricular volumes from the rolling history buffer.',
  },
  {
    id: 'pv-loop',
    title: 'Pressure–volume loops',
    category: 'Cardiac mechanics',
    mode: 'pv',
    description: 'Current left ventricular loop over the last complete beat, with the resting baseline loop dashed.',
  },
  {
    id: 'frank-starling',
    title: 'Frank–Starling curve',
    category: 'Cardiac mechanics',
    mode: 'sweep',
    description: 'Sweep blood volume and plot stroke volume against the resulting end-diastolic volume.',
    sweep: {
      variable: 'bloodVolume',
      min: 4300,
      max: 5700,
      steps: 12,
      metrics: ['edv', 'strokeVolume'],
      xMetric: 'edv',
      yMetric: 'strokeVolume',
      xLabel: 'End-diastolic volume (mL)',
      yLabel: 'Stroke volume (mL)',
    },
    controlled: 'Heart rate, contractility, afterload, and compliance fixed at current inputs; preload varies through blood volume.',
    note: 'The x-axis is calculated EDV, not an input. The slope reflects the model’s end-diastolic elastance and afterload.',
  },
  {
    id: 'ecg',
    title: 'ECG waveform',
    category: 'Time-domain',
    mode: 'live-ecg',
    description: 'Live synthetic ECG from the rolling history buffer, synchronized to the shared simulation clock.',
  },
  {
    id: 'do2-co',
    title: 'Oxygen delivery vs cardiac output',
    category: 'Oxygen transport',
    mode: 'sweep',
    description: 'Sweep intrinsic heart rate and plot oxygen delivery against the resulting cardiac output.',
    sweep: {
      variable: 'heartRate',
      min: 45,
      max: 150,
      steps: 11,
      metrics: ['cardiacOutput', 'do2'],
      xMetric: 'cardiacOutput',
      yMetric: 'do2',
      xLabel: 'Cardiac output (L/min)',
      yLabel: 'Oxygen delivery DO₂ (mL/min)',
    },
    controlled: 'Hemoglobin, PaO₂, and all vascular and cardiac inputs fixed at current inputs.',
    note: 'DO₂ = CO × CaO₂ × 10. Hemoglobin and arterial oxygen content stay fixed, so the curve is linear through the origin apart from numerical rounding.',
  },
];

const GRAPH_BY_ID = Object.fromEntries(GRAPHS.map((g) => [g.id, g])) as Record<string, GraphDef>;
const CATEGORY_ORDER = ['Input–output', 'Time-domain', 'Cardiac mechanics', 'Oxygen transport'];

interface SweepRun {
  defId: string;
  sweep: SweepResult;
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  durationMs: number;
}

/* ─────────────────────────── Sweep graph view ─────────────────────────── */

function SweepGraphView({
  def,
  run,
  stale,
  onRecompute,
}: {
  def: GraphDef;
  run: SweepRun;
  stale: boolean;
  onRecompute: () => void;
}) {
  const spec = def.sweep!;
  const chart = useMemo(() => {
    const xs = run.sweep.rows.map((r) => (spec.xMetric ? r.metrics[spec.xMetric] : r.x));
    const ys = run.sweep.rows.map((r) => r.metrics[spec.yMetric]);
    const snapshot: SimulationSnapshot = useSimulationStore.getState().snapshot;
    const currentX = spec.xMetric
      ? METRIC_DEFINITIONS[spec.xMetric].accessor(snapshot)
      : Number(run.params[spec.variable]);
    const currentY = METRIC_DEFINITIONS[spec.yMetric].accessor(snapshot);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const inRange = currentX >= lo - 1e-9 && currentX <= hi + 1e-9;
    const traces: Record<string, unknown>[] = [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: `${METRIC_DEFINITIONS[spec.yMetric].shortLabel} vs ${spec.xMetric ? METRIC_DEFINITIONS[spec.xMetric].shortLabel : PARAMETER_DEFS[spec.variable].shortLabel}`,
        x: xs,
        y: ys,
        line: { color: CHART_COLORS.venous, width: 2.2 },
        marker: { color: CHART_COLORS.venous, size: 5 },
        hovertemplate: `%{x:.4g} → %{y:.4g} ${METRIC_DEFINITIONS[spec.yMetric].unit}<extra></extra>`,
      },
    ];
    if (inRange) {
      traces.push({
        type: 'scatter',
        mode: 'markers',
        name: 'Current state',
        x: [currentX],
        y: [currentY],
        marker: {
          color: CHART_COLORS.arterial,
          size: 10,
          symbol: 'diamond',
          line: { color: '#0b111a', width: 2 },
        },
        hovertemplate: `Current: %{x:.4g} → %{y:.4g} ${METRIC_DEFINITIONS[spec.yMetric].unit}<extra></extra>`,
      });
    }
    const layout = chartLayout({
      showLegend: true,
      xTitle: spec.xLabel,
      yTitle: spec.yLabel,
      margin: { l: 58, r: 16, t: 34, b: 46 },
    });
    const csvRows = xs.map((x, i) => ({
      x: Number(x.toFixed(5)),
      y: Number(ys[i].toFixed(5)),
    }));
    return { traces, layout, csvRows };
  }, [run, spec]);

  return (
    <>
      {stale ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11px] text-warning">
          <span>The simulator inputs or fidelity changed after this graph was computed.</span>
          <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={onRecompute}>
            Recompute
          </Button>
        </div>
      ) : null}
      <GraphCard
        title={def.title}
        description={`${def.description} ${run.sweep.xs.length} steady states · ${(run.durationMs / 1000).toFixed(2)} s compute.`}
        badge={<Badge variant="venous">Sweep result</Badge>}
        data={chart.traces}
        layout={chart.layout}
        height={330}
        filename={`data-studio-${def.id}`}
        csvRows={chart.csvRows}
        csvFilename={def.id}
        ariaLabel={def.title}
        footer={
          <>
            {def.controlled} {def.note ?? ''}
          </>
        }
      />
    </>
  );
}

/* ─────────────────────────── Live graph view ─────────────────────────── */

function LiveGraphView({ def }: { def: GraphDef }) {
  const windowSeconds = 5;
  const samples = useThrottledHistory(windowSeconds, 110);
  const amp = useSimulationStore((s) => s.params.ecgAmplitude);

  const built = useMemo(() => {
    if (def.mode === 'live-pressure') {
      return {
        data: pressureTimeTraces(samples, windowSeconds, { compact: false }),
        layout: chartLayout({
          showLegend: true,
          xRange: [0, windowSeconds],
          xTitle: 'Time (s)',
          yTitle: 'Pressure (mmHg)',
          margin: { l: 54, r: 14, t: 34, b: 42 },
        }),
        csvRows: samples.map((s) => ({
          time_s: Number(s.t.toFixed(3)),
          aortic_pressure_mmhg: Number(s.pAorta.toFixed(2)),
          lv_pressure_mmhg: Number(s.pLv.toFixed(2)),
          la_pressure_mmhg: Number(s.pLa.toFixed(2)),
        })),
        footer: 'Rolling 5-second window sampled at 250 Hz by the engine, refreshed about 9 times per second for display.',
      };
    }
    if (def.mode === 'live-flow') {
      return {
        data: flowTimeTraces(samples, windowSeconds, { compact: false }),
        layout: chartLayout({
          showLegend: true,
          xRange: [0, windowSeconds],
          xTitle: 'Time (s)',
          yTitle: 'Flow (mL/s)',
          margin: { l: 54, r: 14, t: 34, b: 42 },
        }),
        csvRows: samples.map((s) => ({
          time_s: Number(s.t.toFixed(3)),
          aortic_valve_flow_ml_s: Number(s.flowAortic.toFixed(2)),
          mitral_valve_flow_ml_s: Number(s.flowMitral.toFixed(2)),
          systemic_bed_flow_ml_s: Number(s.flowSystemic.toFixed(2)),
        })),
        footer: 'Positive aortic flow is forward ejection. Mitral flow is positive into the left ventricle.',
      };
    }
    if (def.mode === 'live-volume') {
      return {
        data: volumeTimeTraces(samples, windowSeconds, { compact: false }),
        layout: chartLayout({
          showLegend: true,
          xRange: [0, windowSeconds],
          xTitle: 'Time (s)',
          yTitle: 'Volume (mL)',
          margin: { l: 54, r: 14, t: 34, b: 42 },
        }),
        csvRows: samples.map((s) => ({
          time_s: Number(s.t.toFixed(3)),
          lv_volume_ml: Number(s.vLv.toFixed(2)),
          rv_volume_ml: Number(s.vRv.toFixed(2)),
        })),
        footer: 'Chamber volumes are integrated by RK4 and conserved across the network.',
      };
    }
    if (def.mode === 'live-ecg') {
      return {
        data: ecgTraces(samples, windowSeconds, { compact: false }),
        layout: chartLayout({
          xRange: [0, windowSeconds],
          yRange: [-0.32 * amp, 1.42 * amp],
          xTitle: 'Time (s)',
          yTitle: 'Synthetic ECG (mV)',
          margin: { l: 50, r: 14, t: 14, b: 42 },
        }),
        csvRows: samples.map((s) => ({
          time_s: Number(s.t.toFixed(3)),
          ecg_mv: Number(s.ecg.toFixed(4)),
        })),
        footer: 'Generated by the synthetic educational ECG model on the shared simulation clock. Not a recorded or diagnostic ECG.',
      };
    }
    // PV loop
    const beat = extractLastCycle(samples);
    const baseline = getBaselineAnalysis().waveforms;
    return {
      data: pvLoopTraces(beat, {
        compact: false,
        baseline: { vLv: baseline.vLv, pLv: baseline.pLv, label: 'Resting baseline loop' },
      }),
      layout: pvLoopLayout({ compact: false, showLegend: true }),
      csvRows: beat.map((s, i) => ({
        cycle_fraction: Number((i / Math.max(1, beat.length - 1)).toFixed(4)),
        lv_volume_ml: Number(s.vLv.toFixed(2)),
        lv_pressure_mmhg: Number(s.pLv.toFixed(2)),
      })),
      footer: 'Current beat is bounded by two successive isovolumetric contraction onsets. The dashed loop is the resting baseline.',
    };
  }, [samples, def.mode, amp]);

  return (
    <GraphCard
      title={def.title}
      description={def.description}
      badge={<Badge variant="success">{def.mode === 'live-ecg' ? 'Synthetic · live' : 'Live'}</Badge>}
      data={built.data}
      layout={built.layout}
      height={330}
      filename={`data-studio-${def.id}`}
      csvRows={built.csvRows}
      csvFilename={def.id}
      ariaLabel={def.title}
      footer={built.footer}
    />
  );
}

/* ─────────────────────────── Tab ─────────────────────────── */

export function GraphLibraryTab() {
  const [activeId, setActiveId] = useState('hr-co');
  const active = GRAPH_BY_ID[activeId] ?? GRAPHS[0];
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const [run, setRun] = useState<SweepRun | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const def = GRAPH_BY_ID[activeId];
    if (!def || def.mode !== 'sweep' || !def.sweep) {
      setRun(null);
      setRunning(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setRunning(true);
    setError(null);
    setRun(null);
    const timer = window.setTimeout(() => {
      try {
        const state = useSimulationStore.getState();
        const started = performance.now();
        const sweep = runParameterSweep({
          parameters: state.params,
          fidelity: state.fidelity,
          variable: def.sweep!.variable,
          min: def.sweep!.min,
          max: def.sweep!.max,
          steps: def.sweep!.steps,
          metrics: def.sweep!.metrics,
        });
        if (!cancelled) {
          setRun({
            defId: def.id,
            sweep,
            params: state.params,
            fidelity: state.fidelity,
            durationMs: performance.now() - started,
          });
          setRunning(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'The graph computation failed.');
          setRunning(false);
        }
      }
    }, 40);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeId, nonce]);

  const stale =
    active.mode === 'sweep' && run !== null && (run.params !== params || run.fidelity !== fidelity);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Card className="h-fit p-3.5 xl:col-span-3">
        <div className="flex items-center gap-2 px-1.5 pb-2">
          <LineChart className="size-4 text-muted" />
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Graph library</h2>
        </div>
        <div className="max-h-[640px] space-y-3 overflow-y-auto pr-0.5">
          {CATEGORY_ORDER.map((category) => (
            <div key={category}>
              <p className="label-caps px-1.5 pb-1.5">{category}</p>
              <div className="space-y-1">
                {GRAPHS.filter((g) => g.category === category).map((g) => {
                  const isActive = g.id === activeId;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setActiveId(g.id)}
                      aria-pressed={isActive}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-[11.5px] font-medium transition-colors',
                        isActive
                          ? 'border-venous/45 bg-venous/10 text-ink'
                          : 'border-transparent text-muted hover:bg-card-2/70 hover:text-ink',
                      )}
                    >
                      <span className="min-w-0 truncate">{g.title}</span>
                      <span
                        className={cn(
                          'shrink-0 rounded px-1 py-0.5 text-[9px] font-medium uppercase tracking-[0.04em]',
                          g.mode === 'sweep'
                            ? 'bg-warning/10 text-warning'
                            : 'bg-positive/10 text-positive',
                        )}
                      >
                        {g.mode === 'sweep' ? 'sweep' : 'live'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 px-1.5 text-[10px] leading-relaxed text-faint">
          Sweep graphs run the current simulator configuration through steady state at each point.
          Live graphs read the engine’s rolling history buffer.
        </p>
      </Card>

      <div className="min-w-0 xl:col-span-9">
        {active.mode === 'sweep' ? (
          running ? (
            <Card className="flex flex-col items-center justify-center px-6 py-20 text-center" role="status">
              <RefreshCw className="size-5 animate-spin text-venous" />
              <p className="mt-3 text-sm font-medium text-ink">Computing {active.title.toLowerCase()}…</p>
              <p className="mt-1 text-xs text-muted">
                Evaluating {active.sweep?.steps} steady states from the current configuration.
              </p>
            </Card>
          ) : error ? (
            <Card className="border-arterial/35 p-5" role="alert">
              <p className="text-sm font-medium text-ink">Graph computation failed.</p>
              <p className="mt-1 text-xs text-muted">{error}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => setNonce((n) => n + 1)}>
                Try again
              </Button>
            </Card>
          ) : run && run.defId === active.id ? (
            <>
              <div className="mb-3 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-[11.5px]"
                  onClick={() => setNonce((n) => n + 1)}
                >
                  <RefreshCw className="size-3" />
                  Recompute from current inputs
                </Button>
              </div>
              <SweepGraphView def={active} run={run} stale={stale} onRecompute={() => setNonce((n) => n + 1)} />
            </>
          ) : null
        ) : (
          <LiveGraphView key={active.id} def={active} />
        )}
      </div>
    </div>
  );
}
