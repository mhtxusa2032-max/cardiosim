import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InfoTip } from '@/components/ui/tooltip';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import { GraphCard } from '@/components/charts/GraphCard';
import { PvLoopCard } from '@/components/charts/PvLoopCard';
import {
  CHART_COLORS,
  chartLayout,
  flowTimeTraces,
  pressureTimeTraces,
} from '@/components/charts/chartBuilders';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle, useThrottledHistory } from '@/hooks/useSimulationHistory';
import { DEFAULT_PARAMETERS, normalizeParameters } from '@/engine/parameters';
import { poiseuilleRadiusScale } from '@/engine/math';
import { poiseuilleCurve } from '@/engine/analysis';
import type { CardiovascularParameters } from '@/engine/types';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

/* ─────────────────────────── Live equation cards ─────────────────────────── */

interface EqCardDef {
  title: string;
  formula: string;
  equationId: string;
  live: string;
  note?: string;
}

function EquationCards() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { cardiac, derived } = snapshot;
  const arteriole = snapshot.vessels.find((v) => v.id === 'arterioles');
  const svDifference = cardiac.edv - cardiac.esv;
  const svMismatch = Math.abs(svDifference - cardiac.strokeVolume);

  const cards: EqCardDef[] = [
    {
      title: 'Cardiac output',
      formula: 'CO = HR × SV / 1000',
      equationId: 'cardiac-output',
      live: `${cardiac.heartRate.toFixed(1)} × ${cardiac.strokeVolume.toFixed(1)} / 1000 = ${cardiac.cardiacOutput.toFixed(2)} L/min`,
    },
    {
      title: 'Stroke volume',
      formula: 'SV = EDV − ESV',
      equationId: 'stroke-volume',
      live: `${cardiac.edv.toFixed(1)} − ${cardiac.esv.toFixed(1)} = ${svDifference.toFixed(1)} mL`,
      note:
        svMismatch > 0.5
          ? `Forward stroke volume is ${cardiac.strokeVolume.toFixed(1)} mL; the ${svMismatch.toFixed(1)} mL difference is regurgitant volume.`
          : 'Matches forward stroke volume within rounding.',
    },
    {
      title: 'Ejection fraction',
      formula: 'EF = SV / EDV × 100',
      equationId: 'ejection-fraction',
      live: `${cardiac.strokeVolume.toFixed(1)} / ${cardiac.edv.toFixed(1)} × 100 = ${cardiac.ejectionFraction.toFixed(1)}%`,
    },
    {
      title: 'Mean arterial pressure',
      formula: 'MAP ≈ CO × SVR + CVP',
      equationId: 'map-svr-approx',
      live: `≈ ${derived.mapApproximation.toFixed(1)} mmHg · time-averaged ${cardiac.map.toFixed(1)} mmHg`,
      note: 'Simplified steady estimate; difference from the time-averaged waveform comes from pulsatility and baroreflex feedback.',
    },
    {
      title: 'Systemic vascular resistance',
      formula: 'SVR = (MAP − CVP) / CO × 80',
      equationId: 'systemic-vascular-resistance',
      live: `${derived.svrCalculated.toFixed(0)} dyn·s·cm⁻⁵ calculated · model ${derived.svr.toFixed(0)}`,
      note: 'Calculated SVR uses simulated pressure and flow; model resistance is the effective input to the vascular equations.',
    },
    {
      title: 'Pulse pressure',
      formula: 'PP = SBP − DBP',
      equationId: 'pulse-pressure',
      live: `${cardiac.sbp.toFixed(1)} − ${cardiac.dbp.toFixed(1)} = ${cardiac.pulsePressure.toFixed(1)} mmHg`,
    },
    {
      title: 'Poiseuille resistance',
      formula: 'R = 8ηL / (πr⁴)',
      equationId: 'poiseuille',
      live: `Arteriolar segment ${(arteriole?.resistanceDyn ?? 0).toFixed(0)} dyn·s·cm⁻⁵`,
      note: `Relative scaling R ∝ η / r⁴. Current radius factor ×${snapshot.parameters.arteriolarRadiusFactor.toFixed(2)}.`,
    },
    {
      title: 'Windkessel arterial balance',
      formula: 'C dP/dt = Q_in − (P − CVP) / R',
      equationId: 'windkessel',
      live: `Q_in ${derived.windkesselInflow.toFixed(1)} − Q_out ${derived.windkesselOutflow.toFixed(1)} mL/s`,
      note: 'Net inflow minus runoff charges arterial compliance and changes arterial pressure.',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.title} className="flex flex-col p-3.5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11.5px] font-semibold text-ink">{card.title}</p>
            <Link
              to={`/equations?eq=${card.equationId}`}
              aria-label={`Open ${card.title} in the equations library`}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-card-2 hover:text-venous"
            >
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <code className="mt-1.5 block rounded-lg border border-line-soft bg-[#0c131d] px-2.5 py-1.5 font-mono text-[11px] text-[#c8d4e3]">
            {card.formula}
          </code>
          <p className="mono mt-2.5 text-[11px] font-medium leading-relaxed text-ink">{card.live}</p>
          {card.note ? <p className="mt-1.5 text-[10px] leading-relaxed text-faint">{card.note}</p> : null}
        </Card>
      ))}
    </div>
  );
}

/* ─────────────────────────── Interactive demos ─────────────────────────── */

interface DemoDef {
  id: string;
  title: string;
  changeLabel: string;
  changes: Partial<CardiovascularParameters>;
  observe: string;
  controlled: string;
}

const DEMOS: DemoDef[] = [
  {
    id: 'resistance',
    title: 'Increase vascular resistance',
    changeLabel: 'SVR input 1.05 → 1.60 mmHg·s/mL',
    changes: { systemicResistance: 1.6 },
    observe: 'MAP rises and cardiac output falls because the circuit is closed-loop.',
    controlled: 'Blood volume, heart rate, contractility, arterial compliance, and viscosity stay at baseline.',
  },
  {
    id: 'compliance',
    title: 'Reduce arterial compliance',
    changeLabel: 'C_art 1.80 → 0.90 mL/mmHg',
    changes: { arterialCompliance: 0.9 },
    observe: 'Pulse pressure widens while mean pressure changes much less.',
    controlled: 'Stroke volume inputs, heart rate, resistance, and volume stay at baseline.',
  },
  {
    id: 'radius',
    title: 'Constrict arterioles',
    changeLabel: 'Radius factor 1.00 → 0.85',
    changes: { arteriolarRadiusFactor: 0.85 },
    observe: 'Idealized resistance rises by about 1.9× because R ∝ r⁻⁴.',
    controlled: 'SVR input, compliance, blood volume, and heart rate stay at baseline.',
  },
  {
    id: 'heart-rate',
    title: 'Increase heart rate',
    changeLabel: 'Intrinsic rate 72 → 112 bpm',
    changes: { heartRate: 112 },
    observe: 'Cardiac output rises; shorter filling time and baroreflex buffer the response.',
    controlled: 'Contractility, resistance, compliance, volume, and autonomic tones stay at baseline.',
  },
  {
    id: 'preload',
    title: 'Increase preload',
    changeLabel: 'Blood volume 5000 → 5450 mL',
    changes: { bloodVolume: 5450 },
    observe: 'Higher venous return increases EDV and stroke volume (Frank–Starling).',
    controlled: 'Heart rate, contractility, resistance, and compliance stay at baseline.',
  },
  {
    id: 'afterload',
    title: 'Increase afterload',
    changeLabel: 'Aortic stenosis 0 → 0.50 severity',
    changes: { aorticStenosis: 0.5 },
    observe: 'The LV must generate more pressure; stroke volume and ejection fraction fall.',
    controlled: 'Preload volume, heart rate, contractility, resistance, and compliance stay at baseline.',
  },
  {
    id: 'viscosity',
    title: 'Increase blood viscosity',
    changeLabel: 'Viscosity 1.00 → 1.60 × baseline',
    changes: { bloodViscosity: 1.6 },
    observe: 'Systemic resistance rises, MAP increases, and cardiac output decreases.',
    controlled: 'Vessel radius, blood volume, heart rate, and contractility stay at baseline.',
  },
];

function DemoCard({ demo }: { demo: DemoDef }) {
  const loadConfiguration = useSimulationStore((s) => s.loadConfiguration);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const setRunning = useSimulationStore((s) => s.setRunning);
  const [applied, setApplied] = useState(false);

  const apply = () => {
    const params = normalizeParameters({ ...DEFAULT_PARAMETERS, ...demo.changes });
    loadConfiguration(
      { params, fidelity, scenarioId: 'custom' },
      { label: demo.title, silent: true },
    );
    setRunning(true);
    setApplied(true);
    toast.success(`${demo.title} loaded from resting baseline. All other inputs are held at baseline.`);
    window.setTimeout(() => setApplied(false), 2600);
  };

  return (
    <Card className="flex flex-col p-3.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold leading-snug text-ink">{demo.title}</p>
        {applied ? <Badge variant="success">Applied</Badge> : null}
      </div>
      <p className="mono mt-1.5 text-[10.5px] text-[#9fc7f3]">{demo.changeLabel}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">{demo.observe}</p>
      <div className="mt-2.5 border-t border-line-soft pt-2">
        <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-faint">Held constant</p>
        <p className="mt-1 text-[10.5px] leading-relaxed text-faint">{demo.controlled}</p>
      </div>
      <Button variant="secondary" size="sm" onClick={apply} className="mt-3 h-8 w-full text-[11.5px]">
        Load from baseline
      </Button>
    </Card>
  );
}

/* ─────────────────────────── Graph cards ─────────────────────────── */

const GRAPH_WINDOW = 5;

function LiveGraphs() {
  const samples = useThrottledHistory(GRAPH_WINDOW, 110);
  const snapshot = useSimulationStore((s) => s.snapshot);
  const pressureData = useMemo(
    () => pressureTimeTraces(samples, GRAPH_WINDOW, { compact: false }),
    [samples],
  );
  const flowData = useMemo(
    () => flowTimeTraces(samples, GRAPH_WINDOW, { compact: false }),
    [samples],
  );

  const pressureLayout = useMemo(
    () =>
      chartLayout({
        compact: true,
        showLegend: true,
        xRange: [0, GRAPH_WINDOW],
        xTitle: 'Time (s)',
        yTitle: 'Pressure (mmHg)',
        margin: { l: 48, r: 10, t: 30, b: 38 },
      }),
    [],
  );
  const flowLayout = useMemo(
    () =>
      chartLayout({
        compact: true,
        showLegend: true,
        xRange: [0, GRAPH_WINDOW],
        xTitle: 'Time (s)',
        yTitle: 'Flow (mL/s)',
        margin: { l: 48, r: 10, t: 30, b: 38 },
      }),
    [],
  );

  const arteriole = snapshot.vessels.find((v) => v.id === 'arterioles');
  const factor = snapshot.parameters.arteriolarRadiusFactor;
  const poiseuille = useMemo(() => {
    if (!arteriole) return [];
    const referenceDyn = arteriole.resistanceDyn / poiseuilleRadiusScale(factor);
    return poiseuilleCurve({
      referenceResistanceDyn: referenceDyn,
      minFactor: 0.7,
      maxFactor: 1.35,
      baselineRadiusMm: 0.06,
      points: 81,
    });
  }, [arteriole, factor]);

  const poiseuilleData = useMemo(() => {
    if (poiseuille.length === 0) return [];
    const currentR = arteriole?.resistanceDyn ?? 0;
    return [
      {
        type: 'scatter',
        mode: 'lines',
        name: 'Idealized resistance',
        x: poiseuille.map((p) => p.radiusFactor),
        y: poiseuille.map((p) => p.resistanceDyn),
        line: { color: CHART_COLORS.warning, width: 2.2 },
        hovertemplate: 'Radius ×%{x:.3f} → %{y:,.0f} dyn·s·cm⁻⁵<extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'markers',
        name: 'Current',
        x: [factor],
        y: [currentR],
        marker: { color: CHART_COLORS.arterial, size: 9, line: { color: '#0b111a', width: 2 } },
        hovertemplate: 'Current ×%{x:.3f} → %{y:,.0f} dyn·s·cm⁻⁵<extra></extra>',
      },
    ];
  }, [poiseuille, arteriole, factor]);

  const poiseuilleLayout = useMemo(
    () =>
      chartLayout({
        compact: true,
        xTitle: 'Arteriolar radius (× baseline)',
        yTitle: 'Resistance (dyn·s·cm⁻⁵)',
        xRange: [0.68, 1.37],
        showLegend: false,
        margin: { l: 60, r: 12, t: 12, b: 40 },
      }),
    [],
  );
  const poiseuilleCsv = useMemo(
    () =>
      poiseuille.map((p) => ({
        radius_factor: Number(p.radiusFactor.toFixed(4)),
        radius_mm: Number(p.radiusMm.toFixed(5)),
        resistance_dyn_s_cm5: Number(p.resistanceDyn.toFixed(1)),
      })),
    [poiseuille],
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <GraphCard
        className="lg:col-span-7"
        title="Pressure vs time"
        description="Aorta, left ventricle, and left atrium over 5 seconds"
        data={pressureData}
        layout={pressureLayout}
        height={205}
        filename="hemodynamics-pressure"
        ariaLabel="Aortic, left ventricular, and left atrial pressures over time"
      />
      <PvLoopCard
        className="lg:col-span-5"
        height={205}
        title="Afterload & preload on the PV loop"
        description="LV loop · last complete beat (baseline dashed)"
      />
      <GraphCard
        className="lg:col-span-7"
        title="Flow vs time"
        description="Valve flows and systemic bed flow over 5 seconds"
        data={flowData}
        layout={flowLayout}
        height={205}
        filename="hemodynamics-flow"
        ariaLabel="Aortic valve, mitral valve, and systemic flow over time"
      />
      <GraphCard
        className="lg:col-span-5"
        title="Poiseuille resistance curve"
        description="Idealized R ∝ r⁻⁴ for the arteriolar segment"
        badge={
          <span className="mono text-[10px] text-faint">
            ×{factor.toFixed(2)} r → {(arteriole?.resistanceDyn ?? 0).toFixed(0)} dyn
          </span>
        }
        data={poiseuilleData}
        layout={poiseuilleLayout}
        height={205}
        filename="poiseuille-curve"
        csvRows={poiseuilleCsv}
        csvFilename="poiseuille-curve"
        ariaLabel="Idealized arteriolar resistance versus radius factor with current operating point"
        footer="The marker shows the current radius factor and segment resistance. Viscosity scales this curve linearly; vessel length is held fixed."
      />
    </div>
  );
}

/* ─────────────────────────── Derived summary ─────────────────────────── */

function HemodynamicSummary() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { cardiac, derived } = snapshot;
  const rows = [
    { label: 'Heart rate', value: cardiac.heartRate.toFixed(1), unit: 'bpm' },
    { label: 'Stroke volume', value: cardiac.strokeVolume.toFixed(1), unit: 'mL' },
    { label: 'Cardiac output', value: cardiac.cardiacOutput.toFixed(2), unit: 'L/min' },
    { label: 'MAP (time-averaged)', value: cardiac.map.toFixed(1), unit: 'mmHg' },
    { label: 'MAP estimate (CO × SVR + CVP)', value: derived.mapApproximation.toFixed(1), unit: 'mmHg' },
    { label: 'Pulse pressure', value: cardiac.pulsePressure.toFixed(1), unit: 'mmHg' },
    { label: 'Central venous pressure', value: cardiac.cvp.toFixed(1), unit: 'mmHg' },
    { label: 'Mean pulmonary artery pressure', value: cardiac.meanPulmonaryArteryPressure.toFixed(1), unit: 'mmHg' },
    { label: 'SVR (calculated)', value: derived.svrCalculated.toFixed(0), unit: 'dyn·s·cm⁻⁵' },
    { label: 'SVR (effective model)', value: derived.svr.toFixed(0), unit: 'dyn·s·cm⁻⁵' },
    { label: 'PVR (calculated)', value: derived.pvrCalculated.toFixed(0), unit: 'dyn·s·cm⁻⁵' },
    { label: 'Cardiac power output', value: derived.cardiacPower.toFixed(2), unit: 'W' },
  ];
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Derived hemodynamic state</h2>
          <InfoTip side="top">
            Every row comes from the current engine snapshot. Model resistance is the effective
            resistance used in the equations; calculated SVR is reconstructed from pressure and flow
            and should be close at steady state.
          </InfoTip>
        </div>
        <Badge variant="neutral">Engine snapshot</Badge>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 md:grid-cols-3 xl:grid-cols-4">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-2 border-b border-line-soft py-2">
            <dt className="text-[11px] text-muted">{row.label}</dt>
            <dd className="mono shrink-0 text-right text-[11.5px] font-medium text-ink">
              {row.value}
              <span className="ml-1 font-sans text-[9.5px] font-normal text-faint">{row.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function HemodynamicsPage() {
  useDocumentTitle('Hemodynamics');
  const applyScenario = useSimulationStore((s) => s.applyScenario);

  return (
    <div>
      <PageHeader
        title="Hemodynamics"
        badge={<Badge variant="warning">Quantitative core</Badge>}
        description="Pressure, flow, resistance, and compliance are coupled in one closed-loop model. Each equation card shows its live values; each demonstration states which inputs are held constant."
        actions={
          <Button variant="secondary" size="sm" className="h-9" onClick={() => applyScenario('baseline')}>
            <RotateCcw className="size-3.5" />
            Resting baseline
          </Button>
        }
      />

      <section aria-label="Live hemodynamic equations">
        <EquationCards />
      </section>

      <section className="mt-6" aria-label="Interactive hemodynamic demonstrations">
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Interactive demonstrations</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              Each card loads its change from the resting baseline. In this closed-loop model all
              outputs respond together — unlike the simplified equations, which assume selected
              inputs stay constant.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {DEMOS.map((demo) => (
            <DemoCard key={demo.id} demo={demo} />
          ))}
          <Card className="flex flex-col justify-center border-dashed bg-surface/40 p-4">
            <p className="text-xs font-semibold text-ink">Build your own comparison</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              Move any input, add the current state to the compare tray, then load another and overlay
              waveforms and PV loops in Data Studio.
            </p>
            <Link
              to="/data-studio"
              className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-venous transition-colors hover:text-[#9cc9f7]"
            >
              Open Data Studio <ArrowUpRight className="size-3.5" />
            </Link>
          </Card>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="h-fit p-4 sm:p-5 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Hemodynamic inputs</h2>
              <InfoTip side="top">
                Sliders update the shared engine immediately. Undo and redo in the toolbar track each
                change.
              </InfoTip>
            </div>
            <Badge variant="neutral">Live</Badge>
          </div>
          <div className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-1">
            <ParameterSlider paramKey="systemicResistance" accent="arterial" compact />
            <ParameterSlider paramKey="arterialCompliance" accent="venous" compact />
            <ParameterSlider paramKey="arteriolarRadiusFactor" accent="arterial" compact />
            <ParameterSlider paramKey="heartRate" accent="venous" compact />
            <ParameterSlider paramKey="bloodVolume" accent="venous" compact />
            <ParameterSlider paramKey="bloodViscosity" accent="venous" compact />
            <ParameterSlider paramKey="contractility" accent="positive" compact />
            <ParameterSlider paramKey="venousTone" accent="venous" compact />
          </div>
          <p className="mt-4 rounded-lg border border-line-soft bg-surface/60 px-3 py-2.5 text-[10.5px] leading-relaxed text-faint">
            <span className="text-muted">Preload</span> is represented by circulating blood volume and
            venous tone. <span className="text-muted">Afterload</span> is represented by systemic
            resistance and aortic valve obstruction. Effective heart rate also depends on autonomic
            tone and baroreflex feedback.
          </p>
        </Card>

        <div className="flex flex-col gap-4 xl:col-span-8">
          <LiveGraphs />
          <HemodynamicSummary />
        </div>
      </div>
    </div>
  );
}
