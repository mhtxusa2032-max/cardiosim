import { Activity, CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { InfoTip } from '@/components/ui/tooltip';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/utils/cn';

export function ModelHealthCard({ className }: { className?: string }) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const health = snapshot.health;
  const derived = snapshot.derived;

  const status =
    health.status === 'stable'
      ? {
          label: 'Stable',
          Icon: CircleCheck,
          color: 'text-positive',
          border: 'border-positive/30 bg-positive/8 text-positive',
        }
      : health.status === 'caution'
        ? {
            label: 'Caution',
            Icon: TriangleAlert,
            color: 'text-warning',
            border: 'border-warning/30 bg-warning/8 text-warning',
          }
        : {
            label: 'Error',
            Icon: CircleAlert,
            color: 'text-arterial',
            border: 'border-arterial/35 bg-arterial/8 text-arterial',
          };

  const StatusIcon = status.Icon;
  const flowBalancePct = Math.abs(derived.flowBalanceError) * 100;

  const rows = [
    {
      label: 'Solver',
      value: health.solver,
      hint: 'Fixed-step Runge–Kutta 4. Adaptive or implicit solvers are not used.',
    },
    {
      label: 'Integration step',
      value: `${(health.integrationStep * 1000).toFixed(0)} ms`,
      hint: `State is sampled every ${(health.sampleInterval * 1000).toFixed(0)} ms for history and graphs.`,
    },
    {
      label: 'Conservation error',
      value: Math.abs(health.conservationError).toExponential(2),
      hint: 'Relative drift in total blood volume across the network. Should stay near machine precision.',
    },
    {
      label: 'Total blood volume',
      value: `${health.totalVolume.toFixed(1)} mL`,
      hint: `Target circulating volume is ${snapshot.parameters.bloodVolume.toFixed(0)} mL.`,
    },
    {
      label: 'Systemic–pulmonary flow balance',
      value: `${flowBalancePct.toFixed(2)}%`,
      hint: 'Relative difference between mean aortic and mean pulmonary flow over the last beat. Small values indicate the circuits are coupled.',
    },
    {
      label: 'Rejected steps',
      value: String(health.rejectedSteps),
      hint: 'Steps rejected because a state became non-finite or a volume left its allowed range.',
    },
  ];

  return (
    <Card className={cn('p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-muted" />
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
              Model health & numerical stability
            </h2>
            <InfoTip side="top">
              After every integration step the engine checks for NaN or infinite values, non-positive
              volumes, and unexpected volume drift before publishing a state.
            </InfoTip>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {health.stepCount.toLocaleString('en-US')} samples simulated · {snapshot.beatIndex} beats
            completed
          </p>
        </div>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium',
            status.border,
          )}
        >
          <StatusIcon className="size-3.5" />
          {status.label}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-0 md:grid-cols-3">
        {rows.map((row) => (
          <div key={row.label} className="border-b border-line-soft py-2">
            <dt className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.06em] text-faint">
              {row.label}
              <InfoTip side="top">{row.hint}</InfoTip>
            </dt>
            <dd className="mono mt-1 text-[12px] font-medium text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>

      {health.issues.length > 0 ? (
        <ul className="mt-3 space-y-1 rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[11px] text-warning">
          {health.issues.map((issue) => (
            <li key={issue}>• {issue}</li>
          ))}
        </ul>
      ) : null}

      <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
        Stability checks run inside the engine. A stable solver confirms numerical consistency, not
        clinical validity.
      </p>
    </Card>
  );
}
