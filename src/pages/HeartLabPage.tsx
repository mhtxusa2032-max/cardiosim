import { useMemo } from 'react';
import { StepForward } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InfoTip } from '@/components/ui/tooltip';
import { HeartViewer } from '@/components/heart/HeartViewer';
import { StructureInspector } from '@/components/inspector/StructureInspector';
import { PhaseTimeline } from '@/components/metrics/PhaseTimeline';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import { PvLoopCard } from '@/components/charts/PvLoopCard';
import { GraphCard } from '@/components/charts/GraphCard';
import {
  chartLayout,
  ecgTraces,
  pressureTimeTraces,
  volumeTimeTraces,
} from '@/components/charts/chartBuilders';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle, useThrottledHistory } from '@/hooks/useSimulationHistory';
import type { ChamberKey, ValveKey } from '@/engine/types';
import { cn } from '@/utils/cn';

const CHAMBERS: { key: ChamberKey; label: string; full: string }[] = [
  { key: 'ra', label: 'RA', full: 'Right atrium' },
  { key: 'rv', label: 'RV', full: 'Right ventricle' },
  { key: 'la', label: 'LA', full: 'Left atrium' },
  { key: 'lv', label: 'LV', full: 'Left ventricle' },
];

const VALVES: { key: ValveKey; label: string; full: string }[] = [
  { key: 'tricuspid', label: 'Tricuspid', full: 'Tricuspid valve' },
  { key: 'pulmonary', label: 'Pulmonary', full: 'Pulmonary valve' },
  { key: 'mitral', label: 'Mitral', full: 'Mitral valve' },
  { key: 'aortic', label: 'Aortic', full: 'Aortic valve' },
];

function ValveStateBadge({ state }: { state: 'open' | 'closed' | 'regurgitant' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium capitalize',
        state === 'open'
          ? 'border-positive/30 bg-positive/10 text-positive'
          : state === 'regurgitant'
            ? 'border-warning/35 bg-warning/10 text-warning'
            : 'border-line bg-surface text-faint',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          state === 'open' ? 'bg-positive' : state === 'regurgitant' ? 'bg-warning' : 'bg-faint',
        )}
      />
      {state}
    </span>
  );
}

function CardiacCycleCard() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const selected = useSimulationStore((s) => s.selectedStructure);
  const selectStructure = useSimulationStore((s) => s.selectStructure);
  const { pressures, volumes, elastances, activations, valves } = snapshot;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Cardiac cycle & valve states</h2>
          <InfoTip side="top">
            Phase classification, valve states, and chamber readings all come from the same engine
            snapshot. Click a phase to pause the simulation at its next occurrence.
          </InfoTip>
        </div>
        <Badge variant="neutral">Synchronized</Badge>
      </div>

      <div className="mt-4">
        <PhaseTimeline interactive />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Valve states */}
        <div>
          <p className="label-caps mb-2">Valve states</p>
          <div className="space-y-1.5">
            {VALVES.map(({ key, label, full }) => {
              const v = valves[key];
              const active = selected === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectStructure(key)}
                  aria-pressed={active}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors',
                    active
                      ? 'border-venous/45 bg-venous/8'
                      : 'border-line-soft bg-surface/50 hover:border-line hover:bg-card-2/60',
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{full}</p>
                    <p className="mono mt-0.5 text-[10px] text-faint">
                      Q {v.flow.toFixed(0)} mL/s · ΔP {v.gradient.toFixed(1)} mmHg
                    </p>
                  </div>
                  <ValveStateBadge state={v.state} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Chamber readings */}
        <div>
          <p className="label-caps mb-2">Chamber pressure & volume</p>
          <div className="overflow-hidden rounded-xl border border-line-soft">
            <table className="w-full text-left">
              <thead className="bg-surface/70 text-[10px] uppercase tracking-[0.06em] text-faint">
                <tr>
                  <th className="px-2.5 py-2 font-medium">Chamber</th>
                  <th className="px-2 py-2 text-right font-medium">P (mmHg)</th>
                  <th className="px-2 py-2 text-right font-medium">V (mL)</th>
                  <th className="px-2.5 py-2 text-right font-medium">E(t)</th>
                </tr>
              </thead>
              <tbody>
                {CHAMBERS.map(({ key, label, full }) => {
                  const active = selected === key;
                  const contracting = activations[key] > 0.15;
                  return (
                    <tr
                      key={key}
                      className={cn(
                        'border-t border-line-soft transition-colors',
                        active ? 'bg-venous/8' : 'hover:bg-card-2/50',
                      )}
                    >
                      <td className="px-2.5 py-1.5">
                        <button
                          type="button"
                          onClick={() => selectStructure(key)}
                          aria-pressed={active}
                          title={full}
                          className="flex items-center gap-1.5 text-xs font-medium text-ink"
                        >
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              contracting ? 'bg-arterial' : 'bg-faint/60',
                            )}
                          />
                          {label}
                          <span className="hidden text-[10px] font-normal text-faint xl:inline">
                            {contracting ? 'contracting' : 'relaxed'}
                          </span>
                        </button>
                      </td>
                      <td className="mono px-2 py-1.5 text-right text-[11px] text-ink">
                        {pressures[key].toFixed(1)}
                      </td>
                      <td className="mono px-2 py-1.5 text-right text-[11px] text-ink">
                        {volumes[key].toFixed(1)}
                      </td>
                      <td className="mono px-2.5 py-1.5 text-right text-[11px] text-muted">
                        {elastances[key].toFixed(3)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            E(t) is instantaneous chamber elastance in mmHg/mL. A red dot marks active contraction
            (activation &gt; 0.15). Select a chamber or valve to inspect it.
          </p>
        </div>
      </div>
    </Card>
  );
}

function ChamberMechanicsCard() {
  const cardiac = useSimulationStore((s) => s.snapshot.cardiac);
  const stats = [
    { label: 'EDV', value: cardiac.edv.toFixed(1), unit: 'mL' },
    { label: 'ESV', value: cardiac.esv.toFixed(1), unit: 'mL' },
    { label: 'EDP', value: cardiac.endDiastolicPressure.toFixed(1), unit: 'mmHg' },
    { label: 'ESP', value: cardiac.endSystolicPressure.toFixed(1), unit: 'mmHg' },
    { label: 'EF', value: cardiac.ejectionFraction.toFixed(1), unit: '%' },
    { label: 'Stroke work', value: cardiac.strokeWork.toFixed(2), unit: 'J' },
  ];
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Chamber mechanics</h2>
          <InfoTip side="top">
            Preload is set by circulating volume and venous tone; afterload by systemic resistance
            and aortic valve obstruction. Contractility scales peak elastance and ventricular
            compliance sets passive stiffness.
          </InfoTip>
        </div>
        <Badge variant="neutral">Live inputs</Badge>
      </div>

      <div className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div className="space-y-4">
          <p className="label-caps">Preload</p>
          <ParameterSlider paramKey="bloodVolume" accent="venous" compact />
          <ParameterSlider paramKey="venousTone" accent="venous" compact />
        </div>
        <div className="space-y-4">
          <p className="label-caps">Afterload</p>
          <ParameterSlider paramKey="systemicResistance" accent="arterial" compact />
          <ParameterSlider paramKey="aorticStenosis" accent="arterial" compact />
        </div>
        <div className="space-y-4">
          <p className="label-caps">Inotropy</p>
          <ParameterSlider paramKey="contractility" accent="positive" compact />
        </div>
        <div className="space-y-4">
          <p className="label-caps">Diastolic properties</p>
          <ParameterSlider paramKey="ventricularCompliance" accent="venous" compact />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line-soft pt-4 sm:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label}>
            <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-faint">{s.label}</p>
            <p className="mono mt-1 text-[13px] font-medium text-ink">
              {s.value}
              <span className="ml-1 font-sans text-[9.5px] font-normal text-faint">{s.unit}</span>
            </p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
        EDV − ESV equals forward stroke volume only when valves are competent. With regurgitation,
        forward stroke volume is measured from net aortic flow and is smaller than EDV − ESV.
      </p>
    </Card>
  );
}

function CycleGraphs() {
  const windowSeconds = 5;
  const samples = useThrottledHistory(windowSeconds, 110);
  const amp = useSimulationStore((s) => s.params.ecgAmplitude);

  const pressureData = useMemo(
    () => pressureTimeTraces(samples, windowSeconds, { compact: true }),
    [samples],
  );
  const volumeData = useMemo(
    () => volumeTimeTraces(samples, windowSeconds, { compact: true }),
    [samples],
  );
  const ecgData = useMemo(() => ecgTraces(samples, windowSeconds, { compact: true }), [samples]);

  const timeLayout = useMemo(
    () =>
      chartLayout({
        compact: true,
        showLegend: true,
        xRange: [0, windowSeconds],
        xTitle: 'Time (s)',
        margin: { l: 38, r: 8, t: 28, b: 32 },
      }),
    [],
  );
  const ecgLayout = useMemo(
    () =>
      chartLayout({
        compact: true,
        xRange: [0, windowSeconds],
        yRange: [-0.32 * amp, 1.42 * amp],
        xTitle: 'Time (s)',
        margin: { l: 36, r: 8, t: 10, b: 32 },
      }),
    [amp],
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-4">
      <PvLoopCard height={190} />
      <GraphCard
        title="Pressure vs time"
        description="Aorta, LV, and LA over 5 seconds"
        data={pressureData}
        layout={timeLayout}
        height={190}
        filename="heart-lab-pressure"
        ariaLabel="Chamber and aortic pressures over time"
      />
      <GraphCard
        title="Ventricular volume"
        description="LV and RV volume over 5 seconds"
        data={volumeData}
        layout={timeLayout}
        height={190}
        filename="heart-lab-volume"
        ariaLabel="Ventricular volumes over time"
      />
      <GraphCard
        title="Synchronized ECG"
        description="Synthetic electrical trace on the same clock"
        badge={<Badge variant="success">Synthetic</Badge>}
        data={ecgData}
        layout={ecgLayout}
        height={190}
        filename="heart-lab-ecg"
        ariaLabel="Synthetic ECG synchronized with the cardiac cycle"
      />
    </div>
  );
}

export function HeartLabPage() {
  useDocumentTitle('Heart Lab');
  const stepSimulation = useSimulationStore((s) => s.stepSimulation);
  const running = useSimulationStore((s) => s.running);

  return (
    <div>
      <PageHeader
        title="Heart Lab"
        badge={<Badge variant="venous">Four-chamber mechanics</Badge>}
        description="Explore how the four chambers, dynamic valves, and time-varying elastance produce the cardiac cycle. Rotate the heart, select a structure, and step through each mechanical phase."
        actions={
          <Button variant="secondary" size="sm" className="h-9" onClick={() => stepSimulation(0.04)}>
            <StepForward className="size-3.5" />
            Step +40 ms
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <HeartViewer />
        </div>
        <div className="xl:col-span-5">
          <StructureInspector detailed className="h-full" />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <CardiacCycleCard />
        </div>
        <div className="xl:col-span-5">
          <ChamberMechanicsCard />
        </div>
      </div>

      <div className="mt-4">
        <CycleGraphs />
      </div>

      <p className="mt-4 text-[11px] leading-relaxed text-faint">
        {running
          ? 'The simulation is running. Use the phase buttons to pause at a chosen mechanical event, or Step +40 ms for a single sample window.'
          : 'The simulation is paused. Step +40 ms advances the shared clock by 40 ms; Run in the toolbar resumes continuous motion.'}
      </p>
    </div>
  );
}
