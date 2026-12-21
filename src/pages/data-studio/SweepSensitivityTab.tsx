import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Download, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/primitives';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { InfoTip } from '@/components/ui/tooltip';
import { GraphCard } from '@/components/charts/GraphCard';
import { CHART_COLORS, chartLayout } from '@/components/charts/chartBuilders';
import {
  METRIC_DEFINITIONS,
  METRIC_KEYS,
  computeSensitivityRanking,
  computeStats,
  describeElasticity,
  runParameterSweep,
  type MetricKey,
  type SensitivityResult,
  type SweepResult,
} from '@/engine/analysis';
import { DEFAULT_PARAMETERS, PARAMETER_DEFS, SIMULATION_PARAMETER_KEYS } from '@/engine/parameters';
import type { CardiovascularParameters, ModelFidelity, ParameterKey } from '@/engine/types';
import { useSimulationStore } from '@/store/useSimulationStore';
import { downloadCsv, downloadJson, safeFilename } from '@/utils/download';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

const NUMERIC_KEYS = SIMULATION_PARAMETER_KEYS.filter(
  (key) => typeof DEFAULT_PARAMETERS[key] === 'number',
);

/* ─────────────────────────── Parameter sweep ─────────────────────────── */

interface SweepRun {
  sweep: SweepResult;
  variable: ParameterKey;
  metric: MetricKey;
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  currentX: number;
  currentY: number;
}

function ParameterSweepTool() {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);

  const [variable, setVariable] = useState<ParameterKey>('arteriolarRadiusFactor');
  const [metric, setMetric] = useState<MetricKey>('map');
  const [minValue, setMinValue] = useState('0.75');
  const [maxValue, setMaxValue] = useState('1.3');
  const [steps, setSteps] = useState(13);
  const [run, setRun] = useState<SweepRun | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoRan = useRef(false);

  const varDef = PARAMETER_DEFS[variable];
  const metricDef = METRIC_DEFINITIONS[metric];
  const isStale =
    run !== null &&
    (run.params !== params ||
      run.fidelity !== fidelity ||
      run.metric !== metric ||
      run.variable !== variable);

  const execute = () => {
    if (running) return;
    const loRaw = Number(minValue);
    const hiRaw = Number(maxValue);
    if (!Number.isFinite(loRaw) || !Number.isFinite(hiRaw)) {
      setError('Enter finite numeric bounds.');
      return;
    }
    const def = PARAMETER_DEFS[variable];
    if (loRaw < def.min || hiRaw > def.max) {
      setError(`Bounds must lie inside the allowed ${def.label} range: ${def.min}–${def.max} ${def.unit}.`);
      return;
    }
    if (Math.abs(hiRaw - loRaw) < 1e-9) {
      setError('Minimum and maximum must differ.');
      return;
    }
    const lo = Math.min(loRaw, hiRaw);
    const hi = Math.max(loRaw, hiRaw);
    setRunning(true);
    setError(null);
    window.setTimeout(() => {
      try {
        const state = useSimulationStore.getState();
        const result = runParameterSweep({
          parameters: state.params,
          fidelity: state.fidelity,
          variable,
          min: lo,
          max: hi,
          steps,
          metrics: [metric],
        });
        setRun({
          sweep: result,
          variable,
          metric,
          params: state.params,
          fidelity: state.fidelity,
          currentX: Number(state.params[variable]),
          currentY: METRIC_DEFINITIONS[metric].accessor(state.snapshot),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The sweep failed.');
      } finally {
        setRunning(false);
      }
    }, 40);
  };

  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    execute();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVariable = (next: ParameterKey) => {
    setVariable(next);
    const def = PARAMETER_DEFS[next];
    setMinValue(String(def.min));
    setMaxValue(String(def.max));
    setRun(null);
    setError(null);
  };

  const { data, layout, csvRows } = useMemo(() => {
    if (!run) return { data: [] as Record<string, unknown>[], layout: {}, csvRows: [] as Record<string, unknown>[] };
    const vDef = PARAMETER_DEFS[run.variable];
    const mDef = METRIC_DEFINITIONS[run.metric];
    const xs = run.sweep.xs;
    const ys = run.sweep.rows.map((r) => r.metrics[run.metric]);
    const traces: Record<string, unknown>[] = [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: `${mDef.shortLabel} vs ${vDef.shortLabel}`,
        x: xs,
        y: ys,
        line: { color: CHART_COLORS.venous, width: 2.2 },
        marker: { color: CHART_COLORS.venous, size: 5 },
        hovertemplate: `${vDef.label} %{x:.4g} ${vDef.unit} → ${mDef.label} %{y:.4g} ${mDef.unit}<extra></extra>`,
      },
    ];
    if (run.currentX >= xs[0] - 1e-9 && run.currentX <= xs[xs.length - 1] + 1e-9) {
      traces.push({
        type: 'scatter',
        mode: 'markers',
        name: 'Current simulation',
        x: [run.currentX],
        y: [run.currentY],
        marker: { color: CHART_COLORS.arterial, size: 10, symbol: 'diamond', line: { color: '#0b111a', width: 2 } },
        hovertemplate: `Current: %{x:.4g} ${vDef.unit} → %{y:.4g} ${mDef.unit}<extra></extra>`,
      });
    }
    return {
      data: traces,
      layout: chartLayout({
        showLegend: true,
        xTitle: `${vDef.label} (${vDef.unit})`,
        yTitle: `${mDef.label} (${mDef.unit})`,
        margin: { l: 58, r: 16, t: 34, b: 46 },
      }),
      csvRows: xs.map((x, i) => ({
        [run.variable]: Number(x.toFixed(5)),
        [run.metric]: Number(ys[i].toFixed(4)),
      })),
    };
  }, [run]);

  const ys = run ? run.sweep.rows.map((r) => r.metrics[run.metric]) : [];
  const xs = run?.sweep.xs ?? [];
  const stats = useMemo(() => computeStats(xs, ys), [run]);

  const exportJson = () => {
    if (!run) return;
    downloadJson(
      {
        generatedAt: new Date().toISOString(),
        type: 'data-studio-parameter-sweep',
        variable: run.variable,
        metric: run.metric,
        fidelity: run.fidelity,
        baseParameters: run.params,
        points: xs.map((x, i) => ({ x, y: ys[i] })),
        stats,
      },
      `cardiosim-sweep-${safeFilename(run.variable)}-${safeFilename(run.metric)}.json`,
    );
    toast.success('Sweep exported as JSON.');
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Card className="h-fit p-4 sm:p-5 xl:col-span-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted" />
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Parameter sweep</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Vary one input across a range and evaluate the steady state at every step. All other inputs
          stay fixed at the current simulator configuration.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ds-sweep-var">
              Independent variable
            </label>
            <Select value={variable} onValueChange={(v) => handleVariable(v as ParameterKey)}>
              <SelectTrigger id="ds-sweep-var" className="h-9" aria-label="Sweep independent variable">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NUMERIC_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {PARAMETER_DEFS[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ds-sweep-min">
                Minimum
              </label>
              <Input
                id="ds-sweep-min"
                type="number"
                value={minValue}
                step={varDef.step}
                onChange={(e) => setMinValue(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ds-sweep-max">
                Maximum
              </label>
              <Input
                id="ds-sweep-max"
                type="number"
                value={maxValue}
                step={varDef.step}
                onChange={(e) => setMaxValue(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-faint">
            Allowed: {varDef.min}–{varDef.max} {varDef.unit}. Current value{' '}
            <span className="mono text-muted">{Number(params[variable]).toFixed(varDef.digits ?? 2)}</span>.
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink" htmlFor="ds-sweep-steps">
              Steps: <span className="mono">{steps}</span>
            </label>
            <input
              id="ds-sweep-steps"
              type="range"
              min={5}
              max={31}
              step={1}
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-venous"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ds-sweep-metric">
              Dependent variable
            </label>
            <Select value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
              <SelectTrigger id="ds-sweep-metric" className="h-9" aria-label="Sweep dependent variable">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METRIC_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {METRIC_DEFINITIONS[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="h-10 w-full" onClick={execute} disabled={running}>
            {running ? <RefreshCw className="size-4 animate-spin" /> : <SlidersHorizontal className="size-4" />}
            {running ? 'Running sweep…' : 'Run sweep'}
          </Button>
          {error ? (
            <p className="rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[11px] leading-relaxed text-warning" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </Card>

      <div className="flex min-w-0 flex-col gap-4 xl:col-span-9">
        {running ? (
          <Card className="flex flex-col items-center justify-center px-6 py-20 text-center" role="status">
            <RefreshCw className="size-5 animate-spin text-venous" />
            <p className="mt-3 text-sm font-medium text-ink">Evaluating {steps} steady states…</p>
            <p className="mt-1 text-xs text-muted">Each point runs a 10 s warm-up in the central engine.</p>
          </Card>
        ) : run ? (
          <>
            {isStale ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11px] text-warning">
                <span>The simulator inputs, fidelity, variable, or selected metric changed after this sweep.</span>
                <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={execute}>
                  Re-run sweep
                </Button>
              </div>
            ) : null}
            <GraphCard
              title={`${metricDef.label} vs ${varDef.label}`}
              description={`${run.sweep.xs.length} steady states · ${(run.sweep.durationMs / 1000).toFixed(2)} s compute · current configuration held fixed apart from the swept input.`}
              badge={<Badge variant="venous">Sweep result</Badge>}
              data={data}
              layout={layout}
              height={300}
              filename={`sweep-${run.variable}-${run.metric}`}
              csvRows={csvRows}
              csvFilename={`sweep-${run.variable}-${run.metric}`}
              ariaLabel={`${metricDef.label} versus ${varDef.label} parameter sweep`}
            />
            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-[13px] font-semibold text-ink">Descriptive statistics & linear fit</h3>
                  <InfoTip side="top">
                    Mean and standard deviation use the n denominator. RMSE and MAE compare each swept
                    point with the ordinary least-squares line through all points.
                  </InfoTip>
                </div>
                <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={exportJson}>
                  <Download className="size-3" />
                  Export JSON
                </Button>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: 'Points (n)', value: String(stats.n), unit: '' },
                  { label: 'Mean output', value: stats.meanY.toFixed(metricDef.digits), unit: metricDef.unit },
                  { label: 'Std. deviation', value: stats.stdY.toFixed(metricDef.digits), unit: metricDef.unit },
                  { label: 'Minimum', value: stats.minY.toFixed(metricDef.digits), unit: metricDef.unit },
                  { label: 'Maximum', value: stats.maxY.toFixed(metricDef.digits), unit: metricDef.unit },
                  { label: 'Slope', value: stats.slope.toExponential(3), unit: `${metricDef.unit}/${varDef.unit}` },
                  { label: 'Intercept', value: stats.intercept.toFixed(3), unit: metricDef.unit },
                  { label: 'Correlation r', value: stats.correlation.toFixed(4), unit: '' },
                  { label: 'R²', value: stats.rSquared.toFixed(4), unit: '' },
                  { label: 'RMSE / MAE', value: `${stats.rmse.toFixed(3)} / ${stats.mae.toFixed(3)}`, unit: metricDef.unit },
                ].map((row) => (
                  <div key={row.label} className="border-b border-line-soft py-2">
                    <dt className="text-[10px] font-medium uppercase tracking-[0.06em] text-faint">{row.label}</dt>
                    <dd className="mono mt-1 text-[11.5px] font-medium text-ink">
                      {row.value}
                      {row.unit ? <span className="ml-1 font-sans text-[9px] font-normal text-faint">{row.unit}</span> : null}
                    </dd>
                  </div>
                ))}
              </dl>
              {run.sweep.xs.length > 2 ? (
                <p className="mt-3 text-[11px] leading-relaxed text-muted">
                  Linear trend: {metricDef.label} changes by {stats.slope.toExponential(3)} {metricDef.unit}{' '}
                  per unit of {varDef.label} over the swept range. R² = {stats.rSquared.toFixed(4)}. A low
                  R² means the response is noticeably nonlinear in this range.
                </p>
              ) : null}
            </Card>
          </>
        ) : (
          <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm font-medium text-ink">No sweep has been run yet.</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
              Choose an independent variable, a range, and a dependent metric, then run the sweep.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────── Sensitivity ranking ─────────────────────────── */

interface SensitivityRun {
  results: SensitivityResult[];
  metric: MetricKey;
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
}

function SensitivityTool() {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const [metric, setMetric] = useState<MetricKey>('map');
  const [run, setRun] = useState<SensitivityRun | null>(null);
  const [selectedVar, setSelectedVar] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metricDef = METRIC_DEFINITIONS[metric];
  const isStale = run !== null && (run.params !== params || run.fidelity !== fidelity || run.metric !== metric);

  const execute = () => {
    if (running) return;
    setRunning(true);
    setError(null);
    window.setTimeout(() => {
      try {
        const state = useSimulationStore.getState();
        const results = computeSensitivityRanking({
          parameters: state.params,
          fidelity: state.fidelity,
          metric,
          deltaFraction: 0.03,
        });
        setRun({ results, metric, params: state.params, fidelity: state.fidelity });
        setSelectedVar(results[0]?.variable ?? null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The sensitivity analysis failed.');
      } finally {
        setRunning(false);
      }
    }, 40);
  };

  const selected = run?.results.find((r) => r.variable === selectedVar) ?? run?.results[0] ?? null;
  const maxAbs = run ? Math.max(...run.results.map((r) => Math.abs(r.elasticity)), 1e-9) : 1;

  const exportRanking = () => {
    if (!run) return;
    downloadCsv(
      run.results.map((r, i) => ({
        rank: i + 1,
        variable: r.variable,
        input: r.variableLabel,
        input_unit: r.variableUnit,
        output: r.metricLabel,
        output_unit: r.metricUnit,
        elasticity: Number(r.elasticity.toFixed(5)),
        sensitivity: Number(r.sensitivity.toExponential(5)),
        x: Number(r.x.toFixed(5)),
        delta_x: Number(r.deltaX.toFixed(6)),
        y_low: Number(r.yLow.toFixed(5)),
        y_base: Number(r.yBase.toFixed(5)),
        y_high: Number(r.yHigh.toFixed(5)),
      })),
      `cardiosim-sensitivity-${safeFilename(run.metric)}.csv`,
    );
    toast.success('Sensitivity ranking exported as CSV.');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="size-4 text-muted" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                Local sensitivity analysis
              </h2>
              <InfoTip side="top">
                Central finite differences: S_x ≈ [Y(X + ΔX) − Y(X − ΔX)] / (2ΔX). ΔX is 3% of the
                current input value, clipped to the allowed parameter range. Elasticity is the
                dimensionless form S_x × (X / Y).
              </InfoTip>
            </div>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted">
              Rank how strongly each numeric input influences one output around the current operating
              point. Each input uses three steady-state runs: nominal, X − ΔX, and X + ΔX.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-[10.5px] font-medium text-faint" htmlFor="sens-metric">
                Output metric
              </label>
              <Select value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
                <SelectTrigger id="sens-metric" className="h-9 w-[200px]" aria-label="Sensitivity output metric">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METRIC_KEYS.map((key) => (
                    <SelectItem key={key} value={key}>
                      {METRIC_DEFINITIONS[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="h-9" onClick={execute} disabled={running}>
              {running ? <RefreshCw className="size-4 animate-spin" /> : <Activity className="size-4" />}
              {running ? 'Computing…' : 'Run sensitivity ranking'}
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[10.5px]">
          <span className="rounded-lg border border-line-soft bg-surface/60 px-2.5 py-1.5 font-mono text-[#c8d4e3]">
            S_x ≈ [Y(X + ΔX) − Y(X − ΔX)] / (2ΔX)
          </span>
          <span className="rounded-lg border border-line-soft bg-surface/60 px-2.5 py-1.5 font-mono text-[#c8d4e3]">
            Elasticity = S_x · (X / Y)
          </span>
        </div>
        {error ? (
          <p className="mt-3 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[11px] text-warning" role="alert">
            {error}
          </p>
        ) : null}
      </Card>

      {running ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center" role="status">
          <RefreshCw className="size-5 animate-spin text-venous" />
          <p className="mt-3 text-sm font-medium text-ink">Computing local sensitivities…</p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            Evaluating three steady states per eligible input (about 17 inputs). This may take a few
            seconds on slower devices.
          </p>
        </Card>
      ) : !run ? (
        <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl border border-line bg-card-2 text-muted">
            <Activity className="size-5" />
          </div>
          <h3 className="mt-3 text-[15px] font-semibold text-ink">No sensitivity ranking yet</h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
            Pick an output metric and run the ranking. Inputs at zero (for example, regurgitation at
            rest) are skipped because a relative perturbation is undefined there.
          </p>
        </Card>
      ) : (
        <>
          {isStale ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11px] text-warning">
              <span>The simulator inputs, fidelity, or selected metric changed after this ranking.</span>
              <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={execute}>
                Re-run ranking
              </Button>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Card className="p-4 sm:p-5 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[13px] font-semibold text-ink">
                    Inputs ranked by |elasticity| for {run.results[0]?.metricLabel ?? metricDef.label}
                  </h3>
                  <p className="mt-0.5 text-[10.5px] text-faint">
                    {run.results.length} eligible inputs · ΔX = 3% of current value ·{' '}
                    {run.fidelity === 'coupled' ? 'Level 2 coupled' : 'Level 1 lumped'} model
                  </p>
                </div>
                <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={exportRanking}>
                  <Download className="size-3" />
                  Export CSV
                </Button>
              </div>

              <div className="mt-3 max-h-[520px] overflow-y-auto pr-1">
                <table className="w-full text-left">
                  <thead className="sticky top-0 z-10 bg-card text-[10px] uppercase tracking-[0.06em] text-faint">
                    <tr className="border-b border-line">
                      <th className="py-2 pr-2 font-medium">#</th>
                      <th className="py-2 pr-2 font-medium">Input</th>
                      <th className="py-2 pr-2 font-medium">Elasticity (bar) · S_x</th>
                    </tr>
                  </thead>
                  <tbody>
                    {run.results.map((r, i) => {
                      const isSelected = selected?.variable === r.variable;
                      const width = Math.max(2, (Math.abs(r.elasticity) / maxAbs) * 100);
                      return (
                        <tr
                          key={r.variable}
                          onClick={() => setSelectedVar(r.variable)}
                          className={cn(
                            'cursor-pointer border-b border-line-soft transition-colors last:border-b-0',
                            isSelected ? 'bg-venous/[0.07]' : 'hover:bg-card-2/50',
                          )}
                        >
                          <td className="mono w-7 py-2 pr-2 text-[10.5px] text-faint">{i + 1}</td>
                          <td className="py-2 pr-2">
                            <button
                              type="button"
                              onClick={() => setSelectedVar(r.variable)}
                              aria-pressed={isSelected}
                              className="text-left text-[11.5px] font-medium text-ink"
                            >
                              {r.variableLabel}
                            </button>
                            <p className="text-[9.5px] text-faint">{r.variableUnit}</p>
                          </td>
                          <td className="py-2 pr-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#223044]">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${width}%`,
                                    backgroundColor: r.elasticity >= 0 ? '#F06469' : '#5799E8',
                                  }}
                                />
                              </div>
                              <span className="mono w-[58px] shrink-0 text-right text-[10.5px] font-medium text-ink">
                                {r.elasticity >= 0 ? '+' : '−'}
                                {Math.abs(r.elasticity).toFixed(3)}
                              </span>
                            </div>
                            <p className="mono mt-0.5 text-right text-[9.5px] text-faint">
                              S = {r.sensitivity.toExponential(2)} {r.metricUnit}/{r.variableUnit.includes('×') ? '×' : r.variableUnit.split(' ')[0] || 'unit'}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-2.5 text-[10px] leading-relaxed text-faint">
                Bars use absolute elasticity for length. Arterial-colored bars are positive (input and
                output move together); venous-colored bars are negative (they move in opposite
                directions). This is a local linearization, not a global ranking across all states.
              </p>
            </Card>

            {selected ? (
              <Card className="p-4 sm:p-5 xl:col-span-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="label-caps">Selected input</p>
                    <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.015em] text-ink">
                      {selected.variableLabel}
                    </h3>
                    <p className="mt-0.5 text-[10.5px] text-faint">
                      Effect on {selected.metricLabel} ({selected.metricUnit})
                    </p>
                  </div>
                  <Badge variant={selected.elasticity >= 0 ? 'arterial' : 'venous'}>
                    {selected.elasticity >= 0 ? 'positive' : 'negative'} elasticity
                  </Badge>
                </div>

                <p className="mt-3 rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5 text-[11.5px] leading-relaxed text-[#c7d2e0]">
                  {describeElasticity(selected.elasticity)}
                </p>

                <dl className="mt-3 grid grid-cols-2 gap-x-4">
                  {[
                    { label: 'Operating input X', value: `${selected.x.toFixed(4)} ${selected.variableUnit}` },
                    { label: 'Half-span ΔX', value: selected.deltaX.toFixed(5) },
                    { label: `Y at X − ΔX`, value: `${selected.yLow.toFixed(4)} ${selected.metricUnit}` },
                    { label: 'Y at X (nominal)', value: `${selected.yBase.toFixed(4)} ${selected.metricUnit}` },
                    { label: `Y at X + ΔX`, value: `${selected.yHigh.toFixed(4)} ${selected.metricUnit}` },
                    { label: 'Finite-difference S_x', value: selected.sensitivity.toExponential(4) },
                    { label: 'Dimensionless elasticity', value: selected.elasticity.toFixed(4) },
                    { label: 'Formula check', value: `${((selected.yHigh - selected.yLow) / (2 * selected.deltaX)).toExponential(3)} ≈ S_x` },
                  ].map((row) => (
                    <div key={row.label} className="border-b border-line-soft py-2">
                      <dt className="text-[10px] text-faint">{row.label}</dt>
                      <dd className="mono mt-1 break-words text-[11px] font-medium text-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>

                <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
                  X is the input at the time the ranking ran, not the live value. Elasticity is
                  dimensionless: a 1% change in this input is associated with roughly a{' '}
                  {Math.abs(selected.elasticity).toFixed(2)}% change in the output near this operating
                  point. Use the sweep tool above to check nonlinearity over a wider range.
                </p>
              </Card>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export function SweepSensitivityTab() {
  return (
    <div className="space-y-6">
      <ParameterSweepTool />
      <SensitivityTool />
    </div>
  );
}

