import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CircleCheck, Info, Pin, RotateCcw, TriangleAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/primitives';
import { InfoTip } from '@/components/ui/tooltip';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import {
  getBaselineSnapshot,
  useSimulationStore,
} from '@/store/useSimulationStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { formatPercent, formatSigned } from '@/utils/format';
import { cn } from '@/utils/cn';

/* ─────────────────────────── Feedback loop ─────────────────────────── */

function FeedbackLoopCard() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { autonomic, effective, cardiac, flows, parameters, fidelity } = snapshot;
  const enabled = parameters.baroreflexEnabled && fidelity === 'coupled';
  const lumped = fidelity === 'lumped';
  const errorPct = autonomic.baroreflexError * 100;
  const direction =
    !enabled
      ? 'Open-loop: baroreflex correction is off.'
      : Math.abs(errorPct) < 0.4
        ? 'Filtered pressure is near the setpoint; little reflex correction.'
        : errorPct > 0
          ? 'Pressure above setpoint → parasympathetic ↑, sympathetic ↓.'
          : 'Pressure below setpoint → parasympathetic ↓, sympathetic ↑.';

  const nodes = [
    {
      step: '1',
      title: 'Arterial pressure',
      value: `${autonomic.baroreflexSignal.toFixed(1)} mmHg`,
      sub: `Filtered MAP vs setpoint ${parameters.baroreflexSetpoint.toFixed(0)} mmHg · beat MAP ${cardiac.map.toFixed(1)}`,
    },
    {
      step: '2',
      title: 'Baroreceptor error',
      value: `${errorPct >= 0 ? '+' : '−'}${Math.abs(errorPct).toFixed(2)}%`,
      sub: '(filtered MAP − setpoint) / setpoint',
    },
    {
      step: '3',
      title: 'Brainstem integration',
      value: `Sym ${autonomic.effectiveSympathetic.toFixed(2)} · Para ${autonomic.effectiveParasympathetic.toFixed(2)}`,
      sub: `Central tones ${parameters.sympatheticTone.toFixed(2)} / ${parameters.parasympatheticTone.toFixed(2)} adjusted with gain ${parameters.baroreflexGain.toFixed(2)}`,
    },
    {
      step: '4',
      title: 'Autonomic response',
      value: `HR ×${autonomic.heartRateFactor.toFixed(2)} · Inotropy ×${autonomic.contractilityFactor.toFixed(2)}`,
      sub: `Resistance ×${autonomic.resistanceFactor.toFixed(2)} · Venous tone ${autonomic.venousToneEffective.toFixed(2)}`,
    },
    {
      step: '5',
      title: 'Cardiovascular output',
      value: `${effective.heartRate.toFixed(1)} bpm · ${cardiac.cardiacOutput.toFixed(2)} L/min`,
      sub: `MAP ${cardiac.map.toFixed(0)} mmHg · venous return ${flows.venousReturn.toFixed(0)} mL/s`,
    },
  ];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Baroreflex feedback loop</h2>
            <InfoTip side="top">
              A simplified negative-feedback loop. Filtered arterial pressure is compared with a
              setpoint, and the error shifts sympathetic and parasympathetic drive. Filter time
              constant τ = 2.5 s. All node values come from the live engine state.
            </InfoTip>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{direction}</p>
        </div>
        <Badge variant={lumped ? 'warning' : enabled ? 'success' : 'neutral'}>
          {lumped ? 'Level 1 · autonomic layer off' : enabled ? 'Feedback ON' : 'Feedback OFF'}
        </Badge>
      </div>

      <div className="mt-4 flex flex-col gap-1.5 lg:flex-row lg:items-stretch lg:gap-2">
        {nodes.map((node, index) => (
          <div key={node.step} className="flex min-w-0 flex-1 items-stretch gap-2 lg:flex-col lg:gap-1.5">
            <div
              className={cn(
                'min-w-0 flex-1 rounded-xl border px-3 py-3 transition-colors',
                !enabled && (index === 1 || index === 2)
                  ? 'border-line-soft bg-surface/40 opacity-65'
                  : 'border-line bg-surface/70',
              )}
            >
              <div className="flex items-center gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-md border border-line bg-card-2 text-[10px] font-semibold text-muted">
                  {node.step}
                </span>
                <p className="text-[11.5px] font-semibold text-ink">{node.title}</p>
              </div>
              <p className="mono mt-2 text-[12px] font-medium leading-snug text-ink">{node.value}</p>
              <p className="mt-1.5 text-[10px] leading-relaxed text-faint">{node.sub}</p>
            </div>
            {index < nodes.length - 1 ? (
              <div className="flex shrink-0 items-center justify-center text-faint" aria-hidden="true">
                <ArrowRight className="size-4 rotate-90 lg:rotate-0" />
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-faint">
        <span>Filter τ = 2.5 s (first-order low-pass on arterial pressure)</span>
        <span>Central tones 0.25 / 0.25 are neutral in the Level 2 model.</span>
        <Link to="/equations?eq=baroreflex-error" className="font-medium text-venous hover:text-[#9cc9f7]">
          Baroreflex equations →
        </Link>
      </div>
    </Card>
  );
}

/* ─────────────────────────── Controls ─────────────────────────── */

function AutonomicControlsCard() {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const updateParameters = useSimulationStore((s) => s.updateParameters);
  const lumped = fidelity === 'lumped';

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Autonomic inputs</h2>
          <InfoTip side="top">
            Sympathetic drive raises heart rate, contractility, vascular resistance, and venous tone.
            Parasympathetic drive slows the sinoatrial node. In the Level 2 model the baroreflex adds a
            correction on top of these central tones.
          </InfoTip>
        </div>
        <Badge variant={lumped ? 'warning' : 'venous'}>{lumped ? 'Level 1' : 'Level 2'}</Badge>
      </div>

      {lumped ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/8 px-3 py-2.5 text-[11px] leading-relaxed text-warning">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            The Level 1 lumped model disables baroreflex and autonomic modulation. Switch to Level 2 ·
            Coupled in the toolbar to use these inputs.
          </span>
        </div>
      ) : null}

      <div className="mt-4 space-y-4">
        <ParameterSlider paramKey="sympatheticTone" accent="arterial" compact />
        <ParameterSlider paramKey="parasympatheticTone" accent="venous" compact />
      </div>

      <div className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-line bg-surface/70 px-3 py-3">
        <div className="min-w-0">
          <label htmlFor="baroreflex-switch" className="text-xs font-medium text-ink">
            Baroreflex feedback
          </label>
          <p className="mt-0.5 text-[10.5px] leading-relaxed text-faint">
            Closed-loop negative feedback. Turn off to compare open-loop responses.
          </p>
        </div>
        <Switch
          id="baroreflex-switch"
          checked={params.baroreflexEnabled}
          disabled={lumped}
          onCheckedChange={(checked) =>
            updateParameters({ baroreflexEnabled: checked }, { historyKey: 'baroreflex-toggle' })
          }
          aria-label="Enable baroreflex feedback"
        />
      </div>

      <div className={cn('mt-4 space-y-4 transition-opacity', (!params.baroreflexEnabled || lumped) && 'opacity-55')}>
        <ParameterSlider paramKey="baroreflexGain" accent="venous" compact />
        <ParameterSlider paramKey="baroreflexSetpoint" accent="venous" compact />
      </div>

      <p className="mt-4 text-[10.5px] leading-relaxed text-faint">
        Effective heart rate also depends on the intrinsic rate input. Changing sympathetic or
        parasympathetic tone shifts the effective rate without editing that intrinsic value.
      </p>
    </Card>
  );
}

/* ─────────────────────────── Output tiles ─────────────────────────── */

function OutputTile({
  label,
  value,
  unit,
  sub,
  delta,
  accent,
}: {
  label: string;
  value: string;
  unit: string;
  sub: string;
  delta: number;
  accent: string;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11.5px] font-medium text-muted">{label}</p>
        <span className="size-2 rounded-full" style={{ backgroundColor: accent }} />
      </div>
      <div className="mt-2 flex items-end gap-1.5">
        <span className="mono text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink">{value}</span>
        <span className="mb-0.5 text-[11px] text-faint">{unit}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px]">
        <span
          className={cn(
            'mono rounded-md border px-1.5 py-0.5 font-medium',
            Math.abs(delta) < 0.05
              ? 'border-line bg-surface text-faint'
              : delta > 0
                ? 'border-arterial/25 bg-arterial/8 text-[#f29a9d]'
                : 'border-venous/25 bg-venous/8 text-[#9cc9f7]',
          )}
        >
          {formatSigned(delta, Math.abs(delta) < 10 ? 2 : 1)}
        </span>
        <span className="text-faint">vs resting baseline</span>
      </div>
      <p className="mt-2 border-t border-line-soft pt-2 text-[10.5px] leading-relaxed text-faint">{sub}</p>
    </Card>
  );
}

function OutputTiles() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const baseline = useMemo(() => getBaselineSnapshot(), []);
  const { effective, autonomic, flows, cardiac, parameters } = snapshot;
  const b = baseline;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <OutputTile
        label="Effective heart rate"
        value={effective.heartRate.toFixed(1)}
        unit="bpm"
        accent="#8FBEF2"
        delta={effective.heartRate - b.effective.heartRate}
        sub={`Chronotropic factor ×${autonomic.heartRateFactor.toFixed(3)} from intrinsic ${parameters.heartRate.toFixed(0)} bpm.`}
      />
      <OutputTile
        label="Effective contractility"
        value={effective.contractility.toFixed(2)}
        unit="× baseline"
        accent="#43C6A1"
        delta={effective.contractility - b.effective.contractility}
        sub={`Inotropic factor ×${autonomic.contractilityFactor.toFixed(3)}. Sympathetic drive dominates; vagal effects on contractility are omitted.`}
      />
      <OutputTile
        label="Effective systemic resistance"
        value={effective.systemicResistance.toFixed(2)}
        unit="mmHg·s/mL"
        accent="#F06469"
        delta={effective.systemicResistance - b.effective.systemicResistance}
        sub={`Resistance factor ×${autonomic.resistanceFactor.toFixed(3)}; aortic pressure ${cardiac.map.toFixed(0)} mmHg mean.`}
      />
      <OutputTile
        label="Venous tone"
        value={autonomic.venousToneEffective.toFixed(2)}
        unit="index"
        accent="#5799E8"
        delta={autonomic.venousToneEffective - b.autonomic.venousToneEffective}
        sub={`Venous return ${flows.venousReturn.toFixed(0)} mL/s (baseline ${b.flows.venousReturn.toFixed(0)} mL/s). Higher tone raises stressed volume and preload.`}
      />
    </div>
  );
}

/* ─────────────────────────── Compare card ─────────────────────────── */

interface CompareSnapshot {
  hr: number;
  contractility: number;
  svr: number;
  venousTone: number;
  map: number;
  co: number;
  venousReturn: number;
  sym: number;
  para: number;
}

function extractCompare(s: ReturnType<typeof useSimulationStore.getState>['snapshot']): CompareSnapshot {
  return {
    hr: s.effective.heartRate,
    contractility: s.effective.contractility,
    svr: s.effective.systemicResistance,
    venousTone: s.autonomic.venousToneEffective,
    map: s.cardiac.map,
    co: s.cardiac.cardiacOutput,
    venousReturn: s.flows.venousReturn,
    sym: s.autonomic.effectiveSympathetic,
    para: s.autonomic.effectiveParasympathetic,
  };
}

const COMPARE_ROWS: {
  key: keyof CompareSnapshot;
  label: string;
  unit: string;
  digits: number;
}[] = [
  { key: 'hr', label: 'Heart rate', unit: 'bpm', digits: 1 },
  { key: 'contractility', label: 'Contractility', unit: '× baseline', digits: 2 },
  { key: 'svr', label: 'Systemic resistance', unit: 'mmHg·s/mL', digits: 2 },
  { key: 'venousTone', label: 'Venous tone', unit: 'index', digits: 2 },
  { key: 'map', label: 'Mean arterial pressure', unit: 'mmHg', digits: 1 },
  { key: 'co', label: 'Cardiac output', unit: 'L/min', digits: 2 },
  { key: 'venousReturn', label: 'Venous return', unit: 'mL/s', digits: 0 },
  { key: 'sym', label: 'Effective sympathetic drive', unit: '0–1', digits: 2 },
  { key: 'para', label: 'Effective parasympathetic drive', unit: '0–1', digits: 2 },
];

function CompareCard() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const baseline = useMemo(() => extractCompare(getBaselineSnapshot()), []);
  const [pinned, setPinned] = useState<CompareSnapshot | null>(null);
  const current = extractCompare(snapshot);
  const before = pinned ?? baseline;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Before / after comparison</h2>
            <InfoTip side="top">
              Pin the current state as “Before”, then toggle the baroreflex or move an autonomic slider.
              The table and percentage changes update from the engine snapshot.
            </InfoTip>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {pinned
              ? 'Comparing the pinned state with the live simulation.'
              : 'Comparing the resting baseline with the live simulation. Pin the current state to compare a toggle directly.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pinned ? (
            <Button variant="ghost" size="sm" onClick={() => setPinned(null)} className="h-8 text-[11.5px]">
              <RotateCcw className="size-3" />
              Use baseline
            </Button>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPinned(extractCompare(snapshot))}
            className="h-8 text-[11.5px]"
          >
            <Pin className="size-3" />
            {pinned ? 'Re-pin current as before' : 'Pin current as before'}
          </Button>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left">
          <thead>
            <tr className="border-b border-line text-[10px] uppercase tracking-[0.07em] text-faint">
              <th className="py-2 pr-3 font-medium">Metric</th>
              <th className="px-3 py-2 text-right font-medium">{pinned ? 'Before (pinned)' : 'Before (baseline)'}</th>
              <th className="px-3 py-2 text-right font-medium">Current</th>
              <th className="py-2 pl-3 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {COMPARE_ROWS.map((row) => {
              const a = before[row.key];
              const c = current[row.key];
              const abs = c - a;
              const pct = a !== 0 ? (abs / Math.abs(a)) * 100 : 0;
              const neutral = Math.abs(abs) < 0.005;
              return (
                <tr key={row.key} className="border-b border-line-soft text-[11.5px] last:border-b-0">
                  <td className="py-2 pr-3 text-muted">
                    {row.label} <span className="text-[9.5px] text-faint">({row.unit})</span>
                  </td>
                  <td className="mono px-3 py-2 text-right text-muted">{a.toFixed(row.digits)}</td>
                  <td className="mono px-3 py-2 text-right font-medium text-ink">{c.toFixed(row.digits)}</td>
                  <td
                    className={cn(
                      'mono py-2 pl-3 text-right text-[11px]',
                      neutral ? 'text-faint' : abs > 0 ? 'text-[#f29a9d]' : 'text-[#9cc9f7]',
                    )}
                  >
                    {formatSigned(abs, row.digits === 0 ? 0 : Math.min(row.digits, 2))}
                    <span className="ml-1.5 text-[10px] opacity-80">
                      {neutral ? '' : `(${formatPercent(pct, 1, true)})`}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
        Effective values include central tone, baroreflex correction, and (for resistance and
        compliance) the remaining vascular inputs. Pinning only captures values for this table; it
        does not change the model.
      </p>
    </Card>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function AutonomicPage() {
  useDocumentTitle('Autonomic Control');
  const applyScenario = useSimulationStore((s) => s.applyScenario);
  const scenarioId = useSimulationStore((s) => s.scenarioId);

  return (
    <div>
      <PageHeader
        title="Autonomic Control"
        badge={<Badge variant="arterial">Baroreflex regulation</Badge>}
        description="The autonomic nervous system adjusts heart rate, contractility, vascular tone, and venous return. Toggle baroreflex feedback, pin a before-state, and watch the feedback loop respond."
        actions={
          <>
            <Button
              variant={scenarioId === 'exercise' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-9"
              onClick={() => applyScenario('exercise')}
            >
              Load exercise scenario
            </Button>
            <Button
              variant={scenarioId === 'hemorrhage' ? 'secondary' : 'ghost'}
              size="sm"
              className="h-9"
              onClick={() => applyScenario('hemorrhage')}
            >
              Load volume loss
            </Button>
          </>
        }
      />

      <FeedbackLoopCard />

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-4">
          <AutonomicControlsCard />
        </div>
        <div className="flex flex-col gap-4 xl:col-span-8">
          <OutputTiles />
          <CompareCard />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-faint">
        <span className="inline-flex items-center gap-1.5">
          <CircleCheck className="size-3 text-positive" />
          Autonomic effects are algebraic modifiers of the same engine parameters.
        </span>
        <span>Scenarios change several inputs at once; the compare table shows net effects, not a single reflex.</span>
      </div>
    </div>
  );
}
