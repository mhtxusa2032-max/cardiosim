import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CircleCheck,
  Search,
  Sigma,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/primitives';
import {
  EQUATIONS,
  EQUATION_BY_ID,
  EQUATION_CATEGORIES,
  parseMathMarkup,
  describeParameter,
  type EquationCategory,
  type EquationEntry,
} from '@/data/equations';
import { OVERVIEW_METRICS } from '@/data/metricCards';

const OVERVIEW_METRIC_IDS = OVERVIEW_METRICS.map((metric) => metric.id as string);
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { toast } from '@/store/useToastStore';
import { formatNumber } from '@/utils/format';
import { cn } from '@/utils/cn';

/* ─────────────────────────── Math text ─────────────────────────── */

function MathText({ children, className }: { children: string; className?: string }) {
  const segments = useMemo(() => parseMathMarkup(children), [children]);
  return (
    <span className={className}>
      {segments.map((seg, i) => {
        if (seg.script === 'sub') {
          return (
            <sub key={i} className="text-[0.72em] leading-none">
              {seg.text}
            </sub>
          );
        }
        if (seg.script === 'sup') {
          return (
            <sup key={i} className="text-[0.72em] leading-none">
              {seg.text}
            </sup>
          );
        }
        return <span key={i}>{seg.text}</span>;
      })}
    </span>
  );
}

/* ─────────────────────────── Equation list ─────────────────────────── */

function EquationList({
  equations,
  activeId,
  onSelect,
}: {
  equations: EquationEntry[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="max-h-[860px] space-y-1.5 overflow-y-auto pr-1">
      {equations.map((eq) => {
        const active = eq.id === activeId;
        return (
          <button
            key={eq.id}
            type="button"
            onClick={() => onSelect(eq.id)}
            aria-pressed={active}
            className={cn(
              'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
              active
                ? 'border-venous/45 bg-venous/8'
                : 'border-line-soft bg-surface/45 hover:border-line hover:bg-card-2/60',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-medium uppercase tracking-[0.07em] text-faint">
                {eq.category}
              </span>
              {active ? <span className="size-1.5 shrink-0 rounded-full bg-venous" /> : null}
            </div>
            <p className={cn('mt-1 text-xs font-medium leading-snug', active ? 'text-ink' : 'text-[#d5deea]')}>
              {eq.title}
            </p>
            <p className="mono mt-1 truncate text-[10.5px] text-faint">
              <MathText>{eq.expression}</MathText>
            </p>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── Equation detail ─────────────────────────── */

function DetailBlock({
  icon: Icon,
  title,
  tone = 'neutral',
  children,
}: {
  icon: React.ElementType;
  title: string;
  tone?: 'neutral' | 'warning' | 'positive';
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-line-soft pt-4">
      <h3 className="flex items-center gap-2 text-[13px] font-semibold tracking-[-0.005em] text-ink">
        <Icon
          className={cn(
            'size-3.5',
            tone === 'warning' ? 'text-warning' : tone === 'positive' ? 'text-positive' : 'text-muted',
          )}
        />
        {title}
      </h3>
      <div className="mt-2 text-[12px] leading-relaxed text-muted">{children}</div>
    </section>
  );
}

function EquationDetail({ eq }: { eq: EquationEntry }) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const params = useSimulationStore((s) => s.params);
  const running = useSimulationStore((s) => s.running);
  const setHighlightedVariables = useSimulationStore((s) => s.setHighlightedVariables);
  const navigate = useNavigate();

  const liveValues = useMemo(() => eq.live(params, snapshot), [eq, params, snapshot]);
  const example = useMemo(() => eq.example(params, snapshot), [eq, params, snapshot]);

  // Only highlight keys that match a card on the Overview page.
  const highlightKeys = useMemo(
    () => eq.relatedKeys.filter((key) => OVERVIEW_METRIC_IDS.includes(key)),
    [eq.relatedKeys],
  );

  const handleHighlight = () => {
    if (highlightKeys.length === 0) return;
    setHighlightedVariables(highlightKeys, 5000);
    toast.info(
      `Highlighted ${highlightKeys.length} related overview metric${highlightKeys.length === 1 ? '' : 's'} for 5 seconds.`,
    );
    navigate('/');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="venous">{eq.category}</Badge>
              <span className="font-mono text-[10px] text-faint">{eq.id}</span>
            </div>
            <h2 className="mt-2 text-[21px] font-semibold leading-snug tracking-[-0.025em] text-ink">
              {eq.title}
            </h2>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="h-8 shrink-0 text-[11.5px]"
            onClick={handleHighlight}
            disabled={highlightKeys.length === 0}
            title={
              highlightKeys.length === 0
                ? 'This equation has no matching overview metric card'
                : `Highlight ${highlightKeys.length} overview metric${highlightKeys.length === 1 ? '' : 's'}`
            }
          >
            <Sparkles className="size-3.5" />
            Highlight in overview
          </Button>
        </div>

        <div className="mt-4 rounded-xl border border-line bg-[#0d141f] px-4 py-3.5">
          <p className="label-caps mb-1.5">Model expression</p>
          <p className="mono overflow-x-auto whitespace-nowrap text-[15px] font-medium leading-relaxed text-ink sm:whitespace-normal">
            <MathText>{eq.expression}</MathText>
          </p>
        </div>

        <p className="mt-3 text-[12.5px] leading-relaxed text-muted">{eq.summary}</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left">
            <thead>
              <tr className="border-b border-line text-[10px] uppercase tracking-[0.06em] text-faint">
                <th className="w-[110px] py-2 pr-2 font-medium">Symbol</th>
                <th className="px-2 py-2 font-medium">Meaning</th>
                <th className="py-2 pl-2 text-right font-medium">Unit</th>
              </tr>
            </thead>
            <tbody>
              {eq.variables.map((v) => (
                <tr key={v.symbol} className="border-b border-line-soft last:border-b-0">
                  <td className="mono py-2 pr-2 text-[12px] text-ink">
                    <MathText>{v.symbol}</MathText>
                  </td>
                  <td className="px-2 py-2 text-[11.5px] text-muted">{v.name}</td>
                  <td className="py-2 pl-2 text-right text-[11px] text-faint">{v.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-ink">Live values from the running simulation</h3>
            <p className="mt-0.5 text-[11px] text-muted">
              Evaluated from the current engine snapshot. Change inputs or play the simulation to see them move.
            </p>
          </div>
          <Badge variant={running ? 'success' : 'neutral'}>
            <span className={cn('size-1.5 rounded-full', running ? 'bg-positive animate-pulse-soft' : 'bg-faint')} />
            {running ? 'Live' : 'Paused · current state'}
          </Badge>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {liveValues.map((v) => (
            <div key={v.key} className="rounded-xl border border-line-soft bg-surface/55 px-3 py-2.5">
              <dt className="flex items-center justify-between gap-2">
                <span className="mono text-[10.5px] text-faint">
                  <MathText>{v.symbol}</MathText>
                </span>
                <span className="truncate text-[9.5px] text-faint">{v.label}</span>
              </dt>
              <dd className="mt-1.5 flex items-end gap-1">
                <span className="mono text-[18px] font-semibold leading-none tracking-[-0.02em] text-ink">
                  {Number.isFinite(v.value) ? formatNumber(v.value, v.digits) : '—'}
                </span>
                {v.unit ? <span className="mb-0.5 text-[10px] text-faint">{v.unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 rounded-xl border border-line-soft bg-surface/55 px-3.5 py-3">
          <p className="label-caps mb-2">Worked example from the current state</p>
          <p className="text-[11.5px] leading-relaxed text-muted">
            <span className="font-medium text-ink">Substitute: </span>
            <MathText>{example.substitution}</MathText>
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-line-soft pt-2">
            <span className="text-[10.5px] uppercase tracking-[0.06em] text-faint">Result</span>
            <span className="mono text-[13px] font-semibold leading-relaxed text-ink">
              <MathText>{example.result}</MathText>
            </span>
            {example.resultUnit ? (
              <span className="text-[10.5px] text-faint">{example.resultUnit}</span>
            ) : null}
          </div>
        </div>

        <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
          Live values use the present simulation state, which may be mid-beat. For cycle-averaged
          reference values, see the steady-state runs in Data Studio.
        </p>
      </Card>

      <Card className="space-y-4 p-4 sm:p-5">
        <div>
          <h3 className="text-[14px] font-semibold text-ink">Scientific transparency</h3>
          <p className="mt-0.5 text-[11px] text-muted">
            What this relation assumes, where it applies, and where it stops being valid.
          </p>
        </div>

        <DetailBlock icon={CircleCheck} title="Assumptions" tone="positive">
          <ul className="space-y-1.5">
            {eq.assumptions.map((a) => (
              <li key={a} className="flex gap-2">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-positive/70" aria-hidden="true" />
                <span>{a}</span>
              </li>
            ))}
          </ul>
        </DetailBlock>

        <DetailBlock icon={BookOpen} title="Applicability in CardioSim">
          <p>{eq.applicability}</p>
        </DetailBlock>

        <DetailBlock icon={TriangleAlert} title="Limitations" tone="warning">
          <ul className="space-y-1.5">
            {eq.limitations.map((l) => (
              <li key={l} className="flex gap-2">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-warning/70" aria-hidden="true" />
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </DetailBlock>

        <DetailBlock icon={Sigma} title="Used in">
          <div className="flex flex-wrap gap-1.5">
            {eq.usedIn.map((u) => (
              <span
                key={u}
                className="rounded-lg border border-line bg-card-2 px-2.5 py-1 text-[11px] text-muted"
              >
                {u}
              </span>
            ))}
          </div>
        </DetailBlock>

        {eq.relatedKeys.length > 0 ? (
          <DetailBlock icon={Sparkles} title="Related parameters and overview metrics">
            <div className="flex flex-wrap gap-1.5">
              {eq.relatedKeys.map((key) => (
                <span
                  key={key}
                  className="rounded-lg border border-line-soft bg-surface px-2.5 py-1 text-[11px] text-muted"
                >
                  {describeParameter(key)}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
              {highlightKeys.length > 0
                ? 'Use “Highlight in overview” to locate the linked metric cards on the Overview page.'
                : 'This equation does not map to any of the six live metric cards on the Overview page.'}
            </p>
          </DetailBlock>
        ) : null}
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink">See these equations applied to live data</p>
          <p className="mt-0.5 text-[11px] text-faint">
            Hemodynamics Lab evaluates the central formulas against the current engine snapshot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={() => navigate('/hemodynamics')}>
            Hemodynamics Lab
            <ArrowRight className="size-3.5" />
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={() => navigate('/data-studio')}>
            Data Studio
          </Button>
        </div>
      </Card>
    </div>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function EquationsPage() {
  useDocumentTitle('Equations & Models');
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | EquationCategory>('All');
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const eq = searchParams.get('eq');
    return eq && EQUATION_BY_ID[eq] ? eq : null;
  });

  useEffect(() => {
    const param = searchParams.get('eq');
    if (param && EQUATION_BY_ID[param]) {
      setSelectedId(param);
      setCategory('All');
      setQuery('');
    }
  }, [searchParams]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const eq of EQUATIONS) map.set(eq.category, (map.get(eq.category) ?? 0) + 1);
    return map;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EQUATIONS.filter((eq) => {
      if (category !== 'All' && eq.category !== category) return false;
      if (!q) return true;
      return (
        eq.title.toLowerCase().includes(q) ||
        eq.expression.toLowerCase().includes(q) ||
        eq.summary.toLowerCase().includes(q) ||
        eq.id.toLowerCase().includes(q) ||
        eq.variables.some((v) => v.name.toLowerCase().includes(q) || v.symbol.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  const selected = filtered.find((eq) => eq.id === selectedId) ?? filtered[0] ?? null;

  const selectEquation = (id: string) => {
    setSelectedId(id);
    setSearchParams({ eq: id }, { replace: true });
  };

  const clearFilters = () => {
    setQuery('');
    setCategory('All');
  };

  return (
    <div>
      <PageHeader
        title="Equations & Models"
        badge={<Badge variant="arterial">Reference library</Badge>}
        description={`The ${EQUATIONS.length} mathematical relations behind the CardioSim engine. Each entry shows its live value from the running model, a worked substitution, assumptions, applicability, and limitations.`}
        actions={
          <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2 text-[11px] text-muted">
            <Sigma className="size-3.5 text-venous" />
            <span>
              <span className="mono font-semibold text-ink">{EQUATIONS.length}</span> equations ·{' '}
              <span className="mono font-semibold text-ink">{EQUATION_CATEGORIES.length}</span> categories
            </span>
          </div>
        }
      />

      <Card className="mb-4 p-3.5 sm:p-4">
        <div>
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, symbol, expression, or variable"
              aria-label="Search equations"
              className="h-9 pl-8 text-xs"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter equations by category">
            <button
              type="button"
              onClick={() => setCategory('All')}
              aria-pressed={category === 'All'}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                category === 'All'
                  ? 'border-venous/45 bg-venous/10 text-ink'
                  : 'border-line bg-surface/50 text-muted hover:border-line hover:text-ink',
              )}
            >
              All <span className="mono ml-0.5 text-[10px] opacity-70">{EQUATIONS.length}</span>
            </button>
            {EQUATION_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                aria-pressed={category === cat}
                className={cn(
                  'rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                  category === cat
                    ? 'border-venous/45 bg-venous/10 text-ink'
                    : 'border-line bg-surface/50 text-muted hover:border-line hover:text-ink',
                )}
              >
                {cat} <span className="mono ml-0.5 text-[10px] opacity-70">{categoryCounts.get(cat) ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      {selected ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-4">
            <Card className="p-3 sm:p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                <h2 className="text-[13px] font-semibold text-ink">Equation library</h2>
                <span className="text-[10.5px] text-faint">
                  Showing {filtered.length} of {EQUATIONS.length}
                </span>
              </div>
              <EquationList equations={filtered} activeId={selected.id} onSelect={selectEquation} />
            </Card>
          </div>
          <div className="min-w-0 xl:col-span-8">
            <EquationDetail key={selected.id} eq={selected} />
          </div>
        </div>
      ) : (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-line bg-card-2 text-muted">
            <Search className="size-5" />
          </div>
          <h2 className="mt-4 text-[17px] font-semibold tracking-[-0.02em] text-ink">No equations match</h2>
          <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted">
            {query.trim()
              ? `No equation matches “${query.trim()}” in this category.`
              : 'No equations are listed in this category.'}
          </p>
          <Button variant="secondary" size="sm" className="mt-4 h-8 text-[11.5px]" onClick={clearFilters}>
            Clear search and filters
          </Button>
        </Card>
      )}
    </div>
  );
}
