import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  FileJson,
  GitCompareArrows,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ComparisonPanel } from '@/components/analysis/ComparisonPanel';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { GraphCard } from '@/components/charts/GraphCard';
import {
  CHART_COLORS,
  chartLayout,
} from '@/components/charts/chartBuilders';
import {
  EXPERIMENTS,
  EXPERIMENT_BY_ID,
  type ExperimentDefinition,
  type ExperimentGraphKind,
  type ExperimentRunResult,
} from '@/data/experiments';
import { EQUATION_BY_ID } from '@/data/equations';
import {
  METRIC_DEFINITIONS,
  METRIC_KEYS,
  computeStats,
  runParameterSweep,
  type MetricKey,
  type SweepResult,
} from '@/engine/analysis';
import {
  DEFAULT_PARAMETERS,
  PARAMETER_DEFS,
  SIMULATION_PARAMETER_KEYS,
  normalizeParameters,
} from '@/engine/parameters';
import type { CardiovascularParameters, ModelFidelity, ParameterKey } from '@/engine/types';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useNotebookStore } from '@/store/useNotebookStore';
import { buildExperimentEntry, buildStateEntry } from '@/store/notebookBuilders';
import { toast } from '@/store/useToastStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { runExperiment } from '@/utils/experimentRunner';
import { downloadCsv, downloadJson, safeFilename } from '@/utils/download';
import { cn } from '@/utils/cn';

/* ═══════════════════════════ Library tab ═══════════════════════════ */

function categoryList(): string[] {
  return Array.from(new Set(EXPERIMENTS.map((e) => e.category)));
}

function LibraryList({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const categories = useMemo(categoryList, []);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXPERIMENTS.filter((exp) => {
      if (category !== 'All' && exp.category !== category) return false;
      if (!q) return true;
      return (
        exp.title.toLowerCase().includes(q) ||
        exp.category.toLowerCase().includes(q) ||
        exp.shortDescription.toLowerCase().includes(q) ||
        exp.question.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <Card className="flex flex-col p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Experiment library</h2>
          <Badge variant="neutral">{EXPERIMENTS.length}</Badge>
        </div>
      </div>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search questions, variables, or categories"
          aria-label="Search experiments"
          className="h-9 pl-8 text-xs"
        />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Filter experiments by category">
        {['All', ...categories].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            aria-pressed={category === cat}
            className={cn(
              'rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors',
              category === cat
                ? 'border-venous/45 bg-venous/10 text-ink'
                : 'border-line-soft bg-surface/50 text-muted hover:border-line hover:text-ink',
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="mt-3 max-h-[720px] space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">
            No experiments match this search.
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="mt-2 block w-full text-[11px] font-medium text-venous hover:text-[#9cc9f7]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filtered.map((exp) => {
            const active = exp.id === selectedId;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => onSelect(exp.id)}
                aria-pressed={active}
                className={cn(
                  'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
                  active
                    ? 'border-venous/45 bg-venous/8'
                    : 'border-line-soft bg-surface/45 hover:border-line hover:bg-card-2/60',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={cn('text-xs font-medium leading-snug', active ? 'text-ink' : 'text-[#d5deea]')}>
                    {exp.title}
                  </p>
                  <span className="mt-0.5 shrink-0 text-[9.5px] font-medium uppercase tracking-[0.06em] text-faint">
                    {exp.category}
                  </span>
                </div>
                <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-faint">
                  {exp.shortDescription}
                </p>
              </button>
            );
          })
        )}
      </div>
    </Card>
  );
}

/* ═══════════════════════════ Overlay graph ═══════════════════════════ */

type OverlaySignal = 'pv' | 'pAorta' | 'pLv' | 'vLv' | 'flowAortic' | 'ecg';

const OVERLAY_SIGNALS: { value: OverlaySignal; label: string; unit: string }[] = [
  { value: 'pv', label: 'PV loop', unit: 'mmHg vs mL' },
  { value: 'pAorta', label: 'Aortic pressure', unit: 'mmHg' },
  { value: 'pLv', label: 'LV pressure', unit: 'mmHg' },
  { value: 'vLv', label: 'LV volume', unit: 'mL' },
  { value: 'flowAortic', label: 'Aortic flow', unit: 'mL/s' },
  { value: 'ecg', label: 'Synthetic ECG', unit: 'mV' },
];

function defaultSignalFor(graph: ExperimentGraphKind): OverlaySignal {
  switch (graph) {
    case 'pv-loop':
      return 'pv';
    case 'flow-time':
      return 'flowAortic';
    case 'volume-time':
      return 'vLv';
    case 'pressure-time':
    default:
      return 'pAorta';
  }
}

function ExperimentOverlayGraph({ result }: { result: ExperimentRunResult }) {
  const [signal, setSignal] = useState<OverlaySignal>(defaultSignalFor(result.experiment.graph));
  const meta = OVERLAY_SIGNALS.find((s) => s.value === signal)!;
  const baseW = result.baselineWaveforms;
  const expW = result.experimentalWaveforms;

  const data = useMemo(() => {
    const baseline =
      signal === 'pv'
        ? {
            type: 'scatter',
            mode: 'lines',
            name: 'Baseline',
            x: baseW.vLv,
            y: baseW.pLv,
            line: { color: CHART_COLORS.muted, width: 1.6, dash: 'dash' },
            hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Baseline</extra>',
          }
        : {
            type: 'scatter',
            mode: 'lines',
            name: 'Baseline',
            x: baseW.cycleFraction,
            y: baseW[signal] as number[],
            line: { color: CHART_COLORS.muted, width: 1.6, dash: 'dash' },
            hovertemplate: `%{x:.3f}, %{y:.2f} ${meta.unit}<extra>Baseline</extra>`,
          };
    const experimental =
      signal === 'pv'
        ? {
            type: 'scatter',
            mode: 'lines',
            name: 'Experimental',
            x: expW.vLv,
            y: expW.pLv,
            line: { color: CHART_COLORS.arterial, width: 2.3 },
            fill: 'toself',
            fillcolor: 'rgba(240,100,105,0.07)',
            hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Experimental</extra>',
          }
        : {
            type: 'scatter',
            mode: 'lines',
            name: 'Experimental',
            x: expW.cycleFraction,
            y: expW[signal] as number[],
            line: { color: CHART_COLORS.arterial, width: 2.3 },
            hovertemplate: `%{x:.3f}, %{y:.2f} ${meta.unit}<extra>Experimental</extra>`,
          };
    return [baseline, experimental];
  }, [signal, baseW, expW, meta.unit]);

  const layout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xTitle: signal === 'pv' ? 'LV volume (mL)' : 'Cycle fraction',
        yTitle: signal === 'pv' ? 'LV pressure (mmHg)' : `${meta.label} (${meta.unit})`,
        xRange: signal === 'pv' ? undefined : [0, 1],
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [signal, meta],
  );

  const csvRows = useMemo(() => {
    const n = baseW.cycleFraction.length;
    return Array.from({ length: n }, (_, i) => {
      if (signal === 'pv') {
        return {
          cycle_fraction: Number(baseW.cycleFraction[i].toFixed(4)),
          baseline_volume_ml: Number(baseW.vLv[i].toFixed(2)),
          baseline_pressure_mmhg: Number(baseW.pLv[i].toFixed(2)),
          experimental_volume_ml: Number((expW.vLv[i] ?? 0).toFixed(2)),
          experimental_pressure_mmhg: Number((expW.pLv[i] ?? 0).toFixed(2)),
        };
      }
      return {
        cycle_fraction: Number(baseW.cycleFraction[i].toFixed(4)),
        baseline: Number(((baseW[signal] as number[])[i] ?? 0).toFixed(4)),
        experimental: Number(((expW[signal] as number[])[i] ?? 0).toFixed(4)),
      };
    });
  }, [signal, baseW, expW]);

  return (
    <GraphCard
      title="Waveform overlay"
      description="Baseline (dashed) and experimental (arterial red) for one aligned cycle"
      badge={<Badge variant="neutral">{signal === 'pv' ? 'PV loop' : meta.label}</Badge>}
      headerRight={
        <Select value={signal} onValueChange={(v) => setSignal(v as OverlaySignal)}>
          <SelectTrigger className="h-8 w-[150px] text-[11px]" aria-label="Overlay signal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OVERLAY_SIGNALS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      data={data}
      layout={layout}
      height={292}
      filename={`${result.experiment.id}-overlay-${signal}`}
      csvRows={csvRows}
      csvFilename={`${result.experiment.id}-${signal}-overlay`}
      ariaLabel={`${result.experiment.title}: baseline and experimental ${signal === 'pv' ? 'pressure volume loops' : meta.label}`}
    />
  );
}

/* ═══════════════════════════ Experiment workspace ═══════════════════════════ */

function ExperimentWorkspace({ experiment }: { experiment: ExperimentDefinition }) {
  const [result, setResult] = useState<ExperimentRunResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const setActiveExperiment = useSimulationStore((s) => s.setActiveExperiment);
  const addToCompare = useSimulationStore((s) => s.addToCompare);
  const trayLength = useSimulationStore((s) => s.compareTray.length);
  const addEntry = useNotebookStore((s) => s.add);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setResult(null);
    const timer = window.setTimeout(() => {
      try {
        const run = runExperiment(experiment);
        if (!cancelled) {
          setResult(run);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'The steady-state run failed.');
          setLoading(false);
        }
      }
    }, 50);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [experiment]);

  const saveToNotebook = async () => {
    if (!result || saving) return;
    setSaving(true);
    try {
      const entry = buildExperimentEntry(result, { title: experiment.title });
      await addEntry(entry);
      toast.success('Experiment saved to the Research Notebook with both configurations and waveforms.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the experiment.');
    } finally {
      setSaving(false);
    }
  };

  const loadExperimental = () => {
    if (!result) return;
    loadConfiguration(
      { params: result.experimentalConfig, fidelity: 'coupled', scenarioId: 'custom' },
      { label: `${experiment.title} · experimental` },
    );
    setActiveExperiment(experiment.id);
  };

  const loadBaseline = () => {
    if (!result) return;
    loadConfiguration(
      { params: result.baselineConfig, fidelity: 'coupled', scenarioId: 'custom' },
      { label: `${experiment.title} · baseline` },
    );
  };

  const addBothToCompare = () => {
    if (!result) return;
    if (trayLength + 2 > 3) {
      toast.warning('The comparison tray needs two free slots (maximum 3 states). Remove one first.');
      return;
    }
    const a = addToCompare({
      id: `${experiment.id}-baseline`,
      label: `${experiment.title} · baseline`,
      source: 'experiment',
      config: { params: { ...result.baselineConfig }, fidelity: 'coupled', scenarioId: 'custom' },
    });
    const b = addToCompare({
      id: `${experiment.id}-experimental`,
      label: `${experiment.title} · experimental`,
      source: 'experiment',
      config: { params: { ...result.experimentalConfig }, fidelity: 'coupled', scenarioId: 'custom' },
    });
    if (a && b) toast.success('Baseline and experimental configurations added to the comparison tray.');
  };

  return (
    <div className="space-y-4">
      {/* Header card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="venous">{experiment.category}</Badge>
              <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">
                Level 2 coupled model · 10 s warm-up per run
              </span>
            </div>
            <h2 className="mt-2 text-[20px] font-semibold tracking-[-0.025em] text-ink">{experiment.title}</h2>
            <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-muted">{experiment.shortDescription}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={addBothToCompare}
              disabled={!result}
            >
              <GitCompareArrows className="size-3.5" />
              Add both to compare
            </Button>
            <Button size="sm" className="h-9" onClick={saveToNotebook} disabled={!result || saving}>
              <Save className="size-3.5" />
              {saving ? 'Saving…' : 'Save to notebook'}
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-line-soft bg-surface/60 p-3">
            <p className="label-caps">Research question</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#d5deea]">{experiment.question}</p>
            <p className="label-caps mt-3">Hypothesis</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{experiment.hypothesis}</p>
          </div>
          <div className="grid gap-2 text-xs">
            {[
              { label: 'Independent variable', value: experiment.independentVariable },
              { label: 'Dependent variable', value: experiment.dependentVariable },
              { label: 'Controlled variables', value: experiment.controlledVariables },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line-soft bg-surface/40 px-3 py-2">
                <p className="label-caps">{item.label}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="flex flex-col items-center justify-center px-6 py-14 text-center" role="status" aria-live="polite">
          <RefreshCw className="size-5 animate-spin text-venous" />
          <p className="mt-3 text-sm font-medium text-ink">Running steady-state configurations…</p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
            The engine is warming up both the baseline and experimental models for 10 simulated
            seconds, then aligns one full cardiac cycle for the overlay.
          </p>
        </Card>
      ) : error ? (
        <Card className="border-arterial/35 p-5" role="alert">
          <p className="text-sm font-medium text-ink">The experiment could not be completed.</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{error}</p>
        </Card>
      ) : result ? (
        <>
          {/* Config changes */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Configurations</h3>
                <Badge variant="neutral">{result.changes.length} inputs changed</Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={loadBaseline}>
                  <RotateCcw className="size-3" />
                  Load baseline state
                </Button>
                <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={loadExperimental}>
                  <ArrowUpRight className="size-3" />
                  Load experimental state
                </Button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {result.changes.map((c) => (
                <span
                  key={c.key}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line-soft bg-surface/60 px-2.5 py-1.5 text-[10.5px] text-muted"
                >
                  <span className="font-medium text-ink">{c.label}</span>
                  <span className="mono">
                    {c.from} → {c.to}
                  </span>
                  {c.unit ? <span className="text-faint">{c.unit}</span> : null}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[10.5px] leading-relaxed text-faint">{experiment.controlledNotes}</p>
          </Card>

          {/* Results + graph */}
          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
            <Card className="p-4 sm:p-5 2xl:col-span-5">
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Observed results</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Baseline and experimental steady states from the same engine. Change is experimental
                minus baseline.
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left">
                  <thead>
                    <tr className="border-b border-line text-[10px] uppercase tracking-[0.06em] text-faint">
                      <th className="py-2 pr-2 font-medium">Dependent metric</th>
                      <th className="px-2 py-2 text-right font-medium">Baseline</th>
                      <th className="px-2 py-2 text-right font-medium">Experimental</th>
                      <th className="py-2 pl-2 text-right font-medium">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.deltas.map((d) => {
                      const isPrimary = d.metric === experiment.primaryMetric;
                      return (
                        <tr
                          key={d.metric}
                          className={cn(
                            'border-b border-line-soft last:border-b-0',
                            isPrimary && 'bg-venous/[0.045]',
                          )}
                        >
                          <td className="py-2 pr-2">
                            <span className={cn('text-[11.5px]', isPrimary ? 'font-medium text-ink' : 'text-muted')}>
                              {d.label}
                            </span>
                            <span className="ml-1 text-[9.5px] text-faint">{d.unit}</span>
                          </td>
                          <td className="mono px-2 py-2 text-right text-[11px] text-muted">
                            {d.baseline.toLocaleString('en-US', {
                              minimumFractionDigits: d.digits,
                              maximumFractionDigits: d.digits,
                            })}
                          </td>
                          <td className="mono px-2 py-2 text-right text-[11px] font-medium text-ink">
                            {d.experimental.toLocaleString('en-US', {
                              minimumFractionDigits: d.digits,
                              maximumFractionDigits: d.digits,
                            })}
                          </td>
                          <td
                            className={cn(
                              'mono py-2 pl-2 text-right text-[10.5px]',
                              Math.abs(d.percent) < 0.05
                                ? 'text-faint'
                                : d.absolute > 0
                                  ? 'text-[#f29a9d]'
                                  : 'text-[#9cc9f7]',
                            )}
                          >
                            {d.absolute >= 0 ? '+' : '−'}
                            {Math.abs(d.absolute).toFixed(Math.min(d.digits, 2))}
                            <span className="ml-1 opacity-80">
                              ({d.percent >= 0 ? '+' : '−'}
                              {Math.abs(d.percent).toFixed(1)}%)
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>

            <div className="2xl:col-span-7">
              <ExperimentOverlayGraph result={result} />
            </div>
          </div>

          {/* Interpretation, limitations, equations */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="p-4 sm:p-5">
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Interpretation</h3>
              <div className="mt-2.5 space-y-2.5">
                {result.interpretation.split('\n\n').map((paragraph, i) => (
                  <p key={i} className="text-xs leading-relaxed text-[#c7d2e0]">
                    {paragraph}
                  </p>
                ))}
              </div>
              <div className="mt-4 border-t border-line-soft pt-3">
                <p className="label-caps mb-2">Equations used</p>
                <div className="flex flex-wrap gap-1.5">
                  {experiment.equationIds.map((id) => (
                    <Link
                      key={id}
                      to={`/equations?eq=${id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-line bg-card-2 px-2 py-1 text-[10.5px] font-medium text-muted transition-colors hover:border-venous/40 hover:text-ink"
                    >
                      {EQUATION_BY_ID[id]?.title ?? id}
                      <ArrowUpRight className="size-3" />
                    </Link>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="p-4 sm:p-5">
              <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Model limitations</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Interpret the result within these boundaries before generalizing it.
              </p>
              <ul className="mt-3 space-y-2">
                {experiment.limitations.map((limitation) => (
                  <li key={limitation} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
                    <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" />
                    <span>{limitation}</span>
                  </li>
                ))}
                <li className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
                  <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" />
                  <span>
                    Educational 0D model. Simulated outputs are not measurements and must not be used
                    for clinical decisions.
                  </span>
                </li>
              </ul>
              <p className="mt-3 rounded-lg border border-line-soft bg-surface/60 px-3 py-2 text-[10.5px] leading-relaxed text-faint">
                <span className="text-muted">Interpretation notes:</span> {experiment.interpretationNotes}
              </p>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}

function LibraryTab() {
  const [selectedId, setSelectedId] = useState(EXPERIMENTS[0].id);
  const selected = EXPERIMENT_BY_ID[selectedId] ?? EXPERIMENTS[0];
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <LibraryList selectedId={selectedId} onSelect={setSelectedId} />
      </div>
      <div className="min-w-0 xl:col-span-8">
        <ExperimentWorkspace key={selected.id} experiment={selected} />
      </div>
    </div>
  );
}

/* ═══════════════════════════ Custom builder tab ═══════════════════════════ */

const NUMERIC_PARAMETER_KEYS = SIMULATION_PARAMETER_KEYS.filter(
  (key) => typeof DEFAULT_PARAMETERS[key] === 'number',
);

interface SweepRun {
  sweep: SweepResult;
  metric: MetricKey;
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  currentX: number;
  currentY: number;
  variable: ParameterKey;
}

function CustomBuilder() {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const loadConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const addCurrentToCompare = useSimulationStore((s) => s.addCurrentToCompare);
  const addEntry = useNotebookStore((s) => s.add);

  const [variable, setVariable] = useState<ParameterKey>('systemicResistance');
  const [metric, setMetric] = useState<MetricKey>('map');
  const [minValue, setMinValue] = useState(String(DEFAULT_PARAMETERS.systemicResistance));
  const [maxValue, setMaxValue] = useState('2.0');
  const [steps, setSteps] = useState(15);
  const [run, setRun] = useState<SweepRun | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const varDef = PARAMETER_DEFS[variable];
  const metricDef = METRIC_DEFINITIONS[metric];
  const isStale = run !== null && (run.params !== params || run.metric !== metric || run.variable !== variable);

  const handleVariable = (next: ParameterKey) => {
    setVariable(next);
    const def = PARAMETER_DEFS[next];
    setMinValue(String(def.min));
    setMaxValue(String(def.max));
    setRun(null);
    setError(null);
  };

  const runSweep = () => {
    if (running) return;
    const lo = Number(minValue);
    const hi = Number(maxValue);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      setError('Enter finite numeric bounds for the sweep.');
      return;
    }
    if (Math.abs(hi - lo) < 1e-9) {
      setError('Minimum and maximum must differ so the sweep can vary the input.');
      return;
    }
    setRunning(true);
    setError(null);
    window.setTimeout(() => {
      try {
        const snapshot = useSimulationStore.getState().snapshot;
        const result = runParameterSweep({
          parameters: params,
          fidelity,
          variable,
          min: lo,
          max: hi,
          steps,
          metrics: [metric],
        });
        setRun({
          sweep: result,
          metric,
          params,
          fidelity,
          currentX: Number(params[variable]),
          currentY: metricDef.accessor(snapshot),
          variable,
        });
        if (lo < varDef.min || hi > varDef.max || hi < varDef.min || lo > varDef.max) {
          setError(
            `Bounds were clamped to the allowed range ${varDef.min}–${varDef.max} ${varDef.unit}. Points outside the range are not evaluated at the requested values.`,
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The parameter sweep failed.');
      } finally {
        setRunning(false);
      }
    }, 40);
  };

  const xs = run?.sweep.xs ?? [];
  const ys = run ? run.sweep.rows.map((r) => r.metrics[run.metric]) : [];
  const stats = useMemo(() => computeStats(xs, ys), [run]);

  const { data, layout, csvRows } = useMemo(() => {
    if (!run) {
      return { data: [], layout: {}, csvRows: [] };
    }
    const vDef = PARAMETER_DEFS[run.variable];
    const mDef = METRIC_DEFINITIONS[run.metric];
    const x = run.sweep.xs;
    const y = run.sweep.rows.map((r) => r.metrics[run.metric]);
    const lo = Math.min(...x);
    const hi = Math.max(...x);
    const traces: Record<string, unknown>[] = [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: `${mDef.shortLabel} vs ${vDef.shortLabel}`,
        x,
        y,
        line: { color: CHART_COLORS.venous, width: 2.2 },
        marker: { color: CHART_COLORS.venous, size: 5 },
        hovertemplate: `${vDef.label} %{x:.4g} ${vDef.unit} → ${mDef.label} %{y:.4g} ${mDef.unit}<extra></extra>`,
      },
    ];
    if (run.currentX >= lo - 1e-9 && run.currentX <= hi + 1e-9) {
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
    const chartLayoutOpts = chartLayout({
      showLegend: true,
      xTitle: `${vDef.label} (${vDef.unit})`,
      yTitle: `${mDef.label} (${mDef.unit})`,
      margin: { l: 58, r: 16, t: 34, b: 46 },
    });
    return {
      data: traces,
      layout: chartLayoutOpts,
      csvRows: x.map((xv, i) => ({
        [run.variable]: Number(xv.toFixed(5)),
        [run.metric]: Number(y[i].toFixed(4)),
      })),
    };
  }, [run]);

  const summaryText = useMemo(() => {
    if (!run || xs.length === 0) return '';
    const vDef = PARAMETER_DEFS[run.variable];
    const mDef = METRIC_DEFINITIONS[run.metric];
    const first = ys[0];
    const last = ys[ys.length - 1];
    const pct = first !== 0 ? ((last - first) / Math.abs(first)) * 100 : 0;
    return (
      `Sweeping ${vDef.label} from ${xs[0]} to ${xs[xs.length - 1]} ${vDef.unit} changes ${mDef.label} ` +
      `from ${first.toFixed(mDef.digits)} to ${last.toFixed(mDef.digits)} ${mDef.unit} ` +
      `(${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%). Linear regression slope ${stats.slope.toExponential(3)} ${mDef.unit}/${vDef.unit}; ` +
      `Pearson r = ${stats.correlation.toFixed(4)}, R² = ${stats.rSquared.toFixed(4)}. ` +
      `All other inputs are held at the configuration saved with this run.`
    );
  }, [run, xs, ys, stats]);

  const saveSweep = async () => {
    if (!run || saving) return;
    setSaving(true);
    try {
      const entry = buildStateEntry({
        title: `Custom sweep: ${PARAMETER_DEFS[run.variable].label} → ${METRIC_DEFINITIONS[run.metric].label}`,
        params: run.params,
        fidelity: run.fidelity,
        scenarioId: 'custom',
        notes: `${summaryText}\n\nSweep range: ${run.sweep.xs[0]} to ${run.sweep.xs[run.sweep.xs.length - 1]} ${PARAMETER_DEFS[run.variable].unit} (${run.sweep.xs.length} points).`,
        tags: ['custom-experiment', 'parameter-sweep', run.variable],
      });
      await addEntry(entry);
      toast.success('Sweep summary saved to the Research Notebook with the exact base configuration.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save the sweep summary.');
    } finally {
      setSaving(false);
    }
  };

  const exportJson = () => {
    if (!run) return;
    downloadJson(
      {
        generatedAt: new Date().toISOString(),
        type: 'parameter-sweep',
        variable: run.variable,
        variableLabel: PARAMETER_DEFS[run.variable].label,
        variableUnit: PARAMETER_DEFS[run.variable].unit,
        metric: run.metric,
        metricLabel: METRIC_DEFINITIONS[run.metric].label,
        metricUnit: METRIC_DEFINITIONS[run.metric].unit,
        fidelity: run.fidelity,
        baseParameters: run.params,
        points: xs.map((x, i) => ({ x, y: ys[i] })),
        stats,
      },
      `cardiosim-sweep-${safeFilename(run.variable)}-${safeFilename(run.metric)}.json`,
    );
    toast.success('Parameter sweep exported as JSON.');
  };

  const loadLastPoint = () => {
    if (!run || run.sweep.xs.length === 0) return;
    const lastX = run.sweep.xs[run.sweep.xs.length - 1];
    const nextParams = normalizeParameters({ ...run.params, [run.variable]: lastX });
    loadConfiguration(
      { params: nextParams, fidelity: run.fidelity, scenarioId: 'custom' },
      { label: `${PARAMETER_DEFS[run.variable].label} = ${lastX.toFixed(3)}` },
    );
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Card className="h-fit p-4 sm:p-5 xl:col-span-4">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Experiment builder</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Ask how one input affects one output. CardioSim evaluates the current configuration at each
          step and holds every other input fixed.
        </p>

        <div className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="sweep-variable">
              Independent variable
            </label>
            <Select value={variable} onValueChange={(v) => handleVariable(v as ParameterKey)}>
              <SelectTrigger id="sweep-variable" className="h-9" aria-label="Independent variable">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NUMERIC_PARAMETER_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {PARAMETER_DEFS[key].label} ({PARAMETER_DEFS[key].unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="sweep-min">
                Minimum
              </label>
              <Input
                id="sweep-min"
                type="number"
                value={minValue}
                step={varDef.step}
                min={varDef.min}
                max={varDef.max}
                onChange={(e) => setMinValue(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="sweep-max">
                Maximum
              </label>
              <Input
                id="sweep-max"
                type="number"
                value={maxValue}
                step={varDef.step}
                min={varDef.min}
                max={varDef.max}
                onChange={(e) => setMaxValue(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <p className="text-[10.5px] text-faint">
            Allowed range for {varDef.label}: {varDef.min}–{varDef.max} {varDef.unit}. Current value:{' '}
            <span className="mono text-muted">{Number(params[variable]).toFixed(varDef.digits ?? 2)}</span>
          </p>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="sweep-steps">
              Steps: <span className="mono">{steps}</span>
            </label>
            <input
              id="sweep-steps"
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
            <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="sweep-metric">
              Dependent variable
            </label>
            <Select value={metric} onValueChange={(v) => setMetric(v as MetricKey)}>
              <SelectTrigger id="sweep-metric" className="h-9" aria-label="Dependent variable">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METRIC_KEYS.map((key) => (
                  <SelectItem key={key} value={key}>
                    {METRIC_DEFINITIONS[key].label} ({METRIC_DEFINITIONS[key].unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button className="h-10 w-full" onClick={runSweep} disabled={running}>
            {running ? <RefreshCw className="size-4 animate-spin" /> : <SlidersHorizontal className="size-4" />}
            {running ? 'Running sweep…' : `Run sweep (${steps} steady states)`}
          </Button>
          {error ? (
            <p className="rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[11px] leading-relaxed text-warning" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="mt-4 rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5 text-[10.5px] leading-relaxed text-faint">
          <span className="text-muted">Controlled variables:</span> every other input is held at the
          current simulator configuration
          {fidelity === 'lumped' ? ' (Level 1 lumped fidelity).' : ' (Level 2 coupled fidelity).'} The
          baroreflex stays active in Level 2, so effective values can respond to each step.
        </div>
      </Card>

      <div className="flex min-w-0 flex-col gap-4 xl:col-span-8">
        {running ? (
          <Card className="flex flex-col items-center justify-center px-6 py-16 text-center" role="status">
            <RefreshCw className="size-5 animate-spin text-venous" />
            <p className="mt-3 text-sm font-medium text-ink">Evaluating {steps} steady states…</p>
            <p className="mt-1 text-xs text-muted">Each point runs a 10 s warm-up in the central engine.</p>
          </Card>
        ) : !run ? (
          <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-xl border border-line bg-card-2 text-muted">
              <SlidersHorizontal className="size-5" />
            </div>
            <h3 className="mt-3 text-[15px] font-semibold text-ink">Design your own investigation</h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
              Choose an independent variable, a range, and a dependent metric. For example, sweep
              systemic resistance and plot mean arterial pressure to see how the closed-loop model
              differs from the constant-flow approximation.
            </p>
          </Card>
        ) : (
          <>
            {isStale ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11px] text-warning">
                <span>
                  The simulator configuration or selection changed after this sweep. Re-run to evaluate
                  the current state.
                </span>
                <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={runSweep}>
                  Re-run sweep
                </Button>
              </div>
            ) : null}

            <GraphCard
              title={`${metricDef.label} vs ${varDef.label}`}
              description={`${run.sweep.xs.length} steady states · ${fidelity === 'coupled' ? 'Level 2 coupled' : 'Level 1 lumped'} model · ${(run.sweep.durationMs / 1000).toFixed(2)} s compute`}
              badge={<Badge variant="venous">Sweep result</Badge>}
              data={data}
              layout={layout}
              height={300}
              filename={`sweep-${run.variable}-${run.metric}`}
              csvRows={csvRows}
              csvFilename={`sweep-${run.variable}-${run.metric}`}
              ariaLabel={`${metricDef.label} versus ${varDef.label} sweep`}
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="p-4 sm:p-5 lg:col-span-5">
                <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Sweep statistics</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Descriptive statistics and ordinary least-squares regression of the swept points.
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4">
                  {[
                    { label: 'Points', value: String(stats.n), unit: '' },
                    { label: 'Mean output', value: stats.meanY.toFixed(metricDef.digits), unit: metricDef.unit },
                    { label: 'Standard deviation', value: stats.stdY.toFixed(metricDef.digits), unit: metricDef.unit },
                    { label: 'Minimum', value: stats.minY.toFixed(metricDef.digits), unit: metricDef.unit },
                    { label: 'Maximum', value: stats.maxY.toFixed(metricDef.digits), unit: metricDef.unit },
                    { label: 'Slope', value: stats.slope.toExponential(3), unit: `${metricDef.unit}/${varDef.unit}` },
                    { label: 'Intercept', value: stats.intercept.toFixed(3), unit: metricDef.unit },
                    { label: 'Correlation r', value: stats.correlation.toFixed(4), unit: '' },
                    { label: 'R²', value: stats.rSquared.toFixed(4), unit: '' },
                    { label: 'RMSE (linear fit)', value: stats.rmse.toFixed(4), unit: metricDef.unit },
                    { label: 'MAE (linear fit)', value: stats.mae.toFixed(4), unit: metricDef.unit },
                  ].map((row) => (
                    <div key={row.label} className="flex items-baseline justify-between gap-2 border-b border-line-soft py-1.5">
                      <dt className="text-[10.5px] text-faint">{row.label}</dt>
                      <dd className="mono text-right text-[11px] font-medium text-ink">
                        {row.value}
                        {row.unit ? <span className="ml-1 font-sans text-[9px] font-normal text-faint">{row.unit}</span> : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              </Card>

              <Card className="flex flex-col p-4 sm:p-5 lg:col-span-7">
                <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Result summary</h3>
                <p className="mt-2.5 flex-1 text-xs leading-relaxed text-[#c7d2e0]">{summaryText}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={exportJson}>
                    <FileJson className="size-3.5" />
                    Export JSON
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-8 text-[11.5px]"
                    onClick={() =>
                      downloadCsv(
                        csvRows,
                        `sweep-${run.variable}-${run.metric}.csv`,
                      )
                    }
                  >
                    Export CSV
                  </Button>
                  <Button size="sm" className="h-8 text-[11.5px]" onClick={saveSweep} disabled={saving}>
                    <Save className="size-3.5" />
                    {saving ? 'Saving…' : 'Save sweep to notebook'}
                  </Button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 border-t border-line-soft pt-3">
                  <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={loadLastPoint}>
                    <ArrowUpRight className="size-3.5" />
                    Load last sweep point ({run.sweep.xs.length > 0 ? run.sweep.xs[run.sweep.xs.length - 1].toFixed(3) : '—'})
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-[11.5px]"
                    onClick={() => addCurrentToCompare(`Sweep base · ${varDef.shortLabel}`)}
                  >
                    <GitCompareArrows className="size-3.5" />
                    Add current state to compare
                  </Button>
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
                  Saving the sweep stores the exact base configuration plus the statistical summary in
                  your notebook. Load a sweep point to inspect that state on any laboratory page.
                </p>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════ Page ═══════════════════════════ */

export function ExperimentsPage() {
  useDocumentTitle('Experiments');
  const [tab, setTab] = useState('library');
  const trayLength = useSimulationStore((s) => s.compareTray.length);

  return (
    <div>
      <PageHeader
        title="Experiments"
        badge={<Badge variant="venous">Structured investigations</Badge>}
        description="Every experiment states a question, hypothesis, variables, and limitations. CardioSim runs the baseline and experimental configurations through the same engine, so results and graphs are reproducible."
        actions={
          <Link to="/data-studio">
            <Button variant="secondary" size="sm" className="h-9">
              Open Data Studio
              <ArrowUpRight className="size-3.5" />
            </Button>
          </Link>
        }
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="library">
            <BookOpen />
            Experiment library
          </TabsTrigger>
          <TabsTrigger value="builder">
            <SlidersHorizontal />
            Custom builder
          </TabsTrigger>
          <TabsTrigger value="compare">
            <GitCompareArrows />
            Compare ({trayLength}/3)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="library">
          <LibraryTab />
        </TabsContent>
        <TabsContent value="builder">
          <CustomBuilder />
        </TabsContent>
        <TabsContent value="compare">
          <ComparisonPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
