import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Download,
  FileJson,
  GitCompareArrows,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GraphCard } from '@/components/charts/GraphCard';
import { chartLayout, type WaveformSignal } from '@/components/charts/chartBuilders';
import { useSimulationStore } from '@/store/useSimulationStore';
import { METRIC_DEFINITIONS, type MetricKey } from '@/engine/analysis';
import { runSteadyCached } from '@/utils/experimentRunner';
import { downloadCsv, downloadJson, safeFilename } from '@/utils/download';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

const STATE_COLORS = ['#F06469', '#5799E8', '#43C6A1'];

const COMPARE_METRICS: MetricKey[] = [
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
  'meanPulmonaryArteryPressure',
  'do2',
  'svrCalculated',
];

type OverlaySignal = 'pv' | WaveformSignal;

const SIGNAL_OPTIONS: { value: OverlaySignal; label: string; unit: string }[] = [
  { value: 'pv', label: 'Pressure–volume loop', unit: 'mmHg vs mL' },
  { value: 'pAorta', label: 'Aortic pressure', unit: 'mmHg' },
  { value: 'pLv', label: 'LV pressure', unit: 'mmHg' },
  { value: 'vLv', label: 'LV volume', unit: 'mL' },
  { value: 'flowAortic', label: 'Aortic flow', unit: 'mL/s' },
  { value: 'ecg', label: 'Synthetic ECG', unit: 'mV' },
];

export function ComparisonPanel({ className }: { className?: string }) {
  const tray = useSimulationStore((s) => s.compareTray);
  const removeFromCompare = useSimulationStore((s) => s.removeFromCompare);
  const clearCompare = useSimulationStore((s) => s.clearCompare);
  const addCurrentToCompare = useSimulationStore((s) => s.addCurrentToCompare);
  const loadConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const [signal, setSignal] = useState<OverlaySignal>('pAorta');

  const trayKey = tray
    .map((t) => `${t.id}:${t.config.fidelity}:${JSON.stringify(t.config.params)}`)
    .join('|');

  const entries = useMemo(() => {
    return tray.map((item) => {
      try {
        return { item, analysis: runSteadyCached(item.config.params, item.config.fidelity), error: null };
      } catch (error) {
        return {
          item,
          analysis: null,
          error: error instanceof Error ? error.message : 'Steady-state run failed.',
        };
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    });
  }, [trayKey]);

  const valid = entries.filter(
    (e): e is { item: (typeof entries)[number]['item']; analysis: NonNullable<(typeof entries)[number]['analysis']>; error: null } =>
      e.analysis !== null,
  );

  const signalMeta = SIGNAL_OPTIONS.find((s) => s.value === signal)!;

  const overlayData = useMemo(() => {
    return valid.map((entry, index) => {
      const color = STATE_COLORS[index % STATE_COLORS.length];
      const wf = entry.analysis.waveforms;
      if (signal === 'pv') {
        return {
          type: 'scatter',
          mode: 'lines',
          name: entry.item.label,
          x: wf.vLv,
          y: wf.pLv,
          line: { color, width: index === 0 ? 2.2 : 1.9 },
          hovertemplate: '%{x:.1f} mL, %{y:.1f} mmHg<extra>' + entry.item.label + '</extra>',
        };
      }
      return {
        type: 'scatter',
        mode: 'lines',
        name: entry.item.label,
        x: wf.cycleFraction,
        y: wf[signal] as number[],
        line: { color, width: index === 0 ? 2.3 : 1.9, dash: index === 2 ? 'dot' : 'solid' },
        hovertemplate: `%{x:.3f}, %{y:.2f} ${signalMeta.unit}<extra>${entry.item.label}</extra>`,
      };
    });
  }, [valid, signal, signalMeta.unit]);

  const overlayLayout = useMemo(
    () =>
      chartLayout({
        showLegend: true,
        xTitle: signal === 'pv' ? 'LV volume (mL)' : 'Cycle fraction',
        yTitle: signal === 'pv' ? 'LV pressure (mmHg)' : `${signalMeta.label} (${signalMeta.unit})`,
        xRange: signal === 'pv' ? undefined : [0, 1],
        margin: { l: 54, r: 14, t: 34, b: 44 },
      }),
    [signal, signalMeta],
  );

  const exportCsv = () => {
    if (valid.length === 0) {
      toast.warning('Add at least one configuration to compare first.');
      return;
    }
    const rows = valid.map((entry) => {
      const row: Record<string, unknown> = {
        state: entry.item.label,
        source: entry.item.source,
        fidelity: entry.item.config.fidelity,
        scenario: entry.item.config.scenarioId ?? 'custom',
      };
      for (const key of COMPARE_METRICS) {
        const def = METRIC_DEFINITIONS[key];
        row[`${key}_${def.unit}`] = Number(def.accessor(entry.analysis.snapshot).toFixed(def.digits + 2));
      }
      return row;
    });
    downloadCsv(rows, 'cardiosim-comparison.csv');
    toast.success('Comparison table exported as CSV.');
  };

  const exportJson = () => {
    if (valid.length === 0) {
      toast.warning('Add at least one configuration to compare first.');
      return;
    }
    downloadJson(
      {
        generatedAt: new Date().toISOString(),
        model: 'CardioSim educational 0D model',
        states: valid.map((entry) => ({
          label: entry.item.label,
          source: entry.item.source,
          config: entry.item.config,
          outputs: {
            cardiac: entry.analysis.snapshot.cardiac,
            derived: entry.analysis.snapshot.derived,
            oxygen: entry.analysis.snapshot.oxygen,
            effective: entry.analysis.snapshot.effective,
            autonomic: entry.analysis.snapshot.autonomic,
          },
        })),
      },
      'cardiosim-comparison.json',
    );
    toast.success('Comparison configurations and steady outputs exported as JSON.');
  };

  if (tray.length === 0) {
    return (
      <Card className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
        <div className="flex size-11 items-center justify-center rounded-xl border border-line bg-card-2 text-muted">
          <GitCompareArrows className="size-5" />
        </div>
        <h3 className="mt-3 text-[15px] font-semibold text-ink">No states in the comparison tray</h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted">
          Add up to three simulation states, experiment results, or notebook records. CardioSim
          re-runs each configuration to steady state and overlays the outputs, waveforms, and PV
          loops.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" className="h-9" onClick={() => addCurrentToCompare()}>
            Add current state
          </Button>
          <Link to="/experiments">
            <Button variant="secondary" size="sm" className="h-9">
              Browse experiments
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  const headers = [0, 1, 2].slice(0, valid.length);

  return (
    <div className={cn('space-y-4', className)}>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitCompareArrows className="size-4 text-muted" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                Comparison mode
              </h2>
              <Badge variant="neutral">{tray.length} / 3 states</Badge>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Each state is recomputed from its stored parameters and fidelity (10 s warm-up, aligned
              cycle). Differences are relative to the first state.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="h-8 text-[11.5px]"
              onClick={() => addCurrentToCompare()}
              disabled={tray.length >= 3}
            >
              Add current state
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={exportCsv}>
              <Download className="size-3" />
              CSV
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={exportJson}>
              <FileJson className="size-3" />
              JSON
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-[11.5px] text-faint hover:text-arterial"
              onClick={() => {
                clearCompare();
                toast.info('Comparison tray cleared.');
              }}
            >
              <Trash2 className="size-3" />
              Clear
            </Button>
          </div>
        </div>

        {/* State chips */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry, index) => {
            const color = STATE_COLORS[index % STATE_COLORS.length];
            return (
              <div
                key={entry.item.id}
                className="flex items-start gap-2.5 rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5"
              >
                <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-ink" title={entry.item.label}>
                    {entry.item.label}
                  </p>
                  <p className="mt-0.5 text-[10px] text-faint">
                    {entry.item.config.fidelity === 'coupled' ? 'Level 2 · coupled' : 'Level 1 · lumped'} ·{' '}
                    {entry.item.source === 'current'
                      ? 'current state'
                      : entry.item.source === 'notebook'
                        ? 'notebook record'
                        : 'experiment'}
                  </p>
                  {entry.error ? (
                    <p className="mt-1 text-[10.5px] text-arterial">{entry.error}</p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => loadConfiguration(entry.item.config, { label: entry.item.label })}
                    aria-label={`Restore configuration ${entry.item.label}`}
                    title="Restore this configuration in the simulator"
                    className="inline-flex size-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-card-2 hover:text-ink"
                  >
                    <RotateCcw className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromCompare(entry.item.id)}
                    aria-label={`Remove ${entry.item.label} from comparison`}
                    title="Remove from comparison"
                    className="inline-flex size-7 items-center justify-center rounded-md text-faint transition-colors hover:bg-card-2 hover:text-arterial"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {tray.length < 3 ? (
          <p className="mt-2 text-[10.5px] text-faint">
            {3 - tray.length} slot{3 - tray.length === 1 ? '' : 's'} free. You can add the current
            simulator state at any time.
          </p>
        ) : (
          <p className="mt-2 text-[10.5px] text-faint">
            Comparison tray is full (maximum 3 states). Remove one to add another.
          </p>
        )}
      </Card>

      {valid.length > 0 ? (
        <>
          <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
            <GraphCard
              className="2xl:col-span-7"
              title="Overlayed cardiac cycle"
              description="One aligned cycle per configuration; x is cycle fraction (0–1)"
              badge={
                <Badge variant="neutral">
                  {signal === 'pv' ? 'Pressure–volume loop' : signalMeta.label}
                </Badge>
              }
              headerRight={
                <Select value={signal} onValueChange={(v) => setSignal(v as OverlaySignal)}>
                  <SelectTrigger className="h-8 w-[158px] text-[11px]" aria-label="Overlay signal">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SIGNAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
              data={overlayData}
              layout={overlayLayout}
              height={300}
              filename={`comparison-${safeFilename(signal === 'pv' ? 'pv-loop' : signal)}`}
              ariaLabel={`Comparison overlay of ${signalMeta.label}`}
            />

            <Card className="flex flex-col p-4 sm:p-5 2xl:col-span-5">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Output differences</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Steady-state outputs from the same engine. Change is shown relative to the first
                state in the tray.
              </p>
              <div className="mt-3 flex-1 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left">
                  <thead>
                    <tr className="border-b border-line text-[10px] uppercase tracking-[0.06em] text-faint">
                      <th className="py-2 pr-2 font-medium">Metric</th>
                      {headers.map((i) => {
                        const entry = valid[i];
                        if (!entry) return null;
                        return (
                          <th key={i} className="px-2 py-2 text-right font-medium">
                            <span className="flex items-center justify-end gap-1.5">
                              <span
                                className="size-1.5 rounded-full"
                                style={{ backgroundColor: STATE_COLORS[i % STATE_COLORS.length] }}
                              />
                              <span className="max-w-[104px] truncate normal-case tracking-normal text-muted" title={entry.item.label}>
                                {entry.item.label}
                              </span>
                            </span>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {COMPARE_METRICS.map((key) => {
                      const def = METRIC_DEFINITIONS[key];
                      const first = def.accessor(valid[0].analysis.snapshot);
                      return (
                        <tr key={key} className="border-b border-line-soft last:border-b-0">
                          <td className="py-2 pr-2">
                            <span className="text-[11px] text-muted">{def.shortLabel}</span>
                            <span className="ml-1 text-[9.5px] text-faint">{def.unit}</span>
                          </td>
                          {headers.map((i) => {
                            const entry = valid[i];
                            if (!entry) return null;
                            const value = def.accessor(entry.analysis.snapshot);
                            const pct = first !== 0 ? ((value - first) / Math.abs(first)) * 100 : 0;
                            return (
                              <td key={i} className="px-2 py-2 text-right align-top">
                                <div className="mono text-[11px] font-medium text-ink">
                                  {value.toLocaleString('en-US', {
                                    minimumFractionDigits: def.digits,
                                    maximumFractionDigits: def.digits,
                                  })}
                                </div>
                                {i > 0 ? (
                                  <div
                                    className={cn(
                                      'mono text-[9.5px]',
                                      Math.abs(pct) < 0.05
                                        ? 'text-faint'
                                        : pct > 0
                                          ? 'text-[#f29a9d]'
                                          : 'text-[#9cc9f7]',
                                    )}
                                  >
                                    {pct >= 0 ? '+' : '−'}
                                    {Math.abs(pct).toFixed(1)}%
                                  </div>
                                ) : null}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-faint">
                Units follow the helper definitions. Metrics marked as fractions are shown as ratios;
                percentages are used only for relative change.
              </p>
            </Card>
          </div>
          {valid.length < tray.length ? (
            <p className="text-[11px] text-warning">
              One or more states could not be recomputed. Remove them and add the configuration again.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export { COMPARE_METRICS };
