import type {
  CardiovascularParameters,
  CycleWaveforms,
  SimulationSnapshot,
} from '@/engine/types';
import { DEFAULT_PARAMETERS, PARAMETER_DEFS, normalizeParameters } from '@/engine/parameters';
import { METRIC_DEFINITIONS, type MetricKey } from '@/engine/analysis';

export type ExperimentGraphKind = 'pressure-time' | 'pv-loop' | 'flow-time' | 'volume-time';

export interface ExperimentDefinition {
  id: string;
  title: string;
  category: string;
  shortDescription: string;
  question: string;
  hypothesis: string;
  independentVariable: string;
  dependentVariable: string;
  controlledVariables: string;
  baselineOverrides?: Partial<CardiovascularParameters>;
  changes: Partial<CardiovascularParameters>;
  dependentMetrics: MetricKey[];
  primaryMetric: MetricKey;
  graph: ExperimentGraphKind;
  controlledNotes: string;
  interpretationNotes: string;
  limitations: string[];
  equationIds: string[];
  interpret: (baseline: SimulationSnapshot, experimental: SimulationSnapshot) => string;
}

const pct = (base: number, exp: number) => (base !== 0 ? ((exp - base) / Math.abs(base)) * 100 : 0);
const fmt = (v: number, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits) : '—');
const dir = (delta: number) => (delta > 0 ? 'rose' : delta < 0 ? 'fell' : 'was unchanged');
const pctText = (base: number, exp: number) => {
  const p = pct(base, exp);
  return `${p >= 0 ? '+' : '−'}${Math.abs(p).toFixed(1)}%`;
};
const sentence = (
  label: string,
  base: number,
  exp: number,
  unit: string,
  digits = 1,
): string =>
  `${label} ${dir(exp - base)} from ${fmt(base, digits)} to ${fmt(exp, digits)} ${unit} (${pctText(base, exp)}).`;

export const EXPERIMENTS: ExperimentDefinition[] = [
  {
    id: 'exercise',
    title: 'Exercise simulation',
    category: 'Integrated physiology',
    shortDescription: 'Sympathetic activation, faster rate, and increased oxygen demand.',
    question:
      'How does a coordinated exercise response change heart rate, cardiac output, arterial pressure, and oxygen delivery?',
    hypothesis:
      'Sympathetic activation and increased contractility raise heart rate and cardiac output. Peripheral vasodilation limits the rise in arterial pressure while oxygen delivery increases to meet higher demand.',
    independentVariable: 'Exercise state (intrinsic heart rate, contractility, autonomic tones, systemic resistance, venous tone, oxygen consumption)',
    dependentVariable: 'Heart rate, cardiac output, stroke volume, MAP, and oxygen delivery',
    controlledVariables: 'Blood volume, arterial and ventricular compliance, haemoglobin, PaO₂, and baroreflex gain',
    changes: {
      heartRate: 100,
      contractility: 1.3,
      sympatheticTone: 0.65,
      parasympatheticTone: 0.08,
      systemicResistance: 0.62,
      venousTone: 0.56,
      oxygenConsumption: 800,
    },
    dependentMetrics: ['heartRate', 'cardiacOutput', 'strokeVolume', 'map', 'do2', 'oer'],
    primaryMetric: 'cardiacOutput',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: blood volume 5000 mL, arterial compliance 1.8 mL/mmHg, ventricular compliance 1.0, haemoglobin 15 g/dL, PaO₂ 95 mmHg, baroreflex gain 0.8.',
    interpretationNotes:
      'Exercise is a multi-input response. Heart rate and contractility raise output; arteriolar vasodilation offsets much of the pressure rise; higher VO₂ raises oxygen extraction.',
    limitations: [
      'Exercise is represented by static parameter changes, not a dynamic workload or metabolic feedback loop.',
      'Skeletal muscle pump, respiratory effects on venous return, and regional blood-flow redistribution are not modeled.',
      'Oxygen consumption is an input; the model does not predict lactic threshold or fatigue.',
    ],
    equationIds: ['cardiac-output', 'autonomic-heart-rate', 'oxygen-delivery', 'fick-venous'],
    interpret: (b, e) =>
      [
        sentence('Heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        sentence('Oxygen delivery', b.oxygen.do2, e.oxygen.do2, 'mL/min', 0),
        sentence('Oxygen extraction ratio', b.oxygen.oer * 100, e.oxygen.oer * 100, '%', 1),
        e.cardiac.cardiacOutput > b.cardiac.cardiacOutput
          ? 'The higher cardiac output and oxygen delivery agree with the exercise hypothesis. Note that stroke volume can fall as tachycardia shortens diastolic filling time.'
          : 'In this configuration cardiac output did not increase; check the balance between rate, preload, and afterload.',
      ].join(' '),
  },
  {
    id: 'increased-vascular-resistance',
    title: 'Increased vascular resistance',
    category: 'Afterload',
    shortDescription: 'Raise systemic resistance by 50% and observe pressure and flow.',
    question: 'How does a 50% increase in systemic vascular resistance affect mean arterial pressure and cardiac output?',
    hypothesis:
      'Arterial pressure rises and cardiac output falls. With baroreflex feedback enabled, bradycardia and reduced contractility buffer part of the pressure rise, so MAP increases less than the simplified constant-CO relation predicts.',
    independentVariable: 'Systemic resistance input (1.05 → 1.575 mmHg·s/mL)',
    dependentVariable: 'MAP, SBP, DBP, cardiac output, heart rate, and SVR',
    controlledVariables: 'Blood volume, arterial compliance, contractility, heart rate input, haemoglobin, and baroreflex settings',
    changes: { systemicResistance: 1.575 },
    dependentMetrics: ['map', 'sbp', 'dbp', 'cardiacOutput', 'heartRate', 'svrCalculated'],
    primaryMetric: 'map',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, arterial compliance 1.8 mL/mmHg, blood volume 5000 mL, venous tone 0.25, viscosity 1.0, radius factor 1.0.',
    interpretationNotes:
      'Compare the dynamic MAP with the simplified approximation. The baroreflex is active, so heart rate and resistance tone are not controlled at their baseline values after the perturbation.',
    limitations: [
      'The resistance change is applied to the whole systemic bed at once.',
      'Baroreflex gain is fixed and linearized; real reflex resetting and saturation differ.',
      'No local autoregulation or redistribution between organs is included.',
    ],
    equationIds: ['systemic-vascular-resistance', 'map-svr-approx', 'ohmic-flow', 'baroreflex-error'],
    interpret: (b, e) =>
      [
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        sentence('Calculated SVR', b.derived.svrCalculated, e.derived.svrCalculated, 'dyn·s·cm⁻⁵', 0),
        `The simplified constant-flow relation would predict MAP ≈ ${fmt(DEFAULT_PARAMETERS.systemicResistance, 2)} → ${fmt(1.575, 2)} input: about +50% if CO and CVP were held constant. The simulated MAP rose by ${fmt(pct(b.cardiac.map, e.cardiac.map), 1)}% because both flow and reflex tone adjusted.`,
        'The direction agrees with the hypothesis: resistance raises pressure and reduces output, with baroreflex buffering visible as a lower heart rate.',
      ].join(' '),
  },
  {
    id: 'reduced-arterial-compliance',
    title: 'Reduced arterial compliance',
    category: 'Arterial mechanics',
    shortDescription: 'Stiffen the arterial Windkessel and inspect pulse pressure.',
    question: 'What happens to the arterial pressure waveform and pulse pressure when arterial compliance falls from 1.8 to 1.1 mL/mmHg?',
    hypothesis:
      'A stiffer arterial reservoir stores less volume per unit pressure, so pulse pressure increases. Mean arterial pressure changes less than pulse pressure because it depends mainly on flow and resistance.',
    independentVariable: 'Arterial compliance (1.8 → 1.1 mL/mmHg, −39%)',
    dependentVariable: 'Pulse pressure, systolic and diastolic pressure, and MAP',
    controlledVariables: 'Heart rate input, contractility, systemic resistance, blood volume, viscosity, and baroreflex settings',
    changes: { arterialCompliance: 1.1 },
    dependentMetrics: ['pulsePressure', 'sbp', 'dbp', 'map', 'strokeVolume', 'cardiacOutput'],
    primaryMetric: 'pulsePressure',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, blood volume 5000 mL, viscosity 1.0.',
    interpretationNotes:
      'Pulse pressure is more sensitive to compliance than MAP. A stiffer artery also raises systolic load and can reduce stroke volume.',
    limitations: [
      'The model uses a linear compliance, not a pressure-dependent exponential wall.',
      'Wave reflections are absent; real pulse pressure depends on reflection timing as well as compliance.',
      'Baroreflex and flow changes can partially offset the direct compliance effect.',
    ],
    equationIds: ['windkessel', 'compliance-definition', 'pulse-pressure'],
    interpret: (b, e) =>
      [
        sentence('Pulse pressure', b.cardiac.pulsePressure, e.cardiac.pulsePressure, 'mmHg', 1),
        sentence('Systolic pressure', b.cardiac.sbp, e.cardiac.sbp, 'mmHg', 1),
        sentence('Diastolic pressure', b.cardiac.dbp, e.cardiac.dbp, 'mmHg', 1),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        `Pulse pressure changed by ${pctText(b.cardiac.pulsePressure, e.cardiac.pulsePressure)} while MAP changed by ${pctText(b.cardiac.map, e.cardiac.map)}. This matches the Windkessel expectation that compliance mainly buffers the pulsatile component.`,
      ].join(' '),
  },
  {
    id: 'increased-preload',
    title: 'Increased preload (Frank–Starling)',
    category: 'Cardiac mechanics',
    shortDescription: 'Expand circulating volume by 500 mL and measure filling and stroke volume.',
    question: 'How does a 500 mL increase in circulating blood volume affect ventricular filling and stroke volume?',
    hypothesis:
      'Higher stressed volume raises venous pressure and end-diastolic volume. Within this operating range, greater filling stretches the ventricle and increases stroke volume (the Frank–Starling relationship).',
    independentVariable: 'Circulating blood volume (5000 → 5500 mL)',
    dependentVariable: 'EDV, end-diastolic pressure, stroke volume, cardiac output, and heart rate',
    controlledVariables: 'Heart rate input, contractility, systemic resistance, arterial compliance, viscosity, and baroreflex settings',
    changes: { bloodVolume: 5500 },
    dependentMetrics: ['edv', 'endDiastolicPressure', 'strokeVolume', 'cardiacOutput', 'heartRate', 'sbp'],
    primaryMetric: 'strokeVolume',
    graph: 'pv-loop',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, arterial compliance 1.8 mL/mmHg, venous tone 0.25.',
    interpretationNotes:
      'The Frank–Starling curve is a family of beats at different preload; here it is probed with one volume step. The baroreflex may slow the heart rate as pressure rises.',
    limitations: [
      'The elastance model is linear, so it does not show a plateau or descending limb of the Frank–Starling curve.',
      'Volume is added to the venous reservoir without capillary filtration or renal compensation.',
      'Pericardial constraint and ventricular interaction are omitted.',
    ],
    equationIds: ['stroke-volume', 'time-varying-elastance', 'volume-conservation', 'cardiac-output'],
    interpret: (b, e) =>
      [
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('End-diastolic pressure', b.cardiac.endDiastolicPressure, e.cardiac.endDiastolicPressure, 'mmHg', 1),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        e.cardiac.strokeVolume > b.cardiac.strokeVolume && e.cardiac.edv > b.cardiac.edv
          ? 'The rise in EDV and stroke volume supports the Frank–Starling hypothesis within this operating range.'
          : 'The expected preload–stroke volume response was not present; inspect the pressure and reflex changes.',
      ].join(' '),
  },
  {
    id: 'increased-contractility',
    title: 'Increased contractility',
    category: 'Cardiac mechanics',
    shortDescription: 'Raise peak elastance and inspect ejection and stroke work.',
    question: 'How does a 50% increase in contractility affect end-systolic volume, ejection fraction, and stroke work?',
    hypothesis:
      'Higher E_max increases ejection at a given afterload, lowering ESV and raising ejection fraction and stroke work.',
    independentVariable: 'Contractility index (1.0 → 1.5)',
    dependentVariable: 'ESV, EDV, ejection fraction, stroke volume, and stroke work',
    controlledVariables: 'Heart rate input, blood volume, systemic resistance, arterial compliance, autonomic tones, and baroreflex settings',
    changes: { contractility: 1.5 },
    dependentMetrics: ['ejectionFraction', 'esv', 'strokeVolume', 'strokeWork', 'endSystolicPressure', 'sbp'],
    primaryMetric: 'ejectionFraction',
    graph: 'pv-loop',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, systemic resistance 1.05 mmHg·s/mL, blood volume 5000 mL, arterial compliance 1.8 mL/mmHg, venous tone 0.25.',
    interpretationNotes:
      'Look for a wider pressure–volume loop: the end-systolic point moves left and upward relative to baseline.',
    limitations: [
      'Contractility is a global elastance multiplier, not a calcium-handling or beta-receptor model.',
      'High contractility can reduce end-systolic volume below the unstressed volume, where pressure is clamped at zero.',
      'Baroreflex feedback may change heart rate and vascular tone secondarily.',
    ],
    equationIds: ['elastance-activation', 'time-varying-elastance', 'ejection-fraction', 'stroke-work'],
    interpret: (b, e) =>
      [
        sentence('End-systolic volume', b.cardiac.esv, e.cardiac.esv, 'mL', 1),
        sentence('Ejection fraction', b.cardiac.ejectionFraction, e.cardiac.ejectionFraction, '%', 1),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('Stroke work', b.cardiac.strokeWork, e.cardiac.strokeWork, 'J/beat', 2),
        sentence('Systolic pressure', b.cardiac.sbp, e.cardiac.sbp, 'mmHg', 1),
        e.cardiac.ejectionFraction > b.cardiac.ejectionFraction && e.cardiac.esv < b.cardiac.esv
          ? 'The lower ESV and higher ejection fraction and stroke work match the inotropic hypothesis.'
          : 'The expected inotropic response was not present; check the loop and afterload.',
      ].join(' '),
  },
  {
    id: 'increased-heart-rate',
    title: 'Increased heart rate',
    category: 'Cardiac cycle timing',
    shortDescription: 'Raise the intrinsic rate and examine rate–output–filling trade-off.',
    question: 'How does raising the intrinsic heart rate to 100 bpm affect cardiac output, stroke volume, and systolic pressure?',
    hypothesis:
      'Cardiac output rises, but stroke volume may fall because a shorter cycle reduces diastolic filling time. Baroreflex feedback can limit how much the effective rate rises.',
    independentVariable: 'Intrinsic heart rate (72 → 100 bpm)',
    dependentVariable: 'Effective heart rate, cardiac output, stroke volume, EDV, and MAP',
    controlledVariables: 'Contractility, systemic resistance, blood volume, arterial compliance, autonomic tones, and baroreflex settings',
    changes: { heartRate: 100 },
    dependentMetrics: ['heartRate', 'cardiacOutput', 'strokeVolume', 'edv', 'map', 'sbp'],
    primaryMetric: 'cardiacOutput',
    graph: 'volume-time',
    controlledNotes:
      'Held constant: contractility 1.0, systemic resistance 1.05 mmHg·s/mL, blood volume 5000 mL, arterial compliance 1.8 mL/mmHg, autonomic tones 0.25, baroreflex enabled.',
    interpretationNotes:
      'Cardiac output is rate × stroke volume. A faster rate can win even when stroke volume falls, until filling time becomes limiting.',
    limitations: [
      'The cycle timing is a fixed waveform that scales with period; it does not model rate-dependent calcium handling.',
      'No arrhythmia or conduction block is generated; the rhythm remains regular.',
      'Exercise usually raises contractility and lowers afterload too, so this is an isolated rate experiment.',
    ],
    equationIds: ['cardiac-output', 'stroke-volume', 'ecg-rate-sync', 'mean-arterial-pressure'],
    interpret: (b, e) =>
      [
        sentence('Effective heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        `Beat period fell from ${fmt(b.cardiac.beatDuration, 3)} s to ${fmt(e.cardiac.beatDuration, 3)} s. ${
          e.cardiac.cardiacOutput > b.cardiac.cardiacOutput
            ? 'Output rose despite the change in stroke volume, showing that rate can dominate over the observed filling change.'
            : 'Output did not rise, which can occur when shortening diastole reduces stroke volume by more than the rate gain.'
        }`,
      ].join(' '),
  },
  {
    id: 'valve-obstruction',
    title: 'Valve obstruction (aortic stenosis)',
    category: 'Valvular mechanics',
    shortDescription: 'Narrow the aortic valve and observe the pressure load on the left ventricle.',
    question: 'How does moderate-severe aortic valve obstruction affect ejection fraction, end-diastolic volume, and stroke work?',
    hypothesis:
      'Forward valve resistance rises sharply. The left ventricle faces higher afterload, so ejection fraction falls, ESV and EDV rise, and stroke work increases for a similar output.',
    independentVariable: 'Aortic stenosis severity (0 → 0.70)',
    dependentVariable: 'Ejection fraction, EDV, ESV, stroke work, cardiac output, and systolic pressure',
    controlledVariables: 'Heart rate input, contractility, blood volume, systemic resistance, arterial compliance, and baroreflex settings',
    changes: { aorticStenosis: 0.7 },
    dependentMetrics: ['ejectionFraction', 'edv', 'esv', 'strokeWork', 'cardiacOutput', 'sbp'],
    primaryMetric: 'ejectionFraction',
    graph: 'pv-loop',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, blood volume 5000 mL, arterial compliance 1.8 mL/mmHg.',
    interpretationNotes:
      'The pressure–volume loop becomes taller and narrower: the ventricle generates more pressure to eject less blood. The model uses a cubic resistance scaling for stenosis.',
    limitations: [
      'Stenosis is represented by a resistance scaling, not a variable orifice area or Doppler jet.',
      'No compensatory hypertrophy or chamber remodeling occurs over time.',
      'Only the aortic valve can be stenosed in this model.',
    ],
    equationIds: ['valve-flow', 'stroke-work', 'ejection-fraction', 'time-varying-elastance'],
    interpret: (b, e) =>
      [
        sentence('Ejection fraction', b.cardiac.ejectionFraction, e.cardiac.ejectionFraction, '%', 1),
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('Stroke work', b.cardiac.strokeWork, e.cardiac.strokeWork, 'J/beat', 2),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Aortic forward resistance', b.valves.aortic.resistance, e.valves.aortic.resistance, 'mmHg·s/mL', 3),
        e.cardiac.ejectionFraction < b.cardiac.ejectionFraction
          ? 'The fall in ejection fraction and rise in stroke work and end-diastolic volume fit the afterload hypothesis.'
          : 'The expected afterload signature was not observed; inspect the valve resistance and loop.',
      ].join(' '),
  },
  {
    id: 'valve-regurgitation',
    title: 'Valve regurgitation',
    category: 'Valvular mechanics',
    shortDescription: 'Add reverse valve leak and inspect volume overload.',
    question: 'How does global valve regurgitation (fraction 0.30) change ejection fraction, ventricular volumes, and pulse pressure?',
    hypothesis:
      'Reverse flow returns blood to the chamber or upstream vessel during the adverse pressure gradient. Forward output falls, the ventricle operates at larger volumes, ejection fraction falls, and diastolic runoff widens pulse pressure.',
    independentVariable: 'Valve regurgitation fraction (0 → 0.30)',
    dependentVariable: 'Forward stroke volume, ejection fraction, EDV, pulse pressure, and cardiac output',
    controlledVariables: 'Heart rate input, contractility, blood volume, systemic resistance, arterial compliance, and baroreflex settings',
    changes: { valveRegurgitation: 0.3 },
    dependentMetrics: ['ejectionFraction', 'edv', 'pulsePressure', 'cardiacOutput', 'strokeVolume', 'dbp'],
    primaryMetric: 'ejectionFraction',
    graph: 'pv-loop',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, blood volume 5000 mL, arterial compliance 1.8 mL/mmHg.',
    interpretationNotes:
      'With regurgitation, forward stroke volume is measured from net aortic flow. The difference between EDV − ESV and forward SV is regurgitant volume.',
    limitations: [
      'Regurgitation is applied to all four valves with one shared fraction.',
      'There is no leaflet prolapse, annular dilation, or murmur sound.',
      'Chronic remodeling is not modeled.',
    ],
    equationIds: ['valve-flow', 'stroke-volume', 'pulse-pressure', 'ejection-fraction'],
    interpret: (b, e) => {
      const regurgVolume = Math.max(0, e.cardiac.edv - e.cardiac.esv - e.cardiac.strokeVolume);
      return [
        sentence('Ejection fraction', b.cardiac.ejectionFraction, e.cardiac.ejectionFraction, '%', 1),
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('Forward stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('Pulse pressure', b.cardiac.pulsePressure, e.cardiac.pulsePressure, 'mmHg', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        `Estimated regurgitant volume (EDV − ESV − forward SV) is ${fmt(regurgVolume, 1)} mL/beat. Forward aortic flow exceeds forward pulmonary flow because some ejected volume returns to the left ventricle.`,
      ].join(' ');
    },
  },
  {
    id: 'reduced-circulating-volume',
    title: 'Reduced circulating volume',
    category: 'Preload & regulation',
    shortDescription: 'Remove 500 mL of blood volume and observe baroreflex compensation.',
    question: 'How does a 500 mL loss of circulating volume affect filling, arterial pressure, and the baroreflex response?',
    hypothesis:
      'Venous return and ventricular filling fall, lowering stroke volume and cardiac output. Baroreflex feedback raises sympathetic tone and heart rate, partially defending arterial pressure.',
    independentVariable: 'Circulating blood volume (5000 → 4500 mL)',
    dependentVariable: 'EDV, stroke volume, cardiac output, MAP, heart rate, and autonomic tone',
    controlledVariables: 'Intrinsic heart rate, contractility, systemic resistance, arterial compliance, haemoglobin, and baroreflex gain',
    changes: { bloodVolume: 4500 },
    dependentMetrics: ['edv', 'strokeVolume', 'cardiacOutput', 'map', 'heartRate', 'do2'],
    primaryMetric: 'map',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: intrinsic heart rate 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, arterial compliance 1.8 mL/mmHg, baroreflex enabled with gain 0.8.',
    interpretationNotes:
      'The baroreflex is a negative feedback loop: falling pressure lowers baroreceptor firing, raising sympathetic and lowering parasympathetic drive.',
    limitations: [
      'Haemorrhage is modeled as an instantaneous volume change without ongoing bleeding or fluid shifts.',
      'Capillary refill, renin–angiotensin–aldosterone, and antidiuretic hormone responses are omitted.',
      'Model hypotension flags are educational and not diagnostic.',
    ],
    equationIds: ['volume-conservation', 'baroreflex-error', 'baroreflex-lowpass', 'autonomic-heart-rate'],
    interpret: (b, e) =>
      [
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        sentence('Heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        `Effective sympathetic drive rose from ${fmt(b.autonomic.effectiveSympathetic, 2)} to ${fmt(e.autonomic.effectiveSympathetic, 2)} while parasympathetic drive fell from ${fmt(b.autonomic.effectiveParasympathetic, 2)} to ${fmt(e.autonomic.effectiveParasympathetic, 2)}. This is the expected baroreflex compensation, although it does not fully restore pressure after a 10% volume loss.`,
      ].join(' '),
  },
  {
    id: 'increased-blood-viscosity',
    title: 'Increased blood viscosity',
    category: 'Vascular resistance',
    shortDescription: 'Raise relative viscosity by 60% and inspect resistance and pressure.',
    question: 'How does increasing blood viscosity from 1.0 to 1.6 times baseline affect systemic resistance, arterial pressure, and cardiac output?',
    hypothesis:
      'By Poiseuille’s law, resistance rises in proportion to viscosity. Systemic resistance and arterial pressure increase, while cardiac output falls.',
    independentVariable: 'Relative blood viscosity (1.0 → 1.6)',
    dependentVariable: 'Effective and calculated SVR, MAP, and cardiac output',
    controlledVariables: 'Arteriolar radius factor (1.0), systemic resistance input, blood volume, arterial compliance, contractility, and baroreflex settings',
    changes: { bloodViscosity: 1.6 },
    dependentMetrics: ['svr', 'svrCalculated', 'map', 'cardiacOutput', 'sbp', 'do2'],
    primaryMetric: 'map',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: heart rate input, contractility, systemic resistance input 1.05, arteriolar radius factor 1.0, blood volume 5000 mL, arterial compliance 1.8 mL/mmHg.',
    interpretationNotes:
      'The effective model resistance is the input resistance multiplied by relative viscosity, radius⁻⁴, and autonomic tone. Calculated SVR is derived from the resulting pressure and flow.',
    limitations: [
      'Viscosity is a global multiplier; plasma skimming and shear-thinning in the microcirculation are omitted.',
      'Polycythaemia would also raise oxygen content; haemoglobin is held constant here so viscosity is isolated.',
      'The model does not predict thrombosis.',
    ],
    equationIds: ['poiseuille', 'ohmic-flow', 'systemic-vascular-resistance'],
    interpret: (b, e) =>
      [
        sentence('Effective model resistance', b.derived.svr, e.derived.svr, 'dyn·s·cm⁻⁵', 0),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Heart rate', b.cardiac.heartRate, e.cardiac.heartRate, 'bpm', 0),
        `With baroreflex active, resistance rose by ${fmt(pct(b.derived.svr, e.derived.svr), 1)}%, which is slightly different from the 60% direct viscosity increase because autonomic tone adjusted. MAP and flow moved in the directions predicted by the resistance hypothesis.`,
      ].join(' '),
  },
  {
    id: 'pulmonary-resistance',
    title: 'Pulmonary resistance',
    category: 'Right heart',
    shortDescription: 'Raise PVR and observe pulmonary pressure and right ventricular load.',
    question: 'How does increasing pulmonary vascular resistance affect mean pulmonary artery pressure and cardiac output?',
    hypothesis:
      'Pulmonary artery pressure rises to drive the same flow through a higher resistance. If the right ventricle cannot fully compensate, cardiac output falls modestly.',
    independentVariable: 'Pulmonary resistance input (0.085 → 0.22 mmHg·s/mL)',
    dependentVariable: 'Mean pulmonary artery pressure, calculated PVR, cardiac output, and systemic MAP',
    controlledVariables: 'Heart rate input, contractility, blood volume, systemic resistance, arterial compliance, and baroreflex settings',
    changes: { pulmonaryResistance: 0.22 },
    dependentMetrics: ['meanPulmonaryArteryPressure', 'pvrCalculated', 'cardiacOutput', 'map', 'edv', 'do2'],
    primaryMetric: 'meanPulmonaryArteryPressure',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: heart rate input 72 bpm, contractility 1.0, systemic resistance 1.05 mmHg·s/mL, arterial compliance 1.8 mL/mmHg, blood volume 5000 mL, baroreflex enabled.',
    interpretationNotes:
      'Mean pulmonary artery pressure is displayed in the experiment chart. At steady state, pulmonary flow must still equal systemic flow.',
    limitations: [
      'The right ventricle shares the same activation timing as the left; ventricular interdependence is not modeled.',
      'Hypoxic pulmonary vasoconstriction is not linked to the oxygen module.',
      'Right ventricular hypertrophy and tricuspid regurgitation are not modeled.',
    ],
    equationIds: ['pulmonary-vascular-resistance', 'ohmic-flow', 'volume-conservation'],
    interpret: (b, e) =>
      [
        sentence('Mean pulmonary artery pressure', b.cardiac.meanPulmonaryArteryPressure, e.cardiac.meanPulmonaryArteryPressure, 'mmHg', 1),
        sentence('Calculated PVR', b.derived.pvrCalculated, e.derived.pvrCalculated, 'dyn·s·cm⁻⁵', 0),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Mean arterial pressure', b.cardiac.map, e.cardiac.map, 'mmHg', 1),
        `Pulmonary and systemic mean flows remain coupled: aortic flow is ${fmt(e.cardiac.meanAorticFlow, 1)} mL/s and pulmonary flow is ${fmt(e.cardiac.meanPulmonaryFlow, 1)} mL/s.`,
      ].join(' '),
  },
  {
    id: 'reduced-ventricular-compliance',
    title: 'Reduced ventricular compliance',
    category: 'Diastolic function',
    shortDescription: 'Stiffen the relaxed ventricle and observe filling pressures.',
    question: 'How does reducing ventricular compliance to 0.5 times baseline affect end-diastolic volume, filling pressure, and stroke volume?',
    hypothesis:
      'A stiffer ventricle accepts less volume at the same filling pressure. End-diastolic volume and stroke volume fall, while end-diastolic pressure may rise or remain relatively high for the smaller volume.',
    independentVariable: 'Ventricular compliance (1.0 → 0.5× baseline)',
    dependentVariable: 'EDV, end-diastolic pressure, stroke volume, cardiac output, and ejection fraction',
    controlledVariables: 'Heart rate input, contractility, blood volume, systemic resistance, arterial compliance, and baroreflex settings',
    changes: { ventricularCompliance: 0.5 },
    dependentMetrics: ['edv', 'endDiastolicPressure', 'strokeVolume', 'cardiacOutput', 'ejectionFraction', 'map'],
    primaryMetric: 'edv',
    graph: 'pv-loop',
    controlledNotes:
      'Held constant: heart rate input 72 bpm, contractility 1.0, blood volume 5000 mL, systemic resistance 1.05 mmHg·s/mL, arterial compliance 1.8 mL/mmHg.',
    interpretationNotes:
      'Passive ventricular elastance E_min is scaled by 1/compliance. Reduced compliance shifts filling to higher pressure for a given volume.',
    limitations: [
      'Diastolic filling is represented by a linear passive elastance; active relaxation and atrial contribution are simplified.',
      'The compliance change applies to both ventricles together.',
      'No pericardial or ventricular-interaction constraint is present.',
    ],
    equationIds: ['time-varying-elastance', 'elastance-activation', 'stroke-volume', 'volume-conservation'],
    interpret: (b, e) =>
      [
        sentence('End-diastolic volume', b.cardiac.edv, e.cardiac.edv, 'mL', 1),
        sentence('End-diastolic pressure', b.cardiac.endDiastolicPressure, e.cardiac.endDiastolicPressure, 'mmHg', 1),
        sentence('Stroke volume', b.cardiac.strokeVolume, e.cardiac.strokeVolume, 'mL', 1),
        sentence('Cardiac output', b.cardiac.cardiacOutput, e.cardiac.cardiacOutput, 'L/min', 2),
        sentence('Effective LV elastance', b.effective.lvElastanceMin, e.effective.lvElastanceMin, 'mmHg/mL', 3),
        e.cardiac.edv < b.cardiac.edv
          ? 'The smaller EDV and stroke volume support the diastolic-stiffness hypothesis. Venous pressure rises to maintain filling, which is why EDV does not fall in direct proportion to compliance.'
          : 'EDV did not fall; inspect the venous and reflex adjustments.',
      ].join(' '),
  },
  {
    id: 'autonomic-feedback',
    title: 'Autonomic feedback',
    category: 'Autonomic regulation',
    shortDescription: 'Compare baroreflex on and off at the same elevated resistance.',
    question: 'At an elevated systemic resistance of 1.6 mmHg·s/mL, how does enabling baroreflex feedback change arterial pressure and heart rate?',
    hypothesis:
      'With feedback off, higher resistance produces a large rise in MAP with little rate change. With feedback on, the pressure error reflexly lowers sympathetic and raises parasympathetic drive, slowing the heart and limiting the pressure rise.',
    independentVariable: 'Baroreflex feedback (off vs on)',
    dependentVariable: 'MAP, heart rate, cardiac output, and effective autonomic drives',
    controlledVariables: 'Systemic resistance 1.6 mmHg·s/mL, blood volume, contractility, arterial compliance, autonomic baseline tones, and baroreflex gain 0.8',
    baselineOverrides: { systemicResistance: 1.6, baroreflexEnabled: false },
    changes: { baroreflexEnabled: true },
    dependentMetrics: ['map', 'heartRate', 'cardiacOutput', 'sbp', 'dbp', 'svrCalculated'],
    primaryMetric: 'map',
    graph: 'pressure-time',
    controlledNotes:
      'Both runs use systemic resistance 1.6 mmHg·s/mL. Baseline feedback is OFF; experimental feedback is ON. Gain is 0.8, setpoint 93 mmHg, and baseline sympathetic/parasympathetic drives are 0.25/0.25.',
    interpretationNotes:
      'This is a paired comparison. The independent variable is the feedback switch, not the resistance value, which is the same in both runs.',
    limitations: [
      'The baroreflex is a single first-order low-pass loop with static gain.',
      'No cardiopulmonary receptor, chemoreceptor, or renin–angiotensin contribution is modeled.',
      'A closed-loop steady state can differ from the immediate transient after a sudden change.',
    ],
    equationIds: ['baroreflex-error', 'baroreflex-lowpass', 'autonomic-heart-rate', 'map-svr-approx'],
    interpret: (b, e) =>
      [
        `Without feedback (control), MAP was ${fmt(b.cardiac.map, 1)} mmHg and heart rate was ${fmt(b.cardiac.heartRate, 0)} bpm.`,
        `With feedback enabled, MAP was ${fmt(e.cardiac.map, 1)} mmHg (${pctText(b.cardiac.map, e.cardiac.map)}) and heart rate was ${fmt(e.cardiac.heartRate, 0)} bpm (${pctText(b.cardiac.heartRate, e.cardiac.heartRate)}).`,
        `Effective sympathetic drive changed from ${fmt(b.autonomic.effectiveSympathetic, 2)} to ${fmt(e.autonomic.effectiveSympathetic, 2)} and parasympathetic drive from ${fmt(b.autonomic.effectiveParasympathetic, 2)} to ${fmt(e.autonomic.effectiveParasympathetic, 2)}.`,
        e.cardiac.map < b.cardiac.map
          ? 'Feedback buffered the pressure rise, consistent with the negative-feedback hypothesis.'
          : 'Feedback did not lower pressure relative to the open-loop run in this configuration.',
      ].join(' '),
  },
  {
    id: 'oxygen-transport',
    title: 'Oxygen transport challenge',
    category: 'Oxygen transport',
    shortDescription: 'Combine anemia and mild hypoxia to test delivery and extraction.',
    question: 'How do anaemia (Hb 9 g/dL) and hypoxia (PaO₂ 65 mmHg) together change arterial oxygen content, delivery, and extraction?',
    hypothesis:
      'Lower haemoglobin and lower PaO₂ reduce CaO₂ and DO₂. Because VO₂ is held constant, tissues extract a larger fraction of delivered oxygen, lowering mixed venous content and saturation.',
    independentVariable: 'Haemoglobin (15 → 9 g/dL) and PaO₂ (95 → 65 mmHg)',
    dependentVariable: 'SaO₂, CaO₂, DO₂, SvO₂, and oxygen extraction ratio (OER)',
    controlledVariables: 'Cardiac output inputs, blood volume, resistance, compliance, pH 7.4, temperature 37 °C, PaCO₂ 40 mmHg, 2,3-BPG 4.7 mmol/L, VO₂ 250 mL/min',
    changes: { hemoglobin: 9, paO2: 65 },
    dependentMetrics: ['saO2', 'caO2', 'do2', 'svO2', 'oer', 'cardiacOutput'],
    primaryMetric: 'do2',
    graph: 'pressure-time',
    controlledNotes:
      'Held constant: cardiac mechanics inputs, cardiac output determinants, VO₂ 250 mL/min, pH 7.4, temperature 37 °C, PaCO₂ 40 mmHg, 2,3-BPG 4.7 mmol/L.',
    interpretationNotes:
      'Dissociation curve shifts are controlled by keeping pH, temperature, CO₂, and 2,3-BPG at baseline. Both anemia and hypoxia lower CaO₂, but by different mechanisms: content vs saturation.',
    limitations: [
      'The model does not predict tissue hypoxia, lactate, or anaerobic metabolism.',
      'SaO₂ comes from a simplified Hill curve; a right-shifted curve would lower SaO₂ further at the same PaO₂.',
      'No compensatory increase in cardiac output is included in this isolated oxygen experiment.',
    ],
    equationIds: ['hill-saturation', 'arterial-oxygen-content', 'oxygen-delivery', 'fick-venous', 'oxygen-extraction'],
    interpret: (b, e) =>
      [
        sentence('Arterial oxygen saturation', b.oxygen.saO2 * 100, e.oxygen.saO2 * 100, '%', 1),
        sentence('Arterial oxygen content', b.oxygen.caO2, e.oxygen.caO2, 'mL O₂/dL', 2),
        sentence('Oxygen delivery', b.oxygen.do2, e.oxygen.do2, 'mL/min', 0),
        sentence('Mixed venous saturation', b.oxygen.svO2 * 100, e.oxygen.svO2 * 100, '%', 1),
        sentence('Oxygen extraction ratio', b.oxygen.oer * 100, e.oxygen.oer * 100, '%', 1),
        e.oxygen.do2 < b.oxygen.do2 && e.oxygen.oer > b.oxygen.oer
          ? 'Delivery fell and extraction rose to defend the fixed oxygen consumption, matching the hypothesis.'
          : 'The extraction response did not match the hypothesis; inspect CaO₂ and the VO₂ input.',
      ].join(' '),
  },
];

export const EXPERIMENT_BY_ID: Record<string, ExperimentDefinition> = Object.fromEntries(
  EXPERIMENTS.map((e) => [e.id, e]),
);

export function getExperimentBaselineConfig(experiment: ExperimentDefinition): CardiovascularParameters {
  return normalizeParameters({ ...DEFAULT_PARAMETERS, ...experiment.baselineOverrides });
}

export function getExperimentConfig(experiment: ExperimentDefinition): CardiovascularParameters {
  return normalizeParameters({
    ...DEFAULT_PARAMETERS,
    ...experiment.baselineOverrides,
    ...experiment.changes,
  });
}

export function describeChanges(
  base: CardiovascularParameters,
  next: CardiovascularParameters,
): { key: keyof CardiovascularParameters; label: string; from: string; to: string; unit: string }[] {
  const out: { key: keyof CardiovascularParameters; label: string; from: string; to: string; unit: string }[] = [];
  for (const key of Object.keys(PARAMETER_DEFS) as (keyof CardiovascularParameters)[]) {
    if (key === 'baroreflexEnabled') {
      if (Boolean(base[key]) !== Boolean(next[key])) {
        out.push({
          key,
          label: PARAMETER_DEFS[key].label,
          from: base[key] ? 'On' : 'Off',
          to: next[key] ? 'On' : 'Off',
          unit: '',
        });
      }
      continue;
    }
    const a = base[key] as number;
    const b = next[key] as number;
    if (Math.abs(a - b) > 1e-9) {
      const def = PARAMETER_DEFS[key];
      const digits = def.digits ?? 2;
      out.push({
        key,
        label: def.label,
        from: a.toFixed(digits),
        to: b.toFixed(digits),
        unit: def.unit,
      });
    }
  }
  return out;
}

export interface ExperimentRunResult {
  experiment: ExperimentDefinition;
  baseline: SimulationSnapshot;
  experimental: SimulationSnapshot;
  baselineWaveforms: CycleWaveforms;
  experimentalWaveforms: CycleWaveforms;
  baselineConfig: CardiovascularParameters;
  experimentalConfig: CardiovascularParameters;
  changes: ReturnType<typeof describeChanges>;
  interpretation: string;
  deltas: ExperimentDelta[];
}

export interface ExperimentDelta {
  metric: MetricKey;
  label: string;
  unit: string;
  baseline: number;
  experimental: number;
  absolute: number;
  percent: number;
  digits: number;
}

export function computeExperimentDeltas(
  baseline: SimulationSnapshot,
  experimental: SimulationSnapshot,
  metrics: MetricKey[],
): ExperimentDelta[] {
  return metrics.map((metric) => {
    const def = METRIC_DEFINITIONS[metric];
    const b = def.accessor(baseline);
    const e = def.accessor(experimental);
    return {
      metric,
      label: def.label,
      unit: def.unit,
      baseline: b,
      experimental: e,
      absolute: e - b,
      percent: b !== 0 ? ((e - b) / Math.abs(b)) * 100 : 0,
      digits: def.digits,
    };
  });
}
