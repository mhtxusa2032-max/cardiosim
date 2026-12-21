import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronUp, Minus } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { InfoTip } from '@/components/ui/tooltip';
import { AnimatedNumber } from './AnimatedNumber';
import { Sparkline } from '@/components/charts/Sparkline';
import { useSimulationHistory } from '@/hooks/useSimulationHistory';
import {
  getBaselineSnapshot,
  useSimulationStore,
} from '@/store/useSimulationStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import type { OverviewMetricDef } from '@/data/metricCards';
import { formatNumber, formatSigned, relativeChange } from '@/utils/format';
import { cn } from '@/utils/cn';

export function MetricCard({ metric }: { metric: OverviewMetricDef }) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const highlighted = useSimulationStore((s) => s.highlightedVariables);
  const windowSeconds = useSettingsStore((s) => Math.min(8, Math.max(4, s.graphWindowSeconds)));
  const history = useSimulationHistory(windowSeconds);
  const [expanded, setExpanded] = useState(false);
  const baseline = useMemo(() => getBaselineSnapshot(), []);

  const value = metric.value(snapshot);
  const baseValue = metric.value(baseline);
  const change = value - baseValue;
  const changePct = relativeChange(value, baseValue);
  const isChanged = Math.abs(change) > (metric.digits === 0 ? 0.5 : 0.005);
  const isHighlighted = highlighted.includes(metric.id);
  const dimmed = highlighted.length > 0 && !isHighlighted;

  const sparkValues = useMemo(
    () => history.filter((_, i) => i % 3 === 0).map((s) => s[metric.historyKey]),
    [history, metric.historyKey],
  );
  const windowValues = sparkValues.length > 0 ? sparkValues : [value];
  const min = Math.min(...windowValues);
  const max = Math.max(...windowValues);

  const DeltaIcon = !isChanged ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  const deltaText = `${formatSigned(change, metric.digits === 0 ? 0 : Math.min(metric.digits, 1))} ${metric.unit}`;
  const pctText = `${changePct > 0 ? '+' : changePct < 0 ? '−' : ''}${Math.abs(changePct).toFixed(1)}%`;

  return (
    <Card
      className={cn(
        'relative overflow-hidden transition-[border-color,box-shadow,opacity,background-color] duration-300',
        expanded && 'bg-[#17212f]',
        isHighlighted && 'border-venous/70 shadow-[0_0_0_1px_rgba(87,153,232,0.35),0_0_28px_rgba(87,153,232,0.12)]',
        dimmed && 'opacity-65',
      )}
      data-metric-id={metric.id}
    >
      <div className="flex h-full flex-col px-4 pb-3.5 pt-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-xs font-medium text-muted">{metric.label}</span>
            <InfoTip side="top">
              <span className="font-medium text-ink">{metric.label}.</span> {metric.description}{' '}
              {metric.detail}
            </InfoTip>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${metric.label} details` : `Expand ${metric.label} details`}
            className="-mr-1 -mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-card-2 hover:text-ink"
          >
            {expanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        </div>

        <div className="mt-1.5 flex items-end gap-1.5">
          <AnimatedNumber
            value={value}
            digits={metric.digits}
            className="text-[29px] font-semibold leading-none tracking-[-0.035em] text-ink"
          />
          <span className="mb-0.5 text-[11px] font-medium text-faint">{metric.unit}</span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium leading-4',
              !isChanged
                ? 'border-line bg-surface text-faint'
                : change > 0
                  ? 'border-arterial/20 bg-arterial/8 text-[#f29a9d]'
                  : 'border-venous/20 bg-venous/8 text-[#9cc9f7]',
            )}
            title={`Change from resting baseline: ${deltaText} (${pctText})`}
          >
            <DeltaIcon className="size-3" />
            <span className="tabular">{pctText}</span>
            <span className="hidden text-[10px] font-normal opacity-75 2xl:inline">vs baseline</span>
          </span>
          <div className="flex min-w-0 flex-1 justify-end">
            <Sparkline
              values={sparkValues}
              color={metric.color}
              baseline={baseValue}
              showBaseline
              width={84}
              height={28}
              className="h-7 w-full min-w-[40px] max-w-[84px]"
              ariaLabel={`${metric.label} trend over the last ${windowSeconds} seconds`}
            />
          </div>
        </div>

        {expanded ? (
          <div className="mt-3 space-y-2.5 border-t border-line-soft pt-3 text-[11px] leading-relaxed text-muted">
            <p>{metric.detail}</p>
            <div className="rounded-lg border border-line-soft bg-surface/70 px-2.5 py-2">
              <p className="label-caps mb-1">Relationship</p>
              <code className="font-mono text-[11px] text-ink">{metric.equation}</code>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-[10px] text-faint">Baseline value</p>
                <p className="mono mt-0.5 text-[11px] text-ink">
                  {formatNumber(baseValue, metric.digits)} {metric.unit}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-faint">Change from baseline</p>
                <p className="mono mt-0.5 text-[11px] text-ink">
                  {deltaText} <span className="text-faint">({pctText})</span>
                </p>
              </div>
              <div>
                <p className="text-[10px] text-faint">Window range</p>
                <p className="mono mt-0.5 text-[11px] text-ink">
                  {formatNumber(min, metric.digits)}–{formatNumber(max, metric.digits)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-faint">Simulation time</p>
                <p className="mono mt-0.5 text-[11px] text-ink">{snapshot.time.toFixed(2)} s</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
              <Link
                to={`/equations?eq=${metric.equationId}`}
                className="font-medium text-venous transition-colors hover:text-[#9cc9f7]"
              >
                Open equation →
              </Link>
              <Link
                to="/heart-lab"
                className="font-medium text-venous transition-colors hover:text-[#9cc9f7]"
              >
                Inspect in Heart Lab →
              </Link>
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
