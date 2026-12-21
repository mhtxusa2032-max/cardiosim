import { ChevronDown, CircleCheck } from 'lucide-react';
import { InfoTip } from '@/components/ui/tooltip';
import { PHASE_BY_ID, PHASES } from '@/data/phases';
import { useSimulationStore } from '@/store/useSimulationStore';
import { Card } from '@/components/ui/card';
import { cn } from '@/utils/cn';

export function PhaseTimeline({
  interactive = false,
  className,
  showDescription = true,
}: {
  interactive?: boolean;
  className?: string;
  showDescription?: boolean;
}) {
  const phase = useSimulationStore((s) => s.snapshot.phase);
  const phaseLabel = useSimulationStore((s) => s.snapshot.phaseLabel);
  const cyclePhase = useSimulationStore((s) => s.snapshot.cyclePhase);
  const jumpToPhase = useSimulationStore((s) => s.jumpToPhase);
  const info = PHASE_BY_ID[phase];

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="label-caps">Current cardiac phase</span>
          <InfoTip side="top">
            Phases are classified from valve flows and the elastance activation waveform, not from
            fixed timers. Phase names follow the mechanical events of the cardiac cycle.
          </InfoTip>
        </div>
        <span className="mono text-[11px] text-faint">{Math.round(cyclePhase * 100)}% of cycle</span>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: info.color, boxShadow: `0 0 10px ${info.color}66` }}
        />
        <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{phaseLabel}</span>
      </div>

      <div className={cn('mt-3 grid gap-1.5', interactive ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-5')}>
        {PHASES.map((p) => {
          const active = p.id === phase;
          const past = !active && cyclePhase > phaseStart(p.id) && cyclePhase < phaseEnd(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={!interactive}
              onClick={() => interactive && jumpToPhase(p.id)}
              aria-current={active ? 'step' : undefined}
              title={interactive ? `Pause at ${p.label}` : p.label}
              className={cn(
                'group min-w-0 rounded-lg px-1 pb-1 text-left transition-colors',
                interactive
                  ? 'cursor-pointer hover:bg-card-2/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-venous'
                  : 'cursor-default',
              )}
            >
              <div className="relative h-1.5 overflow-hidden rounded-full bg-[#223044]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200"
                  style={{
                    width: active ? '100%' : '0%',
                    backgroundColor: p.color,
                  }}
                />
                {past ? (
                  <div
                    className="absolute inset-y-0 left-0 w-full rounded-full opacity-35"
                    style={{ backgroundColor: p.color }}
                  />
                ) : null}
              </div>
              <span
                className={cn(
                  'mt-1.5 block truncate text-[10px] font-medium leading-tight transition-colors',
                  active ? 'text-ink' : 'text-faint group-hover:text-muted',
                )}
              >
                {interactive ? p.shortLabel : p.shortLabel.replace('Isovolumetric', 'Iso.')}
              </span>
            </button>
          );
        })}
      </div>

      {showDescription ? (
        <p className="mt-2.5 text-xs leading-relaxed text-muted">{info.description}</p>
      ) : null}
      {interactive ? (
        <div className="mt-2 flex items-center gap-1.5 text-[10.5px] text-faint">
          {phase === 'ventricular-ejection' ? (
            <CircleCheck className="size-3 text-positive" />
          ) : (
            <ChevronDown className="size-3" />
          )}
          <span>Select a phase to pause the simulation at its next occurrence.</span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Approximate ordering positions used only to tint phases already passed in
 * the current cycle. The actual classification comes from the engine.
 */
function phaseStart(id: string): number {
  switch (id) {
    case 'atrial-systole':
      return 0.82;
    case 'isovolumetric-contraction':
      return 0.06;
    case 'ventricular-ejection':
      return 0.2;
    case 'isovolumetric-relaxation':
      return 0.5;
    case 'ventricular-filling':
      return 0.58;
    default:
      return 0;
  }
}

function phaseEnd(id: string): number {
  switch (id) {
    case 'atrial-systole':
      return 1.06;
    case 'isovolumetric-contraction':
      return 0.22;
    case 'ventricular-ejection':
      return 0.52;
    case 'isovolumetric-relaxation':
      return 0.6;
    case 'ventricular-filling':
      return 0.84;
    default:
      return 1;
  }
}

/** Compact version used at the top of the Overview center column. */
export function PhaseStrip() {
  const phase = useSimulationStore((s) => s.snapshot.phase);
  const cyclePhase = useSimulationStore((s) => s.snapshot.cyclePhase);
  const info = PHASE_BY_ID[phase];
  return (
    <Card className="px-4 py-3">
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: info.color, boxShadow: `0 0 10px ${info.color}66` }}
            />
            <span className="truncate text-[13px] font-semibold text-ink">{info.label}</span>
            <span className="hidden truncate text-[11px] text-faint sm:inline">
              · {info.mechanicalEvent}
            </span>
          </div>
          <span className="mono shrink-0 text-[10.5px] text-faint">
            {Math.round(cyclePhase * 100)}%
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {PHASES.map((p) => {
            const active = p.id === phase;
            return (
              <div key={p.id} className="min-w-0">
                <div className="h-1.5 overflow-hidden rounded-full bg-[#223044]">
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{ width: active ? '100%' : '0%', backgroundColor: p.color }}
                  />
                </div>
                <span
                  className={cn(
                    'mt-1 block truncate text-[9.5px] font-medium leading-tight',
                    active ? 'text-ink' : 'text-faint',
                  )}
                >
                  {p.shortLabel.replace('Isovolumetric', 'Iso.')}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
