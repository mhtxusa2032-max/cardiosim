import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FlaskConical, HeartPulse } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { HeartViewer } from '@/components/heart/HeartViewer';
import { MetricCard } from '@/components/metrics/MetricCard';
import { PhaseStrip } from '@/components/metrics/PhaseTimeline';
import { StructureInspector } from '@/components/inspector/StructureInspector';
import { SimulationInspector } from '@/components/inspector/SimulationInspector';
import { SystemicPulmonaryCard } from '@/components/inspector/SystemicPulmonaryCard';
import { ModelHealthCard } from '@/components/inspector/ModelHealthCard';
import { RecentExperimentsCard } from '@/components/inspector/RecentExperimentsCard';
import { GraphCard } from '@/components/charts/GraphCard';
import {
  CHART_COLORS,
  chartLayout,
  ecgTraces,
  extractLastCycle,
  pressureTimeTraces,
  pvLoopLayout,
  pvLoopTraces,
} from '@/components/charts/chartBuilders';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useThrottledHistory, useDocumentTitle } from '@/hooks/useSimulationHistory';
import { OVERVIEW_METRICS } from '@/data/metricCards';
import { getBaselineAnalysis } from '@/data/baselineReference';
import { formatNumber } from '@/utils/format';

const ECG_WINDOW = 5;
const PRESSURE_WINDOW = 5;
const PV_WINDOW = 6;

function EcgStrip() {
  const samples = useThrottledHistory(ECG_WINDOW, 110);
  const amp = useSimulationStore((s) => s.params.ecgAmplitude);
  const data = useMemo(() => ecgTraces(samples, ECG_WINDOW, { compact: true }), [samples]);
  const layout = useMemo(
    () =>
      chartLayout({
        compact: true,
        xRange: [0, ECG_WINDOW],
        yRange: [-0.32 * amp, 1.42 * amp],
        margin: { l: 34, r: 8, t: 8, b: 26 },
      }),
    [amp],
  );
  return (
    <GraphCard
      title="Live ECG strip"
      description="Synthetic educational waveform, synchronized to the shared clock"
      badge={<Badge variant="success">Synthetic</Badge>}
      data={data}
      layout={layout}
      height={128}
      filename="ecg-strip"
      ariaLabel="Live synthetic ECG strip"
    />
  );
}

function PressureStrip() {
  const samples = useThrottledHistory(PRESSURE_WINDOW, 110);
  const data = useMemo(
    () => pressureTimeTraces(samples, PRESSURE_WINDOW, { compact: true }),
    [samples],
  );
  const layout = useMemo(
    () =>
      chartLayout({
        compact: true,
        showLegend: true,
        xRange: [0, PRESSURE_WINDOW],
        xTitle: 'Time (s)',
        margin: { l: 40, r: 8, t: 30, b: 34 },
      }),
    [],
  );
  return (
    <GraphCard
      title="Arterial pressure"
      description="Aorta and left ventricle over the last 5 seconds"
      data={data}
      layout={layout}
      height={178}
      filename="arterial-pressure"
      ariaLabel="Arterial and left ventricular pressure over time"
    />
  );
}

function PvLoopCard() {
  const samples = useThrottledHistory(PV_WINDOW, 120);
  const snapshot = useSimulationStore((s) => s.snapshot);
  const baseline = useMemo(() => getBaselineAnalysis().waveforms, []);

  const beatSamples = useMemo(() => extractLastCycle(samples), [samples]);
  const data = useMemo(
    () =>
      pvLoopTraces(beatSamples, {
        compact: true,
        baseline: { vLv: baseline.vLv, pLv: baseline.pLv, label: 'Baseline loop' },
      }),
    [beatSamples, baseline],
  );
  const layout = useMemo(
    () =>
      pvLoopLayout({
        compact: true,
        showLegend: false,
      }),
    [],
  );
  const { cardiac } = snapshot;

  return (
    <GraphCard
      title="Pressure–volume loop"
      description="Left ventricle · last complete beat (baseline dashed)"
      badge={
        <span
          className="inline-flex items-center gap-1.5 text-[10px] font-medium text-faint"
          title="Current loop (arterial red) and resting baseline loop (gray dashed)"
        >
          <span className="h-[2px] w-3 rounded-full" style={{ backgroundColor: CHART_COLORS.arterial }} />
          Current
          <span
            className="ml-1 h-[2px] w-3 rounded-full"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, ${CHART_COLORS.muted} 0 3px, transparent 3px 5px)`,
            }}
          />
          Baseline
        </span>
      }
      data={data}
      layout={layout}
      height={172}
      filename="pv-loop"
      ariaLabel="Left ventricular pressure volume loop for the current beat with baseline overlay"
      footer={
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
            Work <span className="mono text-ink">{formatNumber(cardiac.strokeWork, 2)}</span> J
          </span>
        </div>
      }
    />
  );
}

export function OverviewPage() {
  useDocumentTitle('Overview');
  return (
    <div>
      <PageHeader
        title="Overview"
        badge={
          <Badge variant="neutral" className="gap-1.5">
            <span className="size-1.5 rounded-full bg-positive animate-pulse-soft" />
            Shared live simulation
          </Badge>
        }
        description="A live cardiovascular dashboard driven by one coupled 0D model. Change any input and watch pressure, flow, and oxygen transport respond together."
        actions={
          <>
            <Link to="/heart-lab">
              <Button variant="secondary" size="sm" className="h-9">
                <HeartPulse className="size-3.5" />
                Open Heart Lab
              </Button>
            </Link>
            <Link to="/experiments">
              <Button size="sm" className="h-9">
                <FlaskConical className="size-3.5" />
                Run experiments
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left: anatomical heart + systemic / pulmonary overview */}
        <div className="flex flex-col gap-4 xl:col-span-4">
          <HeartViewer compact />
          <SystemicPulmonaryCard />
        </div>

        {/* Center: phase + primary metrics + live graphs */}
        <div className="flex flex-col gap-4 xl:col-span-5">
          <PhaseStrip />
          <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
            {OVERVIEW_METRICS.map((metric) => (
              <MetricCard key={metric.id} metric={metric} />
            ))}
          </div>
          <EcgStrip />
          <PressureStrip />
        </div>

        {/* Right: inspector + PV loop + simulation state */}
        <div className="flex flex-col gap-4 xl:col-span-3">
          <StructureInspector />
          <PvLoopCard />
          <SimulationInspector compact />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <RecentExperimentsCard className="xl:col-span-7" />
        <ModelHealthCard className="xl:col-span-5" />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-faint">
        <Link to="/equations" className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink">
          Model assumptions & equations <ArrowRight className="size-3" />
        </Link>
        <span>Level 3 spatial / CFD modeling is future research and is not simulated in this app.</span>
      </div>
    </div>
  );
}
