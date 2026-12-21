import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Info } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InfoTip } from '@/components/ui/tooltip';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import { GraphCard } from '@/components/charts/GraphCard';
import { chartLayout, dissociationTraces } from '@/components/charts/chartBuilders';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { oxygenDissociationCurve } from '@/engine/math';
import { getBaselineAnalysis } from '@/data/baselineReference';
import { cn } from '@/utils/cn';

/* ─────────────────────────── Hero metric cards ─────────────────────────── */

function OxygenHeroCards() {
  const oxygen = useSimulationStore((s) => s.snapshot.oxygen);
  const cardiac = useSimulationStore((s) => s.snapshot.cardiac);
  const params = useSimulationStore((s) => s.params);

  const cards = [
    {
      title: 'Arterial oxygen content',
      symbol: 'CaO₂',
      value: oxygen.caO2.toFixed(2),
      unit: 'mL O₂ / dL',
      color: '#F06469',
      equationId: 'arterial-oxygen-content',
      formula: 'CaO₂ = 1.34 × Hb × SaO₂ + 0.003 × PaO₂',
      live: `1.34 × ${params.hemoglobin.toFixed(1)} × ${oxygen.saO2.toFixed(3)} + 0.003 × ${params.paO2.toFixed(0)} = ${oxygen.caO2.toFixed(2)}`,
      sub: `Bound ${oxygen.calciumBoundO2.toFixed(2)} mL/dL + dissolved ${oxygen.dissolvedO2.toFixed(2)} mL/dL`,
    },
    {
      title: 'Oxygen delivery',
      symbol: 'DO₂',
      value: oxygen.do2.toFixed(0),
      unit: 'mL O₂ / min',
      color: '#43C6A1',
      equationId: 'oxygen-delivery',
      formula: 'DO₂ = CO × CaO₂ × 10',
      live: `${cardiac.cardiacOutput.toFixed(2)} L/min × ${oxygen.caO2.toFixed(2)} mL/dL × 10 = ${oxygen.do2.toFixed(0)} mL/min`,
      sub: `Cardiac output ${cardiac.cardiacOutput.toFixed(2)} L/min comes directly from the mechanical engine.`,
    },
    {
      title: 'Oxygen extraction ratio',
      symbol: 'OER',
      value: (oxygen.oer * 100).toFixed(1),
      unit: '%',
      color: '#E8B45B',
      equationId: 'oxygen-extraction',
      formula: 'OER = (CaO₂ − CvO₂) / CaO₂',
      live: `(${oxygen.caO2.toFixed(2)} − ${oxygen.cvO2.toFixed(2)}) / ${oxygen.caO2.toFixed(2)} = ${(oxygen.oer * 100).toFixed(1)}%`,
      sub: `Tissues extract about ${(oxygen.caO2 - oxygen.cvO2).toFixed(2)} mL O₂ per dL of blood.`,
    },
    {
      title: 'Venous oxygen content',
      symbol: 'CvO₂',
      value: oxygen.cvO2.toFixed(2),
      unit: 'mL O₂ / dL',
      color: '#5799E8',
      equationId: 'fick-venous',
      formula: 'CvO₂ = CaO₂ − VO₂ / (CO × 10)',
      live: `${oxygen.caO2.toFixed(2)} − ${oxygen.vo2.toFixed(0)} / (${cardiac.cardiacOutput.toFixed(2)} × 10) = ${oxygen.cvO2.toFixed(2)}`,
      sub: `Mixed venous saturation SvO₂ ${(oxygen.svO2 * 100).toFixed(1)}% · PvO₂ ${oxygen.pvO2.toFixed(1)} mmHg.`,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cards.map((card) => (
        <Card key={card.symbol} className="flex flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-5 items-center rounded-md px-1.5 text-[10px] font-semibold"
                style={{ backgroundColor: `${card.color}1c`, color: card.color }}
              >
                {card.symbol}
              </span>
              <h2 className="text-xs font-semibold text-ink">{card.title}</h2>
            </div>
            <Link
              to={`/equations?eq=${card.equationId}`}
              aria-label={`Open the ${card.title} equation`}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-card-2 hover:text-venous"
            >
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          <div className="mt-2.5 flex items-end gap-1.5">
            <span className="mono text-[30px] font-semibold leading-none tracking-[-0.035em] text-ink">
              {card.value}
            </span>
            <span className="mb-0.5 text-[11px] font-medium text-faint">{card.unit}</span>
          </div>

          <div className="mt-3 flex-1 rounded-lg border border-line-soft bg-[#0c131d] px-2.5 py-2">
            <code className="block font-mono text-[10.5px] text-[#c8d4e3]">{card.formula}</code>
            <p className="mono mt-1.5 text-[10.5px] leading-relaxed text-muted">{card.live}</p>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">{card.sub}</p>
        </Card>
      ))}
    </div>
  );
}

/* ─────────────────────────── Secondary metrics ─────────────────────────── */

function OxygenSecondary() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { oxygen, cardiac, derived, parameters } = snapshot;
  const baselineP50 = useMemo(() => getBaselineAnalysis().snapshot.oxygen.p50, []);
  const shift = oxygen.p50 - baselineP50;
  const shiftLabel =
    Math.abs(shift) < 0.25
      ? 'On the baseline curve'
      : shift > 0
        ? 'Right-shifted · lower affinity'
        : 'Left-shifted · higher affinity';

  const metrics = [
    { label: 'Arterial saturation', value: (oxygen.saO2 * 100).toFixed(1), unit: '%', hint: 'SaO₂ derived from PaO₂ using the shifted Hill equation.' },
    { label: 'Mixed venous saturation', value: (oxygen.svO2 * 100).toFixed(1), unit: '%', hint: 'SvO₂ computed from Fick venous content and the dissociation curve.' },
    { label: 'Arterial PaO₂', value: oxygen.paO2.toFixed(1), unit: 'mmHg', hint: 'Partial pressure of oxygen dissolved in arterial plasma.' },
    { label: 'Venous PvO₂', value: oxygen.pvO2.toFixed(1), unit: 'mmHg', hint: 'Partial pressure corresponding to mixed venous content.' },
    { label: 'Oxygen consumption VO₂', value: oxygen.vo2.toFixed(0), unit: 'mL/min', hint: 'Systemic oxygen uptake used in the Fick equation.' },
    { label: 'P₅₀ (current curve)', value: oxygen.p50.toFixed(1), unit: 'mmHg', hint: 'PaO₂ at which hemoglobin is 50% saturated; higher P₅₀ means lower affinity.' },
    { label: 'a–v O₂ content difference', value: (oxygen.caO2 - oxygen.cvO2).toFixed(2), unit: 'mL/dL', hint: 'CaO₂ − CvO₂; the Fick principle relates this to VO₂ and cardiac output.' },
    { label: 'Cardiac power output', value: derived.cardiacPower.toFixed(2), unit: 'W', hint: 'Hydraulic power of the left ventricle; links pump work to oxygen delivery.' },
  ];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Oxygen transport state</h2>
          <InfoTip side="top">
            All values are calculated in the central engine for the current state. Oxygen transport is
            quasi-static and updates immediately when mechanics or oxygen inputs change.
          </InfoTip>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium',
            Math.abs(shift) < 0.25
              ? 'border-line bg-surface text-muted'
              : shift > 0
                ? 'border-arterial/30 bg-arterial/8 text-[#f29a9d]'
                : 'border-venous/30 bg-venous/8 text-[#9cc9f7]',
          )}
        >
          P₅₀ {shift >= 0 ? '+' : '−'}{Math.abs(shift).toFixed(1)} mmHg vs baseline · {shiftLabel}
        </span>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-5 md:grid-cols-4">
        {metrics.map((m) => (
          <div key={m.label} className="border-b border-line-soft py-2.5">
            <dt className="flex items-center gap-1 text-[10.5px] text-faint">
              {m.label}
              <InfoTip side="top">{m.hint}</InfoTip>
            </dt>
            <dd className="mono mt-1 text-[14px] font-medium text-ink">
              {m.value}
              <span className="ml-1 font-sans text-[10px] font-normal text-faint">{m.unit}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-faint">
        <span>
          Engine cardiac output <span className="mono text-muted">{cardiac.cardiacOutput.toFixed(2)} L/min</span>
        </span>
        <span>
          Hemoglobin <span className="mono text-muted">{parameters.hemoglobin.toFixed(1)} g/dL</span>
        </span>
        <span>
          Dissolved O₂ coefficient <span className="mono text-muted">0.003 mL/dL/mmHg</span>
        </span>
        <span>
          Hüfner coefficient <span className="mono text-muted">1.34 mL O₂/g Hb</span>
        </span>
      </div>
    </Card>
  );
}

/* ─────────────────────────── Dissociation curve ─────────────────────────── */

function DissociationCard() {
  const params = useSimulationStore((s) => s.params);
  const oxygen = useSimulationStore((s) => s.snapshot.oxygen);
  const snapshot = useSimulationStore((s) => s.snapshot);

  const data = useMemo(() => dissociationTraces(params, snapshot), [
    params,
    // Only oxygen outputs determine the arterial/venous markers.
    oxygen.paO2,
    oxygen.saO2,
    oxygen.pvO2,
    oxygen.svO2,
  ]);

  const csvRows = useMemo(() => {
    const curve = oxygenDissociationCurve(params, 120, 61);
    return curve.po2.map((po2, i) => ({
      po2_mmhg: Number(po2.toFixed(2)),
      saturation_percent: Number(curve.saturation[i].toFixed(2)),
    }));
  }, [params]);

  const layout = useMemo(
    () =>
      chartLayout({
        xTitle: 'PaO₂ (mmHg)',
        yTitle: 'Oxygen saturation (%)',
        xRange: [0, 120],
        yRange: [0, 105],
        showLegend: true,
        margin: { l: 52, r: 16, t: 34, b: 44 },
      }),
    [],
  );

  return (
    <GraphCard
      title="Oxygen–hemoglobin dissociation curve"
      description="Current conditions compared with the standard curve; arterial and venous operating points are marked."
      badge={<Badge variant="venous">Hill model with P₅₀ shift</Badge>}
      data={data}
      layout={layout}
      height={270}
      filename="oxygen-dissociation"
      csvRows={csvRows}
      csvFilename="oxygen-dissociation-curve"
      footer="Temperature, pH, PaCO₂, and 2,3-BPG shift P₅₀. The dashed gray curve uses standard conditions (pH 7.4, 37 °C, PaCO₂ 40 mmHg, 2,3-BPG 4.7 mmol/L). Saturation is derived from the model, not measured by co-oximetry."
      ariaLabel="Oxygen hemoglobin dissociation curve with arterial and venous operating points"
    />
  );
}

/* ─────────────────────────── Assumptions ─────────────────────────── */

function OxygenAssumptionsCard() {
  const points = [
    'SaO₂ is derived from PaO₂ using a shifted Hill equation. It is not a measured co-oximetry saturation.',
    'CaO₂ = 1.34 × Hb × SaO₂ + 0.003 × PaO₂. The coefficients are educational approximations.',
    'CvO₂ is derived with the Fick principle from VO₂ and engine cardiac output; SvO₂ and PvO₂ follow from the dissociation model.',
    'Oxygen transport is quasi-static: no circulation delay, oxygen debt, or tissue diffusion limitation is modeled.',
    'Temperature, pH, PaCO₂, and 2,3-BPG shift P₅₀. Fetal hemoglobin, carboxyhemoglobin, and methemoglobin are not modeled.',
    'DO₂ uses the same cardiac output as every other page. Changing preload, afterload, or contractility therefore changes oxygen delivery.',
  ];
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Info className="size-4 text-muted" />
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Model assumptions & limits</h2>
      </div>
      <ul className="mt-3 space-y-2">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
            <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.05] px-3 py-2 text-[10.5px] leading-relaxed text-muted">
        Educational calculations only. Not for diagnosing hypoxemia, anemia, or any clinical condition.
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
        <Link to="/equations?eq=arterial-oxygen-content" className="font-medium text-venous hover:text-[#9cc9f7]">
          Oxygen content equation →
        </Link>
        <Link to="/equations?eq=oxygen-delivery" className="font-medium text-venous hover:text-[#9cc9f7]">
          Oxygen delivery equation →
        </Link>
      </div>
    </Card>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function OxygenPage() {
  useDocumentTitle('Oxygen & Transport');
  return (
    <div>
      <PageHeader
        title="Oxygen & Transport"
        badge={<Badge variant="arterial">Quasi-static oxygen model</Badge>}
        description="Connect cardiovascular mechanics to oxygen delivery. Cardiac output comes from the same engine; hemoglobin, arterial oxygen tension, and curve-shifting factors determine content, delivery, and extraction."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <OxygenHeroCards />
          <DissociationCard />
          <OxygenSecondary />
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Oxygen inputs</h2>
                <InfoTip side="top">
                  Inputs update the engine immediately. Oxygen delivery also responds to cardiac output
                  from the mechanics model.
                </InfoTip>
              </div>
              <Badge variant="neutral">Live</Badge>
            </div>

            <p className="label-caps mt-4 mb-2.5">Carrying capacity & demand</p>
            <div className="space-y-4">
              <ParameterSlider paramKey="hemoglobin" accent="arterial" compact />
              <ParameterSlider paramKey="paO2" accent="arterial" compact />
              <ParameterSlider paramKey="oxygenConsumption" accent="positive" compact />
            </div>

            <p className="label-caps mt-5 mb-2.5">Factors that shift the curve</p>
            <div className="space-y-4">
              <ParameterSlider paramKey="temperature" accent="venous" compact />
              <ParameterSlider paramKey="ph" accent="venous" compact />
              <ParameterSlider paramKey="paCO2" accent="venous" compact />
              <ParameterSlider paramKey="dpg" accent="venous" compact />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to="/hemodynamics"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-card-2 px-2.5 py-1.5 text-[11px] font-medium text-muted transition-colors hover:text-ink"
              >
                Change cardiac output <ArrowRight className="size-3" />
              </Link>
              <Link
                to="/data-studio"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-card-2 px-2.5 py-1.5 text-[11px] font-medium text-muted transition-colors hover:text-ink"
              >
                Graph DO₂ vs CO <ArrowRight className="size-3" />
              </Link>
            </div>
          </Card>

          <OxygenAssumptionsCard />
        </div>
      </div>
    </div>
  );
}
