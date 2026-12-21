import { useEffect } from 'react';
import { CircleAlert, Zap } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InfoTip } from '@/components/ui/tooltip';
import { EcgViewer } from '@/components/charts/EcgViewer';
import { HeartViewer } from '@/components/heart/HeartViewer';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import type { ConductionKey } from '@/engine/types';
import { cn } from '@/utils/cn';

const CONDUCTION_STEPS: {
  key: ConductionKey;
  label: string;
  role: string;
}[] = [
  { key: 'saNode', label: 'Sinoatrial node', role: 'Pacemaker — initiates each atrial depolarization.' },
  { key: 'atria', label: 'Atrial myocardium', role: 'Spreads depolarization across both atria; produces the P wave.' },
  { key: 'avNode', label: 'Atrioventricular node', role: 'Delays the impulse so the atria can finish emptying before ventricular contraction.' },
  { key: 'his', label: 'Bundle of His', role: 'Carries the impulse from the AV node into the interventricular septum.' },
  { key: 'bundleBranches', label: 'Bundle branches', role: 'Right and left branches conduct rapidly down the septum.' },
  { key: 'purkinje', label: 'Purkinje fibers', role: 'Distribute the impulse quickly through the ventricular walls.' },
  { key: 'ventricles', label: 'Ventricular myocardium', role: 'Ventricular depolarization and plateau; produces the QRS complex and sets contraction timing.' },
];

function ConductionCard() {
  const conduction = useSimulationStore((s) => s.snapshot.conduction);
  const activeCount = CONDUCTION_STEPS.filter((s) => conduction[s.key] > 0.15).length;
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="size-4 text-warning" />
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Conduction pathway</h2>
          <InfoTip side="top">
            Activation levels (0–1) are computed from the same cardiac timing that positions the ECG
            waves. They are a simplified sequence, not a spatial electrophysiology simulation.
          </InfoTip>
        </div>
        <Badge variant={activeCount > 0 ? 'warning' : 'neutral'}>
          {activeCount > 0 ? `${activeCount} active` : 'Refractory'}
        </Badge>
      </div>

      <ol className="mt-4 space-y-2">
        {CONDUCTION_STEPS.map((step) => {
          const level = conduction[step.key];
          const active = level > 0.15;
          return (
            <li
              key={step.key}
              className={cn(
                'rounded-xl border px-3 py-2 transition-colors',
                active ? 'border-warning/35 bg-warning/8' : 'border-line-soft bg-surface/40',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className={cn('text-xs font-medium', active ? 'text-ink' : 'text-muted')}>{step.label}</p>
                <span className="mono text-[10px] text-faint">{Math.round(level * 100)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#223044]">
                <div
                  className="h-full rounded-full transition-[width] duration-100"
                  style={{
                    width: `${Math.min(100, level * 100)}%`,
                    backgroundColor: active ? '#E8B45B' : '#4A5D78',
                  }}
                />
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">{step.role}</p>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 text-[10px] leading-relaxed text-faint">
        Sequence: SA node → atria → AV node → bundle of His → bundle branches → Purkinje fibers →
        ventricular myocardium. Conduction modulates the mechanical timing; the ECG itself is a
        separate display model on the same clock.
      </p>
    </Card>
  );
}

function SignalControlsCard() {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">ECG signal controls</h2>
          <InfoTip side="top">
            These four inputs change the synthetic ECG display model. They do not alter the mechanical
            pump equations; both systems share the same cardiac timing.
          </InfoTip>
        </div>
        <Badge variant="neutral">Display model</Badge>
      </div>
      <div className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <ParameterSlider paramKey="ecgAmplitude" accent="positive" compact />
        <ParameterSlider paramKey="ecgNoise" accent="venous" compact />
        <ParameterSlider paramKey="prInterval" accent="arterial" compact />
        <ParameterSlider paramKey="qtInterval" accent="arterial" compact />
      </div>

      <div className="mt-4 rounded-xl border border-venous/25 bg-venous/6 px-3 py-2.5 text-[11px] leading-relaxed text-muted">
        <p className="font-medium text-ink">P wave, QRS, and T wave</p>
        <p className="mt-1">
          P wave amplitude and timing follow the PR interval; the QRS is placed at ventricular
          activation onset; the T wave follows the QT interval. The generator is a sum of Gaussian
          waves with deterministic noise, not a recorded signal or a diagnostic algorithm.
        </p>
      </div>
    </Card>
  );
}

function DisclaimerCard() {
  return (
    <Card className="border-warning/30 bg-warning/[0.045] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-warning/35 bg-warning/10 text-warning">
          <CircleAlert className="size-4" />
        </div>
        <div>
          <h2 className="text-[13px] font-semibold text-ink">An ECG is not a pump measurement</h2>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            The ECG is an electrical recording. It does not measure contraction or blood pressure
            directly. CardioSim generates a simplified synthetic waveform for teaching; it must not be
            used to diagnose arrhythmia, ischemia, or any clinical condition, and it is not a
            substitute for a real ECG or a validated electrophysiology model.
          </p>
        </div>
      </div>
    </Card>
  );
}

export function ElectricalPage() {
  useDocumentTitle('Electrical Activity');
  const setLayer = useSimulationStore((s) => s.setLayer);

  useEffect(() => {
    setLayer('conduction', true);
  }, [setLayer]);

  return (
    <div>
      <PageHeader
        title="Electrical Activity"
        badge={<Badge variant="success">Synthetic ECG · educational</Badge>}
        description="Follow the cardiac conduction sequence and inspect the synthetic ECG. Electrical timing and mechanical contraction share one simulation clock, but the ECG model is separate from the pump equations."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <EcgViewer />
        </div>
        <div className="xl:col-span-4">
          <SignalControlsCard />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <HeartViewer
            forceConduction
            heightClass="h-[380px] sm:h-[430px] lg:h-[460px]"
          />
          <DisclaimerCard />
        </div>
        <div className="xl:col-span-4">
          <ConductionCard />
        </div>
      </div>
    </div>
  );
}
