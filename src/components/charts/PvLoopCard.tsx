import { useMemo } from 'react';
import { GraphCard } from './GraphCard';
import {
  CHART_COLORS,
  extractLastCycle,
  pvLoopLayout,
  pvLoopTraces,
} from './chartBuilders';
import { useThrottledHistory } from '@/hooks/useSimulationHistory';
import { useSimulationStore } from '@/store/useSimulationStore';
import { getBaselineAnalysis } from '@/data/baselineReference';
import { formatNumber } from '@/utils/format';

export function PvLoopCard({
  className,
  height = 200,
  showFooter = true,
  title = 'Pressure–volume loop',
  description = 'Left ventricle · last complete beat',
  showBaseline = true,
}: {
  className?: string;
  height?: number;
  showFooter?: boolean;
  title?: string;
  description?: string;
  showBaseline?: boolean;
}) {
  const samples = useThrottledHistory(6, 120);
  const cardiac = useSimulationStore((s) => s.snapshot.cardiac);
  const baseline = useMemo(() => getBaselineAnalysis().waveforms, []);
  const beatSamples = useMemo(() => extractLastCycle(samples), [samples]);
  const data = useMemo(
    () =>
      pvLoopTraces(beatSamples, {
        compact: true,
        baseline: showBaseline
          ? { vLv: baseline.vLv, pLv: baseline.pLv, label: 'Baseline loop' }
          : null,
      }),
    [beatSamples, baseline, showBaseline],
  );
  const layout = useMemo(() => pvLoopLayout({ compact: true, showLegend: false }), []);

  return (
    <GraphCard
      className={className}
      title={title}
      description={description}
      badge={
        <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-faint">
          <span className="h-[2px] w-3 rounded-full" style={{ backgroundColor: CHART_COLORS.arterial }} />
          Current
          {showBaseline ? (
            <>
              <span
                className="ml-1 h-[2px] w-3 rounded-full"
                style={{
                  backgroundImage: `repeating-linear-gradient(90deg, ${CHART_COLORS.muted} 0 3px, transparent 3px 5px)`,
                }}
              />
              Baseline
            </>
          ) : null}
        </span>
      }
      data={data}
      layout={layout}
      height={height}
      filename="pv-loop"
      ariaLabel="Left ventricular pressure volume loop for the current beat"
      footer={
        showFooter ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              EDV <span className="mono text-ink">{formatNumber(cardiac.edv, 1)}</span> mL
            </span>
            <span>
              ESV <span className="mono text-ink">{formatNumber(cardiac.esv, 1)}</span> mL
            </span>
            <span>
              SV <span className="mono text-ink">{formatNumber(cardiac.strokeVolume, 1)}</span> mL
            </span>
            <span>
              EF <span className="mono text-ink">{formatNumber(cardiac.ejectionFraction, 1)}</span>%
            </span>
            <span>
              Work <span className="mono text-ink">{formatNumber(cardiac.strokeWork, 2)}</span> J
            </span>
          </div>
        ) : undefined
      }
    />
  );
}
