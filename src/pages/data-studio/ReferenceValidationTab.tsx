import { useMemo, useRef, useState } from 'react';
import { Download, FileUp, FlaskConical, Info, RefreshCw, Upload } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/primitives';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GraphCard } from '@/components/charts/GraphCard';
import { CHART_COLORS, chartLayout } from '@/components/charts/chartBuilders';
import {
  REFERENCE_SIGNALS,
  validateAgainstReference,
  type ReferenceSignal,
  type ReferenceValidationResult,
} from '@/engine/analysis';
import type { SimulationSnapshot } from '@/engine/types';
import { useSimulationStore } from '@/store/useSimulationStore';
import { runSteadyCached } from '@/utils/experimentRunner';
import { downloadCsv, parseReferenceCsv } from '@/utils/download';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

const SOURCE_OPTIONS = [
  'User-supplied recorded data',
  'Published reference model output',
  'Simulated data (synthetic)',
  'Unknown / not documented',
];

interface ValidationRun {
  validation: ReferenceValidationResult;
  signal: ReferenceSignal;
  points: { phase: number; value: number }[];
  sourceLabel: string;
  referenceName: string;
  simulatedSnapshot: SimulationSnapshot;
  cycleRef: ReturnType<typeof runSteadyCached>;
}

export function ReferenceValidationTab() {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const scenarioId = useSimulationStore((s) => s.scenarioId);

  const loop = useMemo(() => runSteadyCached(params, fidelity), [params, fidelity]);

  const [signal, setSignal] = useState<ReferenceSignal>('pAorta');
  const [sourceLabel, setSourceLabel] = useState(SOURCE_OPTIONS[0]);
  const [referenceName, setReferenceName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [run, setRun] = useState<ValidationRun | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const signalMeta = REFERENCE_SIGNALS.find((s) => s.key === signal)!;
  const stale = run !== null && (run.cycleRef !== loop || run.signal !== signal);

  const resetResult = () => {
    setRun(null);
    setError(null);
  };

  const compareWith = (
    text: string,
    sig: ReferenceSignal,
    source: string,
    name: string,
  ) => {
    if (running) return;
    setRunning(true);
    setError(null);
    window.setTimeout(() => {
      try {
        const points = parseReferenceCsv(text).slice(0, 2000);
        if (points.length < 5) {
          setError(
            'Could not find at least 5 numeric rows. Provide two columns: phase (0–1, or time that will be normalized) and value.',
          );
          setRun(null);
          setRunning(false);
          return;
        }
        const state = useSimulationStore.getState();
        let currentLoop: ReturnType<typeof runSteadyCached>;
        try {
          currentLoop = runSteadyCached(state.params, state.fidelity);
        } catch {
          currentLoop = loop;
        }
        const validation = validateAgainstReference(currentLoop.waveforms, points, sig);
        setRun({
          validation,
          signal: sig,
          points,
          sourceLabel: source,
          referenceName: name.trim() || 'Unnamed reference series',
          simulatedSnapshot: currentLoop.snapshot,
          cycleRef: currentLoop,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Validation failed.');
        setRun(null);
      } finally {
        setRunning(false);
      }
    }, 40);
  };

  const handleCompare = () => {
    if (!csvText.trim()) {
      setError('Paste reference data or load a CSV file first.');
      return;
    }
    compareWith(csvText, signal, sourceLabel, referenceName);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Reference files are limited to 2 MB for this browser tool.');
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setReferenceName(file.name);
      setError(null);
      setRun(null);
    } catch {
      setError('Could not read that file as text.');
    }
  };

  const loadDemo = () => {
    const wf = loop.waveforms;
    const values = wf[signal] as number[];
    const step = Math.max(1, Math.floor(wf.cycleFraction.length / 40));
    const lines = ['phase,value'];
    for (let i = 0; i < wf.cycleFraction.length; i += step) {
      lines.push(`${wf.cycleFraction[i].toFixed(4)},${values[i].toFixed(3)}`);
    }
    const text = lines.join('\n');
    const demoSource = 'Simulated data (synthetic)';
    setCsvText(text);
    setSourceLabel(demoSource);
    setReferenceName('Demo points sampled from the current simulated cycle');
    setSignal(signal);
    compareWith(text, signal, demoSource, 'Demo points sampled from the current simulated cycle');
  };

  const clearAll = () => {
    setCsvText('');
    setReferenceName('');
    setRun(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const exportValidationCsv = () => {
    if (!run) return;
    downloadCsv(
      run.validation.points.map((p) => ({
        phase: Number(p.phase.toFixed(4)),
        reference: Number(p.reference.toFixed(4)),
        simulated: Number(p.simulated.toFixed(4)),
        difference_sim_minus_ref: Number(p.difference.toFixed(4)),
      })),
      'cardiosim-validation-comparison.csv',
    );
    toast.success('Validation table exported as CSV.');
  };

  const chartData = useMemo(() => {
    if (!run) return { overlay: [] as Record<string, unknown>[], difference: [] as Record<string, unknown>[] };
    // Always plot the cycle that was captured with this comparison, never the live one.
    const wf = run.cycleRef.waveforms;
    const overlay = [
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Simulated cycle',
        x: wf.cycleFraction,
        y: wf[run.signal] as number[],
        line: { color: CHART_COLORS.arterial, width: 2.1 },
        hovertemplate: '%{x:.3f}, %{y:.2f}<extra>Simulated</extra>',
      },
      {
        type: 'scatter',
        mode: 'markers',
        name: 'Reference points',
        x: run.validation.points.map((p) => p.phase),
        y: run.validation.points.map((p) => p.reference),
        marker: {
          color: CHART_COLORS.positive,
          size: Math.max(4, Math.min(7, 900 / Math.max(20, run.validation.points.length))),
          line: { color: '#0b111a', width: 0.8 },
        },
        hovertemplate: '%{x:.3f}, %{y:.2f}<extra>Reference</extra>',
      },
    ];
    const difference = [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Simulated − reference',
        x: run.validation.points.map((p) => p.phase),
        y: run.validation.points.map((p) => p.difference),
        line: { color: CHART_COLORS.warning, width: 1.5 },
        marker: { color: CHART_COLORS.warning, size: 4 },
        hovertemplate: '%{x:.3f}, %{y:.2f}<extra>Difference</extra>',
      },
    ];
    return { overlay, difference };
  }, [run]);

  const overlayLayout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xRange: [0, 1],
        xTitle: 'Cycle phase',
        yTitle: `${signalMeta.label} (${signalMeta.unit})`,
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [signalMeta],
  );

  const diffLayout = useMemo(
    () =>
      chartLayout({
        xRange: [0, 1],
        xTitle: 'Cycle phase',
        yTitle: 'Difference (simulated − reference)',
        margin: { l: 54, r: 14, t: 14, b: 44 },
        shapes: [
          {
            type: 'line',
            xref: 'paper',
            x0: 0,
            x1: 1,
            yref: 'y',
            y0: 0,
            y1: 0,
            line: { color: '#3d5370', width: 1, dash: 'dot' },
          },
        ],
      }),
    [],
  );

  const runSignalMeta = run
    ? REFERENCE_SIGNALS.find((s) => s.key === run.signal) ?? signalMeta
    : signalMeta;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Inputs */}
      <Card className="h-fit p-4 sm:p-5 xl:col-span-4">
        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 text-muted" />
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Reference validation</h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Compare one aligned simulated cycle with a reference series. CardioSim does not bundle
          patient recordings; you provide the data and identify its source.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ref-signal">
              Simulated signal
            </label>
            <Select value={signal} onValueChange={(v) => setSignal(v as ReferenceSignal)}>
              <SelectTrigger id="ref-signal" className="h-9" aria-label="Reference signal">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REFERENCE_SIGNALS.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.label} ({s.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ref-source">
              Reference data type
            </label>
            <Select value={sourceLabel} onValueChange={setSourceLabel}>
              <SelectTrigger id="ref-source" className="h-9" aria-label="Reference data type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SOURCE_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="ref-name">
              Dataset name or citation
            </label>
            <Input
              id="ref-name"
              value={referenceName}
              onChange={(e) => setReferenceName(e.target.value)}
              placeholder="e.g., PhysioNet record ID or lab dataset"
              className="h-9 text-xs"
              maxLength={120}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="block text-xs font-medium text-ink" htmlFor="ref-csv">
                Reference series (CSV)
              </label>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-venous transition-colors hover:text-[#9cc9f7]"
              >
                <FileUp className="size-3" />
                Load file
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
            </div>
            <Textarea
              id="ref-csv"
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                resetResult();
              }}
              placeholder={`phase,value\n0.00,${signal === 'ecg' ? '0.020' : '78.5'}\n0.05,${signal === 'ecg' ? '0.030' : '80.2'}\n…`}
              className="min-h-[150px] font-mono text-[11px]"
              aria-label="Reference series CSV text"
            />
            <p className="mt-1.5 text-[10px] leading-relaxed text-faint">
              Two columns: cycle phase 0–1 (or time that is normalized) and value in{' '}
              <span className="text-muted">{signalMeta.unit}</span>. Header rows are skipped. Up to
              2,000 points are used, interpolated onto the simulated cycle.
            </p>
          </div>

          {error ? (
            <p className="rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[11px] leading-relaxed text-warning" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button className="h-9 flex-1" onClick={handleCompare} disabled={running || !csvText.trim()}>
              {running ? <RefreshCw className="size-4 animate-spin" /> : <Upload className="size-4" />}
              {running ? 'Comparing…' : 'Compare with simulation'}
            </Button>
            <Button variant="secondary" size="sm" className="h-9" onClick={loadDemo} disabled={running}>
              Load simulated demo
            </Button>
            <Button variant="ghost" size="icon" className="size-9" onClick={clearAll} aria-label="Clear reference data">
              <RefreshCw className="size-3.5" />
            </Button>
          </div>

          <div className="rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5 text-[10.5px] leading-relaxed text-faint">
            <span className="text-muted">Simulated cycle used:</span>{' '}
            {fidelity === 'coupled' ? 'Level 2 coupled' : 'Level 1 lumped'} model · scenario{' '}
            <span className="text-muted">{scenarioId}</span> · 10 s warm-up · one aligned cycle. No
            time shift, gain, or offset is optimized before comparison.
          </div>
        </div>
      </Card>

      {/* Results */}
      <div className="flex min-w-0 flex-col gap-4 xl:col-span-8">
        {!run ? (
          <Card className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl border border-line bg-card-2 text-muted">
              <Upload className="size-5" />
            </div>
            <h3 className="mt-3 text-[15px] font-semibold text-ink">Compare a simulated cycle with reference data</h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-muted">
              Paste two-column CSV values or load a file, identify what kind of data it is, then compare.
              CardioSim reports MAE, RMSE, Pearson correlation, and mean bias and plots the overlay and
              point-by-point difference. Use the simulated demo to check the calculation with zero
              expected error.
            </p>
            <div className="mt-4 grid max-w-xl grid-cols-1 gap-2 text-left sm:grid-cols-3">
              {[
                { n: '1', t: 'Choose the signal', d: 'Aortic pressure, LV pressure, LV volume, aortic flow, or ECG.' },
                { n: '2', t: 'Identify the source', d: 'Recorded data, a published model, or synthetic data.' },
                { n: '3', t: 'Compare', d: 'Metrics and residual plots are computed from your data.' },
              ].map((step) => (
                <div key={step.n} className="rounded-xl border border-line-soft bg-surface/50 px-3 py-2.5">
                  <span className="mono text-[10px] text-faint">{step.n}</span>
                  <p className="mt-0.5 text-[11.5px] font-medium text-ink">{step.t}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-faint">{step.d}</p>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <>
            {stale ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11px] text-warning">
                <span>
                  Simulator inputs, fidelity, or the selected signal changed since this comparison.
                  The plots and metrics below use the earlier simulated cycle.
                </span>
                <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={handleCompare}>
                  Compare again
                </Button>
              </div>
            ) : null}

            {/* Identity + metrics */}
            <Card className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                      {runSignalMeta.label} comparison
                    </h3>
                    <Badge
                      variant={
                        run.sourceLabel.includes('recorded')
                          ? 'arterial'
                          : run.sourceLabel.includes('Published')
                            ? 'venous'
                            : run.sourceLabel.includes('Simulated')
                              ? 'success'
                              : 'warning'
                      }
                    >
                      {run.sourceLabel}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    Reference: <span className="text-ink">{run.referenceName}</span> · {run.points.length}{' '}
                    points · units {runSignalMeta.unit}. Simulated values are from the CardioSim
                    educational model.
                  </p>
                </div>
                <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={exportValidationCsv}>
                  <Download className="size-3.5" />
                  Export validation CSV
                </Button>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  {
                    label: 'MAE',
                    value: run.validation.mae.toFixed(Math.abs(run.validation.mae) < 0.01 ? 4 : 2),
                    unit: runSignalMeta.unit,
                    hint: 'Mean absolute error: average |simulated − reference|.',
                  },
                  {
                    label: 'RMSE',
                    value: run.validation.rmse.toFixed(Math.abs(run.validation.rmse) < 0.01 ? 4 : 2),
                    unit: runSignalMeta.unit,
                    hint: 'Root mean square error: penalizes larger deviations more than MAE.',
                  },
                  {
                    label: 'Correlation r',
                    value: run.validation.correlation.toFixed(4),
                    unit: '',
                    hint: 'Pearson correlation across the reference sample points.',
                  },
                  {
                    label: 'Mean bias',
                    value: `${run.validation.meanBias >= 0 ? '+' : '−'}${Math.abs(run.validation.meanBias).toFixed(2)}`,
                    unit: runSignalMeta.unit,
                    hint: 'Mean of simulated − reference. Positive means the model reads high.',
                  },
                  {
                    label: 'Reference points',
                    value: String(run.validation.n),
                    unit: '',
                    hint: 'Number of numeric reference rows used after parsing.',
                  },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5">
                    <dt className="text-[10px] font-medium uppercase tracking-[0.06em] text-faint">{m.label}</dt>
                    <dd className="mono mt-1 text-[18px] font-semibold tracking-[-0.02em] text-ink">
                      {m.value}
                      {m.unit ? <span className="ml-1 font-sans text-[10px] font-normal text-faint">{m.unit}</span> : null}
                    </dd>
                    <p className="mt-1 text-[9.5px] leading-relaxed text-faint">{m.hint}</p>
                  </div>
                ))}
              </dl>

              <p className="mt-3 rounded-lg border border-line-soft bg-surface/50 px-3 py-2 text-[10.5px] leading-relaxed text-faint">
                Validation scope: mathematical agreement between this simulated cycle and the supplied
                points after phase interpolation. It does not establish physiological or clinical
                validity. Check units, phase alignment, and the provenance of the reference data before
                drawing conclusions.
              </p>
            </Card>

            <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
              <GraphCard
                className="2xl:col-span-7"
                title="Simulated vs reference waveform"
                description="Simulated cycle (line) and supplied reference points (green markers), plotted over cycle phase."
                badge={<Badge variant="neutral">{runSignalMeta.label}</Badge>}
                data={chartData.overlay}
                layout={overlayLayout}
                height={290}
                filename={`validation-${run.signal}-overlay`}
                ariaLabel={`${runSignalMeta.label} simulated cycle overlaid with reference points`}
              />
              <GraphCard
                className="2xl:col-span-5"
                title="Point-by-point difference"
                description="Simulated minus reference at each reference phase."
                data={chartData.difference}
                layout={diffLayout}
                height={290}
                filename={`validation-${run.signal}-difference`}
                ariaLabel={`Difference between simulated and reference ${runSignalMeta.label}`}
              />
            </div>

            <Card className="p-4">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 size-4 shrink-0 text-muted" />
                <p className="text-[11px] leading-relaxed text-muted">
                  Simulated snapshot at comparison: heart rate{' '}
                  <span className="mono text-ink">{run.simulatedSnapshot.cardiac.heartRate.toFixed(1)}</span> bpm,
                  cardiac output{' '}
                  <span className="mono text-ink">{run.simulatedSnapshot.cardiac.cardiacOutput.toFixed(2)}</span>{' '}
                  L/min, MAP <span className="mono text-ink">{run.simulatedSnapshot.cardiac.map.toFixed(1)}</span>{' '}
                  mmHg. Reference values are shown exactly as supplied; CardioSim does not fabricate or
                  alter reference measurements.
                </p>
              </div>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

