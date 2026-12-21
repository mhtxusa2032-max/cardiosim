import { Link } from 'react-router-dom';
import { CircleCheck, RotateCcw, TriangleAlert, CircleAlert, Info, FlaskConical } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { InfoTip } from '@/components/ui/tooltip';
import { DEFAULT_PARAMETERS } from '@/engine/parameters';
import { describeChanges, EXPERIMENT_BY_ID } from '@/data/experiments';
import { getScenario } from '@/data/scenarios';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/utils/cn';

const SEVERITY_STYLES = {
  info: { Icon: Info, className: 'text-venous', border: 'border-venous/25' },
  warning: { Icon: TriangleAlert, className: 'text-warning', border: 'border-warning/30' },
  critical: { Icon: CircleAlert, className: 'text-arterial', border: 'border-arterial/35' },
} as const;

export function SimulationInspector({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const scenarioId = useSimulationStore((s) => s.scenarioId);
  const activeExperimentId = useSimulationStore((s) => s.activeExperimentId);
  const warnings = useSimulationStore((s) => s.snapshot.warnings);
  const applyScenario = useSimulationStore((s) => s.applyScenario);
  const setActiveExperiment = useSimulationStore((s) => s.setActiveExperiment);

  const scenario = getScenario(scenarioId);
  const changes = describeChanges(DEFAULT_PARAMETERS, params);
  const experiment = activeExperimentId ? EXPERIMENT_BY_ID[activeExperimentId] : null;
  const isBaseline = scenarioId === 'baseline' && changes.length === 0 && !experiment;

  const resetInputs = () => {
    setActiveExperiment(null);
    applyScenario('baseline');
  };

  return (
    <Card className={cn('flex flex-col', compact ? 'p-4' : 'p-4 sm:p-5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps">Simulation inspector</span>
        <InfoTip side="top">
          Shows what differs from the resting baseline, which scenario is active, and every model
          warning raised by the current state.
        </InfoTip>
      </div>

      {/* Scenario */}
      <div className="mt-3 rounded-xl border border-line-soft bg-surface/70 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">Scenario</p>
            <p className="mt-0.5 truncate text-[13px] font-semibold text-ink">{scenario.name}</p>
          </div>
          <span
            className={cn(
              'shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
              fidelity === 'coupled'
                ? 'border-venous/30 bg-venous/10 text-[#9cc9f7]'
                : 'border-warning/30 bg-warning/10 text-warning',
            )}
          >
            {fidelity === 'coupled' ? 'Level 2' : 'Level 1'}
          </span>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{scenario.description}</p>
        {experiment ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-venous/25 bg-venous/8 px-2.5 py-2">
            <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-venous" />
            <div className="min-w-0">
              <p className="text-[10px] font-medium uppercase tracking-[0.07em] text-faint">
                Active experiment
              </p>
              <p className="mt-0.5 text-[11px] font-medium leading-snug text-ink">{experiment.title}</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Active changes */}
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="label-caps">Active parameter changes</p>
          <span className="mono text-[10px] text-faint">{changes.length}</span>
        </div>
        {changes.length === 0 ? (
          <div className="mt-2 flex items-center gap-2 text-[11.5px] text-muted">
            <CircleCheck className="size-3.5 shrink-0 text-positive" />
            <span>Resting baseline inputs — no changes from default.</span>
          </div>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {changes.map((c) => (
              <li
                key={c.key}
                className="flex items-baseline justify-between gap-3 rounded-lg border border-line-soft bg-surface/50 px-2.5 py-1.5"
              >
                <span className="min-w-0 truncate text-[11px] text-muted">{c.label}</span>
                <span className="mono shrink-0 text-[10.5px] text-ink">
                  <span className="text-faint">{c.from}</span>
                  <span className="mx-1 text-faint">→</span>
                  {c.to}
                  {c.unit ? <span className="ml-1 font-sans text-[9.5px] text-faint">{c.unit}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        {!isBaseline ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetInputs}
            className="mt-2 h-8 w-full justify-start px-2 text-[11px] text-muted hover:text-ink"
          >
            <RotateCcw className="size-3" />
            Reset inputs to resting baseline
          </Button>
        ) : null}
      </div>

      {/* Warnings */}
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="label-caps">Model warnings</p>
          <span className="mono text-[10px] text-faint">{warnings.length}</span>
        </div>
        {warnings.length === 0 ? (
          <div className="mt-2 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <CircleCheck className="mt-0.5 size-3.5 shrink-0 text-positive" />
            <span>No model flags for this configuration. Conservation and bounds checks pass.</span>
          </div>
        ) : (
          <ul className="mt-2 max-h-[230px] space-y-2 overflow-y-auto pr-1">
            {warnings.map((w) => {
              const style = SEVERITY_STYLES[w.severity];
              const Icon = w.severity === 'info' ? Info : style.Icon;
              return (
                <li
                  key={w.id}
                  className={cn('rounded-lg border bg-surface/60 px-2.5 py-2', style.border)}
                >
                  <div className="flex items-start gap-2">
                    <Icon className={cn('mt-0.5 size-3.5 shrink-0', style.className)} />
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-medium leading-snug text-ink">{w.title}</p>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{w.detail}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-4 border-t border-line-soft pt-3 text-[10.5px] leading-relaxed text-faint">
        <p>
          CardioSim is an educational 0D model. Every reading is computed by one engine — never used
          for diagnosis or treatment.
        </p>
        <Link
          to="/equations"
          className="mt-2 inline-flex font-medium text-venous transition-colors hover:text-[#9cc9f7]"
        >
          Model assumptions & equations →
        </Link>
      </div>
    </Card>
  );
}
