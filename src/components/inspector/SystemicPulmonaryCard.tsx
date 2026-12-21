import { ArrowLeftRight, CircleCheck, TriangleAlert } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { InfoTip } from '@/components/ui/tooltip';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/utils/cn';

export function SystemicPulmonaryCard({ className }: { className?: string }) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { cardiac, derived, pressures, volumes, health } = snapshot;

  const systemicFlow = cardiac.meanAorticFlow * 0.06; // mL/s → L/min
  const pulmonaryFlow = cardiac.meanPulmonaryFlow * 0.06;
  const maxFlow = Math.max(systemicFlow, pulmonaryFlow, 0.1);
  const balancePct = Math.abs(derived.flowBalanceError) * 100;
  const balanced = balancePct < 3;

  const oxygenated = volumes.sa + volumes.pv + volumes.la + volumes.lv;
  const deoxygenated = volumes.sv + volumes.pa + volumes.ra + volumes.rv;
  const total = Math.max(oxygenated + deoxygenated, 1);
  const oxyPct = (oxygenated / total) * 100;

  const row = (label: string, a: string, b: string) => (
    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2 border-b border-line-soft py-1.5 last:border-b-0">
      <span className="mono text-[11px] text-ink">{a}</span>
      <span className="text-center text-[10px] text-faint">{label}</span>
      <span className="mono text-right text-[11px] text-ink">{b}</span>
    </div>
  );

  return (
    <Card className={cn('p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="label-caps">Systemic & pulmonary overview</span>
          <InfoTip side="top">
            The two circuits are coupled through the four chambers. At steady state, mean pulmonary
            and systemic flows must agree; blood cannot accumulate in one circuit without changing
            compartment volumes.
          </InfoTip>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium',
            balanced
              ? 'border-positive/30 bg-positive/8 text-positive'
              : 'border-warning/35 bg-warning/8 text-warning',
          )}
        >
          {balanced ? <CircleCheck className="size-3" /> : <TriangleAlert className="size-3" />}
          {balanced ? 'Balanced' : 'Transient'}
        </span>
      </div>

      <div className="mt-3.5 space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted">Systemic flow</span>
            <span className="mono font-medium text-ink">{systemicFlow.toFixed(2)} L/min</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#223044]">
            <div
              className="h-full rounded-full bg-arterial transition-[width] duration-300"
              style={{ width: `${(systemicFlow / maxFlow) * 100}%` }}
            />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted">Pulmonary flow</span>
            <span className="mono font-medium text-ink">{pulmonaryFlow.toFixed(2)} L/min</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#223044]">
            <div
              className="h-full rounded-full bg-venous transition-[width] duration-300"
              style={{ width: `${(pulmonaryFlow / maxFlow) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[10.5px] text-faint">
        <ArrowLeftRight className="size-3" />
        <span>Flow difference {balancePct.toFixed(2)}% · {health.totalVolume.toFixed(0)} mL total volume</span>
      </div>

      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] gap-2 border-t border-line-soft pt-2.5 text-[10px] font-medium uppercase tracking-[0.06em] text-faint">
        <span>Systemic</span>
        <span />
        <span className="text-right">Pulmonary</span>
      </div>
      <div className="mt-0.5">
        {row(
          'mean pressure',
          `${cardiac.map.toFixed(0)} mmHg`,
          `${cardiac.meanPulmonaryArteryPressure.toFixed(0)} mmHg`,
        )}
        {row(
          'peak / trough',
          `${cardiac.sbp.toFixed(0)}/${cardiac.dbp.toFixed(0)}`,
          `${Math.max(pressures.pa, cardiac.meanPulmonaryArteryPressure + 4).toFixed(0)} mean PA`,
        )}
        {row(
          'venous pressure',
          `${cardiac.cvp.toFixed(1)} mmHg CVP`,
          `${cardiac.meanPulmonaryVeinPressure.toFixed(1)} mmHg PV`,
        )}
      </div>

      <div className="mt-3 border-t border-line-soft pt-3">
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="text-faint">Oxygen-rich volume</span>
          <span className="text-faint">Oxygen-poor volume</span>
        </div>
        <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-[#223044]">
          <div className="h-full bg-arterial transition-[width] duration-300" style={{ width: `${oxyPct}%` }} />
          <div className="h-full flex-1 bg-venous" />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-muted">
          <span className="mono">{oxygenated.toFixed(0)} mL ({oxyPct.toFixed(0)}%)</span>
          <span className="mono">{deoxygenated.toFixed(0)} mL ({(100 - oxyPct).toFixed(0)}%)</span>
        </div>
        <p className="mt-1.5 text-[10px] leading-relaxed text-faint">
          Volumes are grouped from the eight vascular and cardiac compartments. Venous return drives
          right-heart output, which becomes pulmonary flow and then left-heart output.
        </p>
      </div>
    </Card>
  );
}
