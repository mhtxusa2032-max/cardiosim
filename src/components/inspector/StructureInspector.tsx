import { X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { InfoTip } from '@/components/ui/tooltip';
import {
  ANATOMY_STRUCTURES,
  CATEGORY_LABELS,
  STRUCTURE_BY_ID,
  getStructureReading,
  type StructureId,
} from '@/data/anatomy';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/utils/cn';

function QuickSelect({ onPick }: { onPick: (id: StructureId) => void }) {
  return (
    <div>
      <p className="text-xs leading-relaxed text-muted">
        Select a structure in the 3D heart, or choose one below. Its live simulated readings appear
        here.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {ANATOMY_STRUCTURES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onPick(s.id)}
            className="flex min-w-0 items-center gap-2 rounded-lg border border-line-soft bg-surface/60 px-2.5 py-1.5 text-left text-[11px] font-medium text-muted transition-colors hover:border-line hover:bg-card-2 hover:text-ink"
          >
            <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="truncate">{s.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function StructureInspector({
  className,
  detailed = false,
}: {
  className?: string;
  detailed?: boolean;
}) {
  const selected = useSimulationStore((s) => s.selectedStructure);
  const selectStructure = useSimulationStore((s) => s.selectStructure);
  const snapshot = useSimulationStore((s) => s.snapshot);

  if (!selected) {
    return (
      <Card className={cn('p-4', className)}>
        <div className="flex items-center justify-between gap-2">
          <span className="label-caps">Structure inspector</span>
          <InfoTip side="top">
            Every anatomical structure is linked to the same simulation state that drives the metric
            cards and graphs.
          </InfoTip>
        </div>
        <div className="mt-2.5">
          <QuickSelect onPick={selectStructure} />
        </div>
      </Card>
    );
  }

  const structure = STRUCTURE_BY_ID[selected];
  const reading = getStructureReading(selected, snapshot);
  const isValve = structure.category === 'valve';
  const stateColor = reading.headline.toLowerCase();

  return (
    <Card className={cn('p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps">Structure inspector</span>
        <button
          type="button"
          onClick={() => selectStructure(null)}
          aria-label="Clear structure selection"
          className="-mr-1 -mt-1 inline-flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-card-2 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: structure.color }}
            />
            <h3 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-ink">
              {structure.name}
            </h3>
          </div>
          <p className="mt-0.5 text-[11px] text-faint">{structure.tagline}</p>
        </div>
        <span className="shrink-0 rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted">
          {CATEGORY_LABELS[structure.category].replace(/s$/, '')}
        </span>
      </div>

      <div className="mt-3 flex items-end gap-1.5">
        <span
          className={cn(
            'mono text-[26px] font-semibold leading-none tracking-[-0.03em] text-ink',
            isValve && 'font-sans text-[22px] capitalize',
          )}
        >
          {reading.headline}
        </span>
        {reading.headlineUnit ? (
          <span className="mb-0.5 text-[11px] font-medium text-faint">{reading.headlineUnit}</span>
        ) : null}
        {isValve ? (
          <span
            className={cn(
              'mb-1 ml-1 size-2 rounded-full',
              stateColor === 'open'
                ? 'bg-positive'
                : stateColor === 'closed'
                  ? 'bg-faint'
                  : 'bg-warning',
            )}
          />
        ) : null}
      </div>

      <div
        className={cn(
          'mt-3 grid gap-x-4',
          detailed ? 'sm:grid-cols-2' : 'grid-cols-1',
        )}
      >
        {reading.rows.map((row) => (
          <div
            key={row.label}
            className="flex items-baseline justify-between gap-3 border-b border-line-soft py-1.5 last:border-b-0"
          >
            <span className="text-[11px] text-faint">{row.label}</span>
            <span className="mono shrink-0 text-right text-[11px] font-medium capitalize text-ink">
              {row.value}
              {row.unit ? <span className="ml-1 font-sans text-[10px] font-normal text-faint">{row.unit}</span> : null}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[11.5px] leading-relaxed text-muted">{structure.function}</p>

      {detailed ? (
        <div className="mt-3 space-y-2.5 border-t border-line-soft pt-3">
          <div>
            <p className="label-caps mb-1">Anatomy</p>
            <p className="text-xs leading-relaxed text-muted">{structure.anatomy}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <span className="rounded-md border border-line-soft bg-surface px-1.5 py-0.5 text-muted">
              {structure.circulation === 'both' ? 'Both circuits' : `${structure.circulation} circulation`}
            </span>
            <span className="rounded-md border border-line-soft bg-surface px-1.5 py-0.5 text-muted">
              {structure.oxygenation} blood
            </span>
          </div>
        </div>
      ) : null}

      <p className="mt-2.5 rounded-lg border border-line-soft bg-surface/60 px-2.5 py-2 text-[10.5px] leading-relaxed text-faint">
        {reading.note}
      </p>

      <p className="mt-2.5 text-[10.5px] leading-relaxed text-faint">
        Colors follow the oxygenation convention (red = oxygen-rich, blue = oxygen-poor), not a
        clinical diagnosis.
      </p>
    </Card>
  );
}
