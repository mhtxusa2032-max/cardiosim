import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileJson,
  FileText,
  GitCompareArrows,
  NotebookPen,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ImportNotebookButton } from '@/components/notebook/ImportNotebookButton';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from '@/components/ui/primitives';
import { GraphCard } from '@/components/charts/GraphCard';
import { CHART_COLORS, chartLayout } from '@/components/charts/chartBuilders';
import type { CycleWaveforms } from '@/engine/types';
import type { NotebookEntry } from '@/types/notebook';
import { describeChanges, EXPERIMENT_BY_ID } from '@/data/experiments';
import { EQUATION_BY_ID } from '@/data/equations';
import { DEFAULT_PARAMETERS } from '@/engine/parameters';
import { METRIC_DEFINITIONS, type MetricKey } from '@/engine/analysis';
import { useNotebookStore } from '@/store/useNotebookStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { toast } from '@/store/useToastStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import {
  downloadNotebookCsv,
  downloadNotebookJson,
  downloadNotebookPdf,
} from '@/utils/report';
import { formatDate, formatDateTime } from '@/utils/format';
import { cn } from '@/utils/cn';

const KIND_META = {
  experiment: { label: 'Experiment', variant: 'venous' as const },
  state: { label: 'Saved state', variant: 'neutral' as const },
  custom: { label: 'Notebook entry', variant: 'violet' as const },
};

const RESULT_METRICS: MetricKey[] = [
  'heartRate',
  'strokeVolume',
  'cardiacOutput',
  'ejectionFraction',
  'sbp',
  'dbp',
  'map',
  'pulsePressure',
  'edv',
  'esv',
  'strokeWork',
  'do2',
];

/* ─────────────────────────── Entry list ─────────────────────────── */

function EntryList({
  entries,
  selectedId,
  onSelect,
}: {
  entries: NotebookEntry[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('All');
  const tags = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => e.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (tag !== 'All' && !entry.tags.includes(tag)) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.question.toLowerCase().includes(q) ||
        entry.interpretation.toLowerCase().includes(q) ||
        entry.conclusion.toLowerCase().includes(q) ||
        entry.notes.toLowerCase().includes(q) ||
        entry.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [entries, query, tag]);

  return (
    <Card className="flex flex-col p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Records</h2>
        <Badge variant="neutral">{entries.length}</Badge>
      </div>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search titles, notes, questions, tags"
          aria-label="Search notebook records"
          className="h-9 pl-8 text-xs"
        />
      </div>

      {tags.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Filter by tag">
          {['All', ...tags.slice(0, 10)].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTag(t)}
              aria-pressed={tag === t}
              className={cn(
                'rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors',
                tag === t
                  ? 'border-venous/45 bg-venous/10 text-ink'
                  : 'border-line-soft bg-surface/50 text-muted hover:border-line hover:text-ink',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-3 max-h-[720px] space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-xs text-muted">
            No records match these filters.
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTag('All');
              }}
              className="mt-2 block w-full text-[11px] font-medium text-venous hover:text-[#9cc9f7]"
            >
              Clear filters
            </button>
          </div>
        ) : (
          filtered.map((entry) => {
            const active = entry.id === selectedId;
            const meta = KIND_META[entry.kind];
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelect(entry.id)}
                aria-pressed={active}
                className={cn(
                  'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
                  active
                    ? 'border-venous/45 bg-venous/8'
                    : 'border-line-soft bg-surface/45 hover:border-line hover:bg-card-2/60',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                  <span className="shrink-0 text-[10px] text-faint">{formatDate(entry.createdAt)}</span>
                </div>
                <p className={cn('mt-1.5 line-clamp-2 text-xs font-medium leading-snug', active ? 'text-ink' : 'text-[#d5deea]')}>
                  {entry.title}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-faint">
                  <span>
                    CO <span className="mono text-muted">{entry.result.cardiac.cardiacOutput.toFixed(2)}</span>
                  </span>
                  <span>
                    MAP <span className="mono text-muted">{entry.result.cardiac.map.toFixed(0)}</span>
                  </span>
                  {entry.deltas.length > 0 ? (
                    <span>
                      {entry.deltas.length} output{entry.deltas.length === 1 ? '' : 's'}
                    </span>
                  ) : null}
                </div>
                {entry.tags.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {entry.tags.slice(0, 3).map((t) => (
                      <span key={t} className="rounded bg-card-2 px-1.5 py-0.5 text-[9.5px] text-faint">
                        #{t}
                      </span>
                    ))}
                  </div>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </Card>
  );
}

/* ─────────────────────────── Graph attachments ─────────────────────────── */

function waveformCsv(wf: CycleWaveforms, columns: { key: keyof CycleWaveforms; label: string }[]) {
  return wf.cycleFraction.map((frac, i) => {
    const row: Record<string, unknown> = { cycle_fraction: Number(frac.toFixed(4)) };
    for (const col of columns) {
      const arr = wf[col.key] as number[];
      row[col.label] = arr[i] !== undefined ? Number(arr[i].toFixed(4)) : '';
    }
    return row;
  });
}

function ResultsTab({ entry }: { entry: NotebookEntry }) {
  const wf = entry.waveforms;
  const baseWf = entry.baselineWaveforms;

  const pressureData = useMemo(() => {
    if (!wf) return [];
    const traces: Record<string, unknown>[] = [];
    if (baseWf) {
      traces.push(
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Baseline aorta',
          x: baseWf.cycleFraction,
          y: baseWf.pAorta,
          line: { color: CHART_COLORS.muted, width: 1.5, dash: 'dash' },
          hovertemplate: '%{x:.3f}, %{y:.1f} mmHg<extra>Baseline aorta</extra>',
        },
        {
          type: 'scatter',
          mode: 'lines',
          name: 'Baseline LV',
          x: baseWf.cycleFraction,
          y: baseWf.pLv,
          line: { color: CHART_COLORS.faint, width: 1.3, dash: 'dot' },
          hovertemplate: '%{x:.3f}, %{y:.1f} mmHg<extra>Baseline LV</extra>',
        },
      );
    }
    traces.push(
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Aorta',
        x: wf.cycleFraction,
        y: wf.pAorta,
        line: { color: CHART_COLORS.arterial, width: 2.2 },
        hovertemplate: '%{x:.3f}, %{y:.1f} mmHg<extra>Aorta</extra>',
      },
      {
        type: 'scatter',
        mode: 'lines',
        name: 'LV',
        x: wf.cycleFraction,
        y: wf.pLv,
        line: { color: CHART_COLORS.arterialSoft, width: 1.7 },
        hovertemplate: '%{x:.3f}, %{y:.1f} mmHg<extra>LV</extra>',
      },
    );
    return traces;
  }, [wf, baseWf]);

  const pvData = useMemo(() => {
    if (!wf) return [];
    const traces: Record<string, unknown>[] = [];
    if (baseWf) {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Baseline loop',
        x: baseWf.vLv,
        y: baseWf.pLv,
        line: { color: CHART_COLORS.muted, width: 1.5, dash: 'dash' },
        hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Baseline</extra>',
      });
    }
    traces.push({
      type: 'scatter',
      mode: 'lines',
      name: baseWf ? 'Experimental loop' : 'Stored loop',
      x: wf.vLv,
      y: wf.pLv,
      line: { color: CHART_COLORS.arterial, width: 2.2 },
      fill: 'toself',
      fillcolor: 'rgba(240,100,105,0.07)',
      hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>Loop</extra>',
    });
    return traces;
  }, [wf, baseWf]);

  const ecgData = useMemo(() => {
    if (!wf) return [];
    const traces: Record<string, unknown>[] = [];
    if (baseWf) {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Baseline ECG',
        x: baseWf.cycleFraction,
        y: baseWf.ecg,
        line: { color: CHART_COLORS.muted, width: 1.4, dash: 'dash' },
        hovertemplate: '%{x:.3f}, %{y:.3f} mV<extra>Baseline</extra>',
      });
    }
    traces.push({
      type: 'scatter',
      mode: 'lines',
      name: 'Synthetic ECG',
      x: wf.cycleFraction,
      y: wf.ecg,
      line: { color: CHART_COLORS.positive, width: 1.9 },
      hovertemplate: '%{x:.3f}, %{y:.3f} mV<extra>ECG</extra>',
    });
    return traces;
  }, [wf, baseWf]);

  const pressureLayout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xRange: [0, 1],
        xTitle: 'Cycle phase',
        yTitle: 'Pressure (mmHg)',
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [],
  );
  const pvLayout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xTitle: 'LV volume (mL)',
        yTitle: 'LV pressure (mmHg)',
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [],
  );
  const ecgLayout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xRange: [0, 1],
        xTitle: 'Cycle phase',
        yTitle: 'Synthetic ECG (mV)',
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [],
  );

  return (
    <div className="space-y-4">
      {entry.deltas.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <h3 className="text-[14px] font-semibold text-ink">Recorded result differences</h3>
          <p className="mt-1 text-xs text-muted">
            Values stored when this record was created. They are not recalculated on open.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.06em] text-faint">
                  <th className="py-2 pr-2 font-medium">Metric</th>
                  <th className="px-2 py-2 text-right font-medium">Baseline</th>
                  <th className="px-2 py-2 text-right font-medium">Experimental</th>
                  <th className="py-2 pl-2 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {entry.deltas.map((d) => (
                  <tr key={d.metric} className="border-b border-line-soft last:border-b-0">
                    <td className="py-2 pr-2 text-[11.5px] text-muted">
                      {d.label} <span className="text-[9.5px] text-faint">({d.unit})</span>
                    </td>
                    <td className="mono px-2 py-2 text-right text-[11px] text-muted">{d.baseline.toFixed(d.digits)}</td>
                    <td className="mono px-2 py-2 text-right text-[11px] font-medium text-ink">
                      {d.experimental.toFixed(d.digits)}
                    </td>
                    <td
                      className={cn(
                        'mono py-2 pl-2 text-right text-[10.5px]',
                        Math.abs(d.percent) < 0.05 ? 'text-faint' : d.absolute > 0 ? 'text-[#f29a9d]' : 'text-[#9cc9f7]',
                      )}
                    >
                      {d.absolute >= 0 ? '+' : '−'}
                      {Math.abs(d.absolute).toFixed(Math.min(2, d.digits))}
                      <span className="ml-1 opacity-80">
                        ({d.percent >= 0 ? '+' : '−'}
                        {Math.abs(d.percent).toFixed(1)}%)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="p-4 sm:p-5">
          <h3 className="text-[14px] font-semibold text-ink">Stored steady-state outputs</h3>
          <p className="mt-1 text-xs text-muted">
            This record stores a single steady-state configuration rather than a baseline/experimental
            comparison.
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-5 sm:grid-cols-4">
            {RESULT_METRICS.map((key) => {
              const def = METRIC_DEFINITIONS[key];
              return (
                <div key={key} className="border-b border-line-soft py-2">
                  <dt className="text-[10.5px] text-faint">
                    {def.label} ({def.unit})
                  </dt>
                  <dd className="mono mt-1 text-[13px] font-medium text-ink">
                    {def.accessor(entry.result).toFixed(def.digits)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </Card>
      )}

      {wf ? (
        <>
          <GraphCard
            title="Stored pressure waveform"
            description="One aligned cycle from the saved record. Baseline traces are dashed when present."
            badge={<Badge variant="neutral">Stored waveform</Badge>}
            data={pressureData}
            layout={pressureLayout}
            height={250}
            filename={`notebook-${entry.id}-pressure`}
            csvRows={waveformCsv(wf, [
              { key: 'pAorta', label: 'aorta_pressure_mmhg' },
              { key: 'pLv', label: 'lv_pressure_mmhg' },
              { key: 'pLa', label: 'la_pressure_mmhg' },
            ])}
            ariaLabel="Stored pressure waveform from the notebook record"
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <GraphCard
              title="Stored pressure–volume loop"
              description="Ventricular loop saved with the record."
              badge={<Badge variant="neutral">Stored waveform</Badge>}
              data={pvData}
              layout={pvLayout}
              height={240}
              filename={`notebook-${entry.id}-pv-loop`}
              csvRows={waveformCsv(wf, [
                { key: 'vLv', label: 'lv_volume_ml' },
                { key: 'pLv', label: 'lv_pressure_mmhg' },
              ])}
              ariaLabel="Stored pressure volume loop from the notebook record"
            />
            <GraphCard
              title="Stored synthetic ECG"
              description="Synthetic educational ECG attached to this record."
              badge={<Badge variant="success">Synthetic</Badge>}
              data={ecgData}
              layout={ecgLayout}
              height={240}
              filename={`notebook-${entry.id}-ecg`}
              csvRows={waveformCsv(wf, [{ key: 'ecg', label: 'ecg_mv' }])}
              ariaLabel="Stored synthetic ECG from the notebook record"
            />
          </div>
        </>
      ) : (
        <Card className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">No waveform attachment</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
            This record has no stored cycle waveform. Steady-state outputs are still available above.
          </p>
        </Card>
      )}
    </div>
  );
}

/* ─────────────────────────── Configuration tab ─────────────────────────── */

function ConfigList({ label, params }: { label: string; params: NotebookEntry['experimentalConfig']['params'] }) {
  const changes = describeChanges(DEFAULT_PARAMETERS, params);
  return (
    <div>
      <p className="label-caps mb-2">{label}</p>
      {changes.length === 0 ? (
        <p className="rounded-xl border border-line-soft bg-surface/50 px-3 py-2.5 text-[11.5px] text-muted">
          All inputs at resting baseline defaults.
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line-soft">
          <table className="w-full text-left">
            <thead className="bg-surface/70 text-[10px] uppercase tracking-[0.06em] text-faint">
              <tr>
                <th className="px-3 py-2 font-medium">Input</th>
                <th className="px-3 py-2 text-right font-medium">Default</th>
                <th className="px-3 py-2 text-right font-medium">Stored value</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.key} className="border-t border-line-soft text-[11.5px]">
                  <td className="px-3 py-2 text-muted">{c.label}</td>
                  <td className="mono px-3 py-2 text-right text-faint">{c.from}</td>
                  <td className="mono px-3 py-2 text-right font-medium text-ink">
                    {c.to}
                    {c.unit ? <span className="ml-1 font-sans text-[9.5px] font-normal text-faint">{c.unit}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ConfigTab({ entry }: { entry: NotebookEntry }) {
  const restoreConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const setActiveExperiment = useSimulationStore((s) => s.setActiveExperiment);

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-ink">Reproducible model configuration</h3>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Restoring this configuration rebuilds the engine from the stored parameters and fidelity
              (10 s warm-up) so the same steady state can be reproduced on any laboratory page.
            </p>
          </div>
          <Button
            size="sm"
            className="h-8 text-[11.5px]"
            onClick={() => {
              restoreConfiguration(entry.experimentalConfig, { label: entry.title });
              setActiveExperiment(entry.sourceExperimentId ?? null);
            }}
          >
            <RotateCcw className="size-3.5" />
            Restore stored configuration
          </Button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {entry.baselineConfig ? (
            <ConfigList label="Baseline configuration" params={entry.baselineConfig.params} />
          ) : (
            <div>
              <p className="label-caps mb-2">Baseline configuration</p>
              <p className="rounded-xl border border-line-soft bg-surface/50 px-3 py-2.5 text-[11.5px] text-muted">
                No separate baseline configuration is stored. The experimental configuration is the
                saved state.
              </p>
            </div>
          )}
          <ConfigList label="Stored configuration (restore target)" params={entry.experimentalConfig.params} />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-2 border-t border-line-soft pt-3 text-[11px] sm:grid-cols-4">
          <div>
            <dt className="text-faint">Model</dt>
            <dd className="mt-0.5 text-muted">{entry.model}</dd>
          </div>
          <div>
            <dt className="text-faint">Fidelity</dt>
            <dd className="mt-0.5 text-muted">
              {entry.experimentalConfig.fidelity === 'coupled' ? 'Level 2 · coupled' : 'Level 1 · lumped'}
            </dd>
          </div>
          <div>
            <dt className="text-faint">Scenario</dt>
            <dd className="mt-0.5 text-muted">{entry.experimentalConfig.scenarioId ?? 'custom'}</dd>
          </div>
          <div>
            <dt className="text-faint">Source experiment</dt>
            <dd className="mt-0.5 text-muted">
              {entry.sourceExperimentId
                ? EXPERIMENT_BY_ID[entry.sourceExperimentId]?.title ?? entry.sourceExperimentId
                : '—'}
            </dd>
          </div>
        </dl>
      </Card>

      {entry.equations.length > 0 ? (
        <Card className="p-4 sm:p-5">
          <p className="label-caps mb-2">Equations used</p>
          <div className="flex flex-wrap gap-1.5">
            {entry.equations.map((id) => (
              <Link
                key={id}
                to={`/equations?eq=${id}`}
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-card-2 px-2.5 py-1.5 text-[11px] font-medium text-muted transition-colors hover:border-venous/40 hover:text-ink"
              >
                {EQUATION_BY_ID[id]?.title ?? id}
              </Link>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="p-4 sm:p-5">
        <p className="label-caps mb-2">Raw stored configuration</p>
        <details className="group">
          <summary className="cursor-pointer text-[11.5px] font-medium text-venous hover:text-[#9cc9f7]">
            Show JSON parameters
          </summary>
          <pre className="mt-3 max-h-[320px] overflow-auto rounded-xl border border-line-soft bg-[#0b121c] p-3 font-mono text-[10.5px] leading-relaxed text-[#c8d4e3]">
{JSON.stringify(
  {
    fidelity: entry.experimentalConfig.fidelity,
    scenarioId: entry.experimentalConfig.scenarioId ?? null,
    parameters: entry.experimentalConfig.params,
  },
  null,
  2,
)}
          </pre>
        </details>
      </Card>
    </div>
  );
}

/* ─────────────────────────── Entry editor ─────────────────────────── */

function EntryEditor({
  entry,
  onDeleted,
  onDuplicated,
}: {
  entry: NotebookEntry;
  onDeleted: () => void;
  onDuplicated: (copy: NotebookEntry) => void;
}) {
  const update = useNotebookStore((s) => s.update);
  const remove = useNotebookStore((s) => s.remove);
  const duplicate = useNotebookStore((s) => s.duplicate);
  const loadConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const setActiveExperiment = useSimulationStore((s) => s.setActiveExperiment);
  const addToCompare = useSimulationStore((s) => s.addToCompare);

  const [title, setTitle] = useState(entry.title);
  const [tagsText, setTagsText] = useState(entry.tags.join(', '));
  const [question, setQuestion] = useState(entry.question);
  const [hypothesis, setHypothesis] = useState(entry.hypothesis);
  const [independentVariable, setIndependentVariable] = useState(entry.independentVariable);
  const [dependentVariable, setDependentVariable] = useState(entry.dependentVariable);
  const [controlledVariables, setControlledVariables] = useState(entry.controlledVariables);
  const [interpretation, setInterpretation] = useState(entry.interpretation);
  const [limitations, setLimitations] = useState(entry.limitations);
  const [conclusion, setConclusion] = useState(entry.conclusion);
  const [notes, setNotes] = useState(entry.notes);
  const [tab, setTab] = useState('record');
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const parsedTags = useMemo(
    () =>
      Array.from(
        new Set(
          tagsText
            .split(',')
            .map((t) => t.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-'))
            .filter(Boolean),
        ),
      ),
    [tagsText],
  );

  const dirty =
    title !== entry.title ||
    question !== entry.question ||
    hypothesis !== entry.hypothesis ||
    independentVariable !== entry.independentVariable ||
    dependentVariable !== entry.dependentVariable ||
    controlledVariables !== entry.controlledVariables ||
    interpretation !== entry.interpretation ||
    limitations !== entry.limitations ||
    conclusion !== entry.conclusion ||
    notes !== entry.notes ||
    parsedTags.join(',') !== entry.tags.join(',');

  const saveChanges = async () => {
    if (!dirty || saving) return;
    if (!title.trim()) {
      toast.warning('A record title cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await update(entry.id, {
        title: title.trim(),
        tags: parsedTags,
        question,
        hypothesis,
        independentVariable,
        dependentVariable,
        controlledVariables,
        interpretation,
        limitations,
        conclusion,
        notes,
      });
      toast.success('Notebook record updated.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update this record.');
    } finally {
      setSaving(false);
    }
  };

  const discardChanges = () => {
    setTitle(entry.title);
    setTagsText(entry.tags.join(', '));
    setQuestion(entry.question);
    setHypothesis(entry.hypothesis);
    setIndependentVariable(entry.independentVariable);
    setDependentVariable(entry.dependentVariable);
    setControlledVariables(entry.controlledVariables);
    setInterpretation(entry.interpretation);
    setLimitations(entry.limitations);
    setConclusion(entry.conclusion);
    setNotes(entry.notes);
  };

  const handleRestore = () => {
    loadConfiguration(entry.experimentalConfig, { label: entry.title });
    setActiveExperiment(entry.sourceExperimentId ?? null);
  };

  const handleDuplicate = async () => {
    if (busy) return;
    setBusy('duplicate');
    try {
      const copy = await duplicate(entry.id);
      if (copy) {
        toast.success('Record duplicated. Editing the copy.');
        onDuplicated(copy);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not duplicate this record.');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy('delete');
    try {
      await remove(entry.id);
      setConfirmDelete(false);
      toast.info('Notebook record deleted.');
      onDeleted();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not delete this record.');
    } finally {
      setBusy(null);
    }
  };

  const handleExport = (kind: 'pdf' | 'csv' | 'json') => {
    try {
      if (kind === 'pdf') downloadNotebookPdf(entry);
      else if (kind === 'csv') downloadNotebookCsv(entry);
      else downloadNotebookJson(entry);
      toast.success(
        kind === 'pdf'
          ? 'PDF research record generated from stored outputs, including waveform plots.'
          : kind === 'csv'
            ? 'CSV exported.'
            : 'JSON exported with full configuration and stored outputs.',
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Export failed.');
    }
  };

  const meta = KIND_META[entry.kind];

  return (
    <div className="space-y-4">
      {/* Header card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={meta.variant}>{meta.label}</Badge>
              <span className="text-[10.5px] text-faint">Created {formatDateTime(entry.createdAt)}</span>
              <span className="text-[10.5px] text-faint">· Updated {formatDateTime(entry.updatedAt)}</span>
            </div>
            <h2 className="mt-2 text-[20px] font-semibold leading-snug tracking-[-0.025em] text-ink">
              {entry.title}
            </h2>
            <p className="mt-1 text-[11.5px] text-muted">{entry.model}</p>
          </div>
          <Button size="sm" className="h-9" onClick={handleRestore}>
            <RotateCcw className="size-3.5" />
            Restore configuration
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line-soft pt-3">
          <Button
            variant="secondary"
            size="sm"
            className="h-8 text-[11.5px]"
            onClick={() => {
              const ok = addToCompare({
                id: `notebook-${entry.id}`,
                label: entry.title,
                source: 'notebook',
                config: entry.experimentalConfig,
              });
              if (ok) toast.success('Added to the comparison tray. Open Compare in Experiments or Data Studio.');
            }}
          >
            <GitCompareArrows className="size-3.5" />
            Add to compare
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-[11.5px]"
            onClick={handleDuplicate}
            disabled={busy !== null}
          >
            <Copy className="size-3.5" />
            Duplicate
          </Button>
          <div className="mx-1 hidden h-5 w-px bg-line sm:block" />
          <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={() => handleExport('pdf')}>
            <FileText className="size-3.5" />
            PDF report
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={() => handleExport('csv')}>
            <Download className="size-3.5" />
            CSV
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={() => handleExport('json')}>
            <FileJson className="size-3.5" />
            JSON
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-8 text-[11.5px] text-faint hover:text-arterial"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="record">Record & notes</TabsTrigger>
          <TabsTrigger value="results">Results & graphs</TabsTrigger>
          <TabsTrigger value="config">Configuration</TabsTrigger>
        </TabsList>

        <TabsContent value="record">
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-ink">Editable research record</h3>
                <p className="mt-0.5 text-[11px] text-muted">
                  Edits update this record only. Saved simulation outputs and waveforms stay unchanged.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {dirty ? (
                  <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={discardChanges}>
                    Discard
                  </Button>
                ) : null}
                <Button size="sm" className="h-8 text-[11.5px]" onClick={saveChanges} disabled={!dirty || saving}>
                  {dirty ? <Save className="size-3.5" /> : <Check className="size-3.5" />}
                  {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
                </Button>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_240px]">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-title">
                    Experiment title
                  </label>
                  <Input id="nb-title" value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 text-xs" maxLength={140} />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-tags">
                    Tags <span className="font-normal text-faint">(comma-separated)</span>
                  </label>
                  <Input id="nb-tags" value={tagsText} onChange={(e) => setTagsText(e.target.value)} className="h-9 text-xs" maxLength={160} />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-question">
                  Research question
                </label>
                <Textarea id="nb-question" value={question} onChange={(e) => setQuestion(e.target.value)} className="min-h-[64px] text-xs" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-hypothesis">
                  Hypothesis
                </label>
                <Textarea id="nb-hypothesis" value={hypothesis} onChange={(e) => setHypothesis(e.target.value)} className="min-h-[72px] text-xs" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-independent">
                    Independent variable
                  </label>
                  <Textarea id="nb-independent" value={independentVariable} onChange={(e) => setIndependentVariable(e.target.value)} className="min-h-[60px] text-xs" />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-dependent">
                    Dependent variable
                  </label>
                  <Textarea id="nb-dependent" value={dependentVariable} onChange={(e) => setDependentVariable(e.target.value)} className="min-h-[60px] text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-controlled">
                  Controlled variables
                </label>
                <Textarea id="nb-controlled" value={controlledVariables} onChange={(e) => setControlledVariables(e.target.value)} className="min-h-[60px] text-xs" />
              </div>

              <div className="border-t border-line-soft pt-4">
                <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-interpretation">
                  Interpretation
                </label>
                <Textarea id="nb-interpretation" value={interpretation} onChange={(e) => setInterpretation(e.target.value)} className="min-h-[96px] text-xs" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-limitations">
                  Limitations
                </label>
                <Textarea id="nb-limitations" value={limitations} onChange={(e) => setLimitations(e.target.value)} className="min-h-[84px] text-xs" />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-conclusion">
                    Conclusion
                  </label>
                  <Textarea
                    id="nb-conclusion"
                    value={conclusion}
                    onChange={(e) => setConclusion(e.target.value)}
                    placeholder="Write your conclusion after reviewing the evidence."
                    className="min-h-[84px] text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-ink" htmlFor="nb-notes">
                    Notes
                  </label>
                  <Textarea
                    id="nb-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Scratch observations, follow-up questions, citations."
                    className="min-h-[84px] text-xs"
                  />
                </div>
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="results">
          <ResultsTab entry={entry} />
        </TabsContent>

        <TabsContent value="config">
          <ConfigTab entry={entry} />
        </TabsContent>
      </Tabs>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this notebook record?</DialogTitle>
            <DialogDescription>
              “{entry.title}” and its stored waveforms will be removed from local storage. This cannot
              be undone. Export it first if you want to keep a copy.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)} disabled={busy === 'delete'}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={busy === 'delete'}>
              <Trash2 className="size-3.5" />
              {busy === 'delete' ? 'Deleting…' : 'Delete record'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function NotebookPage() {
  useDocumentTitle('Research Notebook');
  const [searchParams, setSearchParams] = useSearchParams();
  const entries = useNotebookStore((s) => s.entries);
  const loaded = useNotebookStore((s) => s.loaded);
  const loading = useNotebookStore((s) => s.loading);
  const error = useNotebookStore((s) => s.error);
  const load = useNotebookStore((s) => s.load);

  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('entry'));

  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);

  useEffect(() => {
    const param = searchParams.get('entry');
    if (param) setSelectedId(param);
  }, [searchParams]);

  const selected = entries.find((e) => e.id === selectedId) ?? entries[0] ?? null;

  const selectEntry = (id: string) => {
    setSelectedId(id);
    setSearchParams({ entry: id }, { replace: true });
  };

  return (
    <div>
      <PageHeader
        title="Research Notebook"
        badge={<Badge variant="violet">Local reproducible records</Badge>}
        description="Saved experiments and states live in your browser (IndexedDB with a local fallback). Each record keeps its exact configuration, computed outputs, and aligned waveform, so you can restore or export it at any time. Import a JSON export to move records between browsers."
        actions={<ImportNotebookButton variant="secondary" size="sm" className="h-9" />}
      />

      {error ? (
        <div className="mb-4 rounded-xl border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[11.5px] text-warning" role="alert">
          Notebook storage reported: {error}. Records shown here are from the current session.
        </div>
      ) : null}

      {!loaded && loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12" aria-label="Loading notebook">
          <Card className="space-y-2 p-4 xl:col-span-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[86px] animate-pulse rounded-xl border border-line-soft bg-surface/60" />
            ))}
          </Card>
          <Card className="h-[360px] animate-pulse xl:col-span-8" />
        </div>
      ) : entries.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-line bg-card-2 text-muted">
            <NotebookPen className="size-5" />
          </div>
          <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-ink">Your notebook is empty</h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
            Run an experiment from the library, save a simulation state from the top toolbar, or save a
            custom sweep. CardioSim records the exact inputs, outputs, and waveform so any result can
            be reproduced.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Link to="/experiments">
              <Button size="sm" className="h-9">
                <BookOpen className="size-3.5" />
                Run an experiment
              </Button>
            </Link>
            <Link to="/data-studio">
              <Button variant="secondary" size="sm" className="h-9">
                Open Data Studio
              </Button>
            </Link>
          </div>
          <p className="mt-4 max-w-md text-[10.5px] leading-relaxed text-faint">
            Data stays on this computer. Do not store personal medical information in the notebook.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-4">
            <EntryList entries={entries} selectedId={selected?.id ?? null} onSelect={selectEntry} />
          </div>
          <div className="min-w-0 xl:col-span-8">
            {selected ? (
              <EntryEditor
                key={selected.id}
                entry={selected}
                onDeleted={() => {
                  setSelectedId(null);
                  setSearchParams({}, { replace: true });
                }}
                onDuplicated={(copy) => selectEntry(copy.id)}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
