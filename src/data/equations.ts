import type { CardiovascularParameters, SimulationSnapshot } from '@/engine/types';
import {
  cardiacOutput,
  mapFromResistance,
  oxygenContent,
  oxygenP50,
  pvrFromPressureFlow,
  svrFromPressureFlow,
} from '@/engine/math';
import { PARAMETER_DEFS } from '@/engine/parameters';

export const EQUATION_CATEGORIES = [
  'Cardiac mechanics',
  'Hemodynamics',
  'Vascular resistance',
  'Arterial compliance',
  'Electrical activity',
  'Oxygen transport',
  'Autonomic regulation',
  'Numerical methods',
] as const;

export type EquationCategory = (typeof EQUATION_CATEGORIES)[number];

export interface EquationVariableDef {
  symbol: string;
  name: string;
  unit: string;
}

export interface LiveVariableValue {
  key: string;
  symbol: string;
  label: string;
  unit: string;
  value: number;
  digits: number;
}

export interface WorkedExample {
  substitution: string;
  result: string;
  resultUnit: string;
}

export interface EquationEntry {
  id: string;
  title: string;
  category: EquationCategory;
  expression: string;
  summary: string;
  variables: EquationVariableDef[];
  assumptions: string[];
  applicability: string;
  limitations: string[];
  usedIn: string[];
  relatedKeys: string[];
  live: (p: CardiovascularParameters, s: SimulationSnapshot) => LiveVariableValue[];
  example: (p: CardiovascularParameters, s: SimulationSnapshot) => WorkedExample;
}

const n = (value: number, digits = 1) => value.toFixed(digits);
const lv = (
  key: string,
  symbol: string,
  label: string,
  unit: string,
  value: number,
  digits = 1,
): LiveVariableValue => ({ key, symbol, label, unit, value, digits });

export const EQUATIONS: EquationEntry[] = [
  // ───────────────────────── Cardiac mechanics ─────────────────────────
  {
    id: 'time-varying-elastance',
    title: 'Time-varying ventricular elastance',
    category: 'Cardiac mechanics',
    expression: 'P_{LV}(t) = E_{LV}(t) · (V_{LV}(t) − V_{0,LV})',
    summary:
      'Relates left ventricular pressure to its volume through a time-varying elastance that rises in systole and falls in diastole.',
    variables: [
      { symbol: 'P_{LV}(t)', name: 'Instantaneous left ventricular pressure', unit: 'mmHg' },
      { symbol: 'E_{LV}(t)', name: 'Instantaneous left ventricular elastance', unit: 'mmHg/mL' },
      { symbol: 'V_{LV}(t)', name: 'Instantaneous left ventricular volume', unit: 'mL' },
      { symbol: 'V_{0,LV}', name: 'Unstressed left ventricular volume', unit: 'mL' },
    ],
    assumptions: [
      'The ventricle is treated as one lumped chamber with uniform pressure.',
      'Pressure–volume relation is linear at each instant; no pericardial constraint or septal interaction.',
      'Unstressed volume V₀ is constant at 12 mL for the left ventricle.',
    ],
    applicability:
      'Load-independent description of systolic pressure generation and the basis of the simulated pressure–volume loop.',
    limitations: [
      'Does not resolve regional wall motion, myocardial fiber orientation, or valve-plane motion.',
      'Passive filling is linear rather than exponential; real diastolic pressure–volume curves are nonlinear.',
    ],
    usedIn: ['Cardiovascular engine (LV, RV, LA, RA)', 'Heart Lab pressure–volume loop'],
    relatedKeys: ['sv', 'ef', 'contractility', 'preload', 'afterload'],
    live: (_p, s) => [
      lv('lvPressure', 'P_{LV}', 'LV pressure', 'mmHg', s.pressures.lv, 1),
      lv('lvElastance', 'E_{LV}', 'LV elastance', 'mmHg/mL', s.elastances.lv, 3),
      lv('lvVolume', 'V_{LV}', 'LV volume', 'mL', s.volumes.lv, 1),
    ],
    example: (_p, s) => ({
      substitution: `E_{LV} = ${n(s.elastances.lv, 3)} mmHg/mL, V_{LV} = ${n(s.volumes.lv, 1)} mL, V_0 = 12 mL`,
      result: `P_{LV} ≈ ${n(Math.max(0, s.elastances.lv * (s.volumes.lv - 12)), 1)}`,
      resultUnit: 'mmHg',
    }),
  },
  {
    id: 'elastance-activation',
    title: 'Elastance activation waveform',
    category: 'Cardiac mechanics',
    expression: 'E(t) = E_{min} + (E_{max} − E_{min}) · e(t)',
    summary:
      'Separates passive and active chamber properties. The normalized activation e(t) follows a smooth rise-and-fall over systole.',
    variables: [
      { symbol: 'E_{min}', name: 'Passive (diastolic) elastance', unit: 'mmHg/mL' },
      { symbol: 'E_{max}', name: 'Peak systolic elastance', unit: 'mmHg/mL' },
      { symbol: 'e(t)', name: 'Normalized activation, 0 to 1', unit: 'dimensionless' },
    ],
    assumptions: [
      'Ventricular activation is represented by one smooth half-cosine rise and fall per beat.',
      'E_max scales with contractility and autonomic inotropic drive; E_min scales inversely with ventricular compliance.',
      'Systolic fraction grows mildly with heart rate.',
    ],
    applicability:
      'Controls stroke volume, ejection fraction, and the systolic limbs of the pressure–volume loop.',
    limitations: [
      'A real ventricle has regional and transmural activation differences.',
      'The waveform is not fitted to a specific patient or reference dataset.',
    ],
    usedIn: ['Cardiovascular engine', 'Heart Lab phase panel', 'Model Inspector'],
    relatedKeys: ['contractility', 'sv', 'ef'],
    live: (_p, s) => [
      lv('eLvMax', 'E_{max,LV}', 'Peak LV elastance', 'mmHg/mL', s.effective.lvElastanceMax, 2),
      lv('eLvMin', 'E_{min,LV}', 'Passive LV elastance', 'mmHg/mL', s.effective.lvElastanceMin, 3),
      lv('activation', 'e_{LV}(t)', 'LV activation', '', s.activations.lv, 2),
    ],
    example: (_p, s) => ({
      substitution: `E_{min} = ${n(s.effective.lvElastanceMin, 3)}, E_{max} = ${n(s.effective.lvElastanceMax, 2)}, e_{LV} = ${n(s.activations.lv, 2)}`,
      result: `E_{LV} ≈ ${n(s.elastances.lv, 3)}`,
      resultUnit: 'mmHg/mL',
    }),
  },
  {
    id: 'stroke-volume',
    title: 'Stroke volume',
    category: 'Cardiac mechanics',
    expression: 'SV = EDV − ESV',
    summary:
      'Net volume ejected per beat. With competent valves this equals the difference between end-diastolic and end-systolic volume.',
    variables: [
      { symbol: 'SV', name: 'Forward stroke volume', unit: 'mL/beat' },
      { symbol: 'EDV', name: 'End-diastolic volume', unit: 'mL' },
      { symbol: 'ESV', name: 'End-systolic volume', unit: 'mL' },
    ],
    assumptions: [
      'With competent valves, forward output equals the change in ventricular volume.',
      'With regurgitation, CardioSim reports forward stroke volume from net aortic flow; the difference from EDV − ESV is regurgitant volume.',
    ],
    applicability: 'Connects filling, contractility, and afterload to cardiac output.',
    limitations: [
      'EDV and ESV are single-chamber maxima/minima; they do not capture regional dyssynchrony.',
      'The equation says nothing about heart rate or filling time on its own.',
    ],
    usedIn: ['Overview metrics', 'Heart Lab', 'Hemodynamics Lab', 'Data Studio'],
    relatedKeys: ['sv', 'hr', 'co', 'preload', 'contractility'],
    live: (_p, s) => [
      lv('edv', 'EDV', 'End-diastolic volume', 'mL', s.cardiac.edv, 1),
      lv('esv', 'ESV', 'End-systolic volume', 'mL', s.cardiac.esv, 1),
      lv('sv', 'SV', 'Stroke volume', 'mL', s.cardiac.strokeVolume, 1),
    ],
    example: (_p, s) => ({
      substitution: `EDV = ${n(s.cardiac.edv, 1)} mL, ESV = ${n(s.cardiac.esv, 1)} mL`,
      result: `SV = ${n(s.cardiac.edv - s.cardiac.esv, 1)} (reported forward SV = ${n(s.cardiac.strokeVolume, 1)})`,
      resultUnit: 'mL/beat',
    }),
  },
  {
    id: 'ejection-fraction',
    title: 'Ejection fraction',
    category: 'Cardiac mechanics',
    expression: 'EF = (SV / EDV) × 100%',
    summary: 'The percentage of end-diastolic volume ejected in one beat.',
    variables: [
      { symbol: 'EF', name: 'Ejection fraction', unit: '%' },
      { symbol: 'SV', name: 'Stroke volume', unit: 'mL' },
      { symbol: 'EDV', name: 'End-diastolic volume', unit: 'mL' },
    ],
    assumptions: ['Single-compartment left ventricle with forward stroke volume measured at the aortic valve.'],
    applicability: 'A load-sensitive index of systolic pump function in this model.',
    limitations: [
      'Depends on preload and afterload, not contractility alone.',
      'Model values are educational and are not reference ranges for diagnosis.',
    ],
    usedIn: ['Overview metrics', 'Heart Lab', 'Experiments'],
    relatedKeys: ['ef', 'sv', 'contractility', 'afterload'],
    live: (_p, s) => [
      lv('sv', 'SV', 'Stroke volume', 'mL', s.cardiac.strokeVolume, 1),
      lv('edv', 'EDV', 'End-diastolic volume', 'mL', s.cardiac.edv, 1),
      lv('ef', 'EF', 'Ejection fraction', '%', s.cardiac.ejectionFraction, 1),
    ],
    example: (_p, s) => ({
      substitution: `SV = ${n(s.cardiac.strokeVolume, 1)} mL, EDV = ${n(s.cardiac.edv, 1)} mL`,
      result: `EF = ${n(s.cardiac.ejectionFraction, 1)}`,
      resultUnit: '%',
    }),
  },
  {
    id: 'cardiac-output',
    title: 'Cardiac output',
    category: 'Cardiac mechanics',
    expression: 'CO = HR × SV / 1000',
    summary: 'Volume of blood pumped by the left ventricle per minute.',
    variables: [
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
      { symbol: 'HR', name: 'Effective heart rate', unit: 'beats/min' },
      { symbol: 'SV', name: 'Stroke volume', unit: 'mL/beat' },
    ],
    assumptions: [
      'HR is the effective rate after autonomic modulation.',
      'The factor 1000 converts millilitres to litres.',
      'Steady-state average aortic flow equals HR × SV at steady state.',
    ],
    applicability: 'Central output used by the oxygen module and experiments.',
    limitations: [
      'Beat-level HR × SV can lag the instantaneous flow during transients.',
      'Assumes a regular rhythm and one effective stroke volume per beat.',
    ],
    usedIn: ['Overview', 'Hemodynamics Lab', 'Oxygen & Transport', 'Experiments', 'Data Studio'],
    relatedKeys: ['hr', 'sv', 'co'],
    live: (_p, s) => [
      lv('hr', 'HR', 'Effective heart rate', 'bpm', s.cardiac.heartRate, 1),
      lv('sv', 'SV', 'Stroke volume', 'mL', s.cardiac.strokeVolume, 1),
      lv('co', 'CO', 'Cardiac output', 'L/min', s.cardiac.cardiacOutput, 2),
    ],
    example: (_p, s) => ({
      substitution: `HR = ${n(s.cardiac.heartRate, 1)} bpm, SV = ${n(s.cardiac.strokeVolume, 1)} mL`,
      result: `CO = ${n(cardiacOutput(s.cardiac.heartRate, s.cardiac.strokeVolume), 2)}`,
      resultUnit: 'L/min',
    }),
  },
  {
    id: 'stroke-work',
    title: 'Left ventricular stroke work',
    category: 'Cardiac mechanics',
    expression: 'SW = −∮ P_{LV} dV_{LV} × 1.333 × 10^{−4}',
    summary:
      'External mechanical work per beat, equal to the area enclosed by the pressure–volume loop after unit conversion.',
    variables: [
      { symbol: 'SW', name: 'Stroke work', unit: 'J/beat' },
      { symbol: 'P_{LV}', name: 'Left ventricular pressure', unit: 'mmHg' },
      { symbol: 'V_{LV}', name: 'Left ventricular volume', unit: 'mL' },
    ],
    assumptions: [
      'Loop area is integrated numerically along the simulated cycle.',
      'The conversion 1 mmHg·mL = 1.333 × 10⁻⁴ J is applied.',
    ],
    applicability: 'Quantifies the external work generated by the left ventricle per beat.',
    limitations: [
      'External stroke work is not the same as myocardial oxygen consumption.',
      'Loop area includes energy dissipated across the aortic valve when obstruction is present.',
    ],
    usedIn: ['Heart Lab', 'Pressure–volume loop', 'Experiments', 'Data Notebook'],
    relatedKeys: ['sv', 'afterload', 'contractility', 'map'],
    live: (_p, s) => [
      lv('strokeWork', 'SW', 'Stroke work', 'J', s.cardiac.strokeWork, 2),
      lv('esp', 'ESP', 'End-systolic pressure', 'mmHg', s.cardiac.endSystolicPressure, 1),
      lv('edp', 'EDP', 'End-diastolic pressure', 'mmHg', s.cardiac.endDiastolicPressure, 1),
    ],
    example: (_p, s) => ({
      substitution: `Simulated closed-loop area with SV = ${n(s.cardiac.strokeVolume, 1)} mL and aortic pressure ≈ ${n(s.cardiac.map, 0)} mmHg`,
      result: `SW ≈ ${n(s.cardiac.strokeWork, 2)}`,
      resultUnit: 'J/beat',
    }),
  },

  // ───────────────────────── Hemodynamics ─────────────────────────
  {
    id: 'mean-arterial-pressure',
    title: 'Time-averaged mean arterial pressure',
    category: 'Hemodynamics',
    expression: 'MAP = (1/T) ∫_{0}^{T} P_{sa}(t) dt',
    summary:
      'The model’s reported MAP is the area under the systemic arterial pressure waveform divided by the cardiac period.',
    variables: [
      { symbol: 'MAP', name: 'Mean arterial pressure', unit: 'mmHg' },
      { symbol: 'P_{sa}(t)', name: 'Instantaneous systemic arterial pressure', unit: 'mmHg' },
      { symbol: 'T', name: 'Cardiac period', unit: 's' },
    ],
    assumptions: ['Pressure is uniform in the lumped systemic arterial compartment.', 'The integral is evaluated over the last completed beat.'],
    applicability: 'Used as the primary arterial pressure load and the input to baroreflex error.',
    limitations: [
      'A single lumped pressure does not represent pulse-wave amplification or regional pressure differences.',
      'Averaging over one beat hides beat-to-beat variability.',
    ],
    usedIn: ['Cardiovascular engine', 'Overview metric', 'Hemodynamics Lab'],
    relatedKeys: ['map', 'sbp', 'dbp'],
    live: (_p, s) => [
      lv('map', 'MAP', 'Mean arterial pressure', 'mmHg', s.cardiac.map, 1),
      lv('sbp', 'SBP', 'Systolic pressure', 'mmHg', s.cardiac.sbp, 1),
      lv('dbp', 'DBP', 'Diastolic pressure', 'mmHg', s.cardiac.dbp, 1),
    ],
    example: (_p, s) => ({
      substitution: `Last beat: SBP = ${n(s.cardiac.sbp, 1)}, DBP = ${n(s.cardiac.dbp, 1)}, T = ${n(s.cardiac.beatDuration, 3)} s`,
      result: `MAP = ${n(s.cardiac.map, 1)}`,
      resultUnit: 'mmHg',
    }),
  },
  {
    id: 'map-svr-approx',
    title: 'Simplified MAP–flow relation',
    category: 'Hemodynamics',
    expression: 'MAP ≈ CO · SVR + CVP',
    summary:
      'Steady-flow approximation linking mean arterial pressure, cardiac output, systemic vascular resistance, and central venous pressure.',
    variables: [
      { symbol: 'MAP', name: 'Mean arterial pressure', unit: 'mmHg' },
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
      { symbol: 'SVR', name: 'Systemic vascular resistance', unit: 'mmHg·min/L' },
      { symbol: 'CVP', name: 'Central venous pressure', unit: 'mmHg' },
    ],
    assumptions: [
      'Steady, non-pulsatile flow through a single equivalent resistance.',
      'SVR must be in mmHg·min/L; CardioSim converts its model resistance from mmHg·s/mL by multiplying by 1000/60.',
      'Venous pressure at the downstream end is approximated by mean right atrial pressure.',
    ],
    applicability:
      'Fast estimate of the pressure generated by a given flow and resistance; compared live with the dynamic, time-averaged MAP.',
    limitations: [
      'Ignores pulsatility, arterial compliance, and wave reflections.',
      'In the dynamic model the downstream venous pressure is P_sv, not exactly CVP; small differences are expected.',
      'Assumes baroreflex and other feedbacks are already at steady state.',
    ],
    usedIn: ['Hemodynamics Lab', 'Equations inspector', 'Model validation tests'],
    relatedKeys: ['map', 'co', 'svr'],
    live: (_p, s) => [
      lv('map', 'MAP', 'Time-averaged MAP', 'mmHg', s.cardiac.map, 1),
      lv('mapApprox', 'MAP_{approx}', 'Approximation', 'mmHg', s.derived.mapApproximation, 1),
      lv('co', 'CO', 'Cardiac output', 'L/min', s.cardiac.cardiacOutput, 2),
      lv('svr', 'SVR_{model}', 'Model resistance', 'mmHg·min/L', (s.effective.systemicResistance * 1000) / 60, 1),
    ],
    example: (_p, s) => ({
      substitution: `CO = ${n(s.cardiac.cardiacOutput, 2)} L/min, R_{sys} = ${n(s.effective.systemicResistance, 2)} mmHg·s/mL = ${n((s.effective.systemicResistance * 1000) / 60, 1)} mmHg·min/L, CVP = ${n(s.cardiac.cvp, 1)} mmHg`,
      result: `MAP ≈ ${n(mapFromResistance(s.cardiac.cardiacOutput, s.effective.systemicResistance, s.cardiac.cvp), 1)} (dynamic MAP = ${n(s.cardiac.map, 1)})`,
      resultUnit: 'mmHg',
    }),
  },
  {
    id: 'systemic-vascular-resistance',
    title: 'Systemic vascular resistance',
    category: 'Hemodynamics',
    expression: 'SVR = 80 · (MAP − CVP) / CO',
    summary:
      'Calculated resistance from the simulated pressure gradient and cardiac output, reported in dyn·s·cm⁻⁵.',
    variables: [
      { symbol: 'SVR', name: 'Systemic vascular resistance', unit: 'dyn·s·cm⁻⁵' },
      { symbol: 'MAP', name: 'Mean arterial pressure', unit: 'mmHg' },
      { symbol: 'CVP', name: 'Mean right atrial pressure', unit: 'mmHg' },
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
    ],
    assumptions: [
      'The systemic bed is represented by one equivalent resistance.',
      '80 converts mmHg/(L/min) to dyn·s·cm⁻⁵.',
      'Mean right atrial pressure is used as the downstream venous pressure.',
    ],
    applicability:
      'Reports the resistance implied by the simulated pressures and flow; the model’s effective input resistance is also shown for comparison.',
    limitations: [
      'Lumped resistance cannot capture the parallel arrangement of organ beds.',
      'Calculated SVR changes transiently whenever flow or pressure has not reached steady state.',
    ],
    usedIn: ['Hemodynamics Lab', 'Equations & Models', 'Data Studio sensitivity'],
    relatedKeys: ['map', 'co', 'svr'],
    live: (_p, s) => [
      lv('svrCalc', 'SVR', 'Calculated SVR', 'dyn·s·cm⁻⁵', s.derived.svrCalculated, 0),
      lv('svrModel', 'SVR_{model}', 'Effective model resistance', 'dyn·s·cm⁻⁵', s.derived.svr, 0),
      lv('map', 'MAP', 'Mean arterial pressure', 'mmHg', s.cardiac.map, 1),
    ],
    example: (p, s) => ({
      substitution: `MAP = ${n(s.cardiac.map, 1)} mmHg, CVP = ${n(s.cardiac.cvp, 1)} mmHg, CO = ${n(s.cardiac.cardiacOutput, 2)} L/min`,
      result: `SVR = ${n(svrFromPressureFlow(s.cardiac.map, s.cardiac.cvp, s.cardiac.cardiacOutput), 0)}`,
      resultUnit: 'dyn·s·cm⁻⁵',
    }),
  },
  {
    id: 'pulmonary-vascular-resistance',
    title: 'Pulmonary vascular resistance',
    category: 'Hemodynamics',
    expression: 'PVR = 80 · (mPAP − mPVP) / CO',
    summary: 'Equivalent resistance of the pulmonary circuit, using mean pulmonary artery and pulmonary vein pressures.',
    variables: [
      { symbol: 'PVR', name: 'Pulmonary vascular resistance', unit: 'dyn·s·cm⁻⁵' },
      { symbol: 'mPAP', name: 'Mean pulmonary artery pressure', unit: 'mmHg' },
      { symbol: 'mPVP', name: 'Mean pulmonary vein pressure', unit: 'mmHg' },
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
    ],
    assumptions: ['One lumped resistance between the pulmonary artery and pulmonary vein compartments.', 'Steady-state pulmonary blood flow equals systemic flow.'],
    applicability: 'Quantifies right ventricular afterload in the coupled model.',
    limitations: [
      'A clinical pulmonary wedge pressure is not explicitly modeled; mean pulmonary vein pressure is the downstream compartment pressure.',
      'The model excludes hypoxic pulmonary vasoconstriction and gravity-dependent perfusion differences.',
    ],
    usedIn: ['Circulation', 'Hemodynamics Lab', 'Pulmonary resistance experiment'],
    relatedKeys: ['map', 'co', 'afterload'],
    live: (_p, s) => [
      lv('pvr', 'PVR', 'Calculated PVR', 'dyn·s·cm⁻⁵', s.derived.pvrCalculated, 0),
      lv('mpap', 'mPAP', 'Mean pulmonary artery pressure', 'mmHg', s.cardiac.meanPulmonaryArteryPressure, 1),
      lv('mpvp', 'mPVP', 'Mean pulmonary vein pressure', 'mmHg', s.cardiac.meanPulmonaryVeinPressure, 1),
    ],
    example: (_p, s) => ({
      substitution: `mPAP = ${n(s.cardiac.meanPulmonaryArteryPressure, 1)}, mPVP = ${n(s.cardiac.meanPulmonaryVeinPressure, 1)} mmHg, CO = ${n(s.cardiac.cardiacOutput, 2)} L/min`,
      result: `PVR = ${n(pvrFromPressureFlow(s.cardiac.meanPulmonaryArteryPressure, s.cardiac.meanPulmonaryVeinPressure, s.cardiac.cardiacOutput), 0)}`,
      resultUnit: 'dyn·s·cm⁻⁵',
    }),
  },
  {
    id: 'pulse-pressure',
    title: 'Pulse pressure',
    category: 'Hemodynamics',
    expression: 'PP = SBP − DBP',
    summary: 'The amplitude of the arterial pressure wave.',
    variables: [
      { symbol: 'PP', name: 'Pulse pressure', unit: 'mmHg' },
      { symbol: 'SBP', name: 'Systolic arterial pressure', unit: 'mmHg' },
      { symbol: 'DBP', name: 'Diastolic arterial pressure', unit: 'mmHg' },
    ],
    assumptions: ['SBP and DBP are the maximum and minimum systemic arterial pressures in the last beat.'],
    applicability: 'Used to study how arterial compliance, stroke volume, and ejection velocity shape the pressure wave.',
    limitations: ['Pulse pressure is not a direct measure of arterial stiffness; it also depends on stroke volume and wave reflection.'],
    usedIn: ['Overview metrics', 'Hemodynamics Lab', 'Arterial compliance experiment'],
    relatedKeys: ['sbp', 'dbp', 'pulsePressure', 'compliance'],
    live: (_p, s) => [
      lv('sbp', 'SBP', 'Systolic pressure', 'mmHg', s.cardiac.sbp, 1),
      lv('dbp', 'DBP', 'Diastolic pressure', 'mmHg', s.cardiac.dbp, 1),
      lv('pp', 'PP', 'Pulse pressure', 'mmHg', s.cardiac.pulsePressure, 1),
    ],
    example: (_p, s) => ({
      substitution: `SBP = ${n(s.cardiac.sbp, 1)} mmHg, DBP = ${n(s.cardiac.dbp, 1)} mmHg`,
      result: `PP = ${n(s.cardiac.pulsePressure, 1)}`,
      resultUnit: 'mmHg',
    }),
  },

  // ───────────────────────── Vascular resistance ─────────────────────────
  {
    id: 'poiseuille',
    title: 'Poiseuille resistance',
    category: 'Vascular resistance',
    expression: 'R = 8ηL / (πr^{4})',
    summary:
      'Idealized resistance of steady, laminar flow of a Newtonian fluid through a cylindrical tube.',
    variables: [
      { symbol: 'R', name: 'Hydraulic resistance', unit: 'Pa·s/m³' },
      { symbol: 'η', name: 'Dynamic viscosity', unit: 'Pa·s' },
      { symbol: 'L', name: 'Vessel length', unit: 'm' },
      { symbol: 'r', name: 'Internal vessel radius', unit: 'm' },
    ],
    assumptions: [
      'Steady, fully developed laminar flow.',
      'Newtonian fluid with constant viscosity.',
      'Rigid, straight, circular tube with no slip at the wall.',
    ],
    applicability:
      'Explains the fourth-power sensitivity of resistance to radius and the linear dependence on viscosity.',
    limitations: [
      'Blood is non-Newtonian at low shear rates and in small vessels.',
      'Pulsatile flow, branching, tapering, and elastic walls are not included.',
      'The model applies the radius⁻⁴ scaling globally to the arteriolar bed; it does not resolve individual vessel geometry.',
    ],
    usedIn: ['Vascular resistance controls', 'Hemodynamics Lab curve', 'Circulation vessel inspector'],
    relatedKeys: ['svr', 'radius', 'viscosity', 'map'],
    live: (p, s) => [
      lv('radiusFactor', 'r/r_{0}', 'Arteriolar radius factor', '× baseline', p.arteriolarRadiusFactor, 3),
      lv('viscosity', 'η/η_{0}', 'Relative blood viscosity', '× baseline', p.bloodViscosity, 2),
      lv('svr', 'SVR_{model}', 'Effective model resistance', 'dyn·s·cm⁻⁵', s.derived.svr, 0),
    ],
    example: (p, s) => ({
      substitution: `Arteriolar radius factor = ${n(p.arteriolarRadiusFactor, 3)}, so (r/r_0)^{−4} = ${n(p.arteriolarRadiusFactor ** -4, 2)}`,
      result: `Relative arteriolar resistance = ${n(p.arteriolarRadiusFactor ** -4, 2)} × baseline (with viscosity held constant)`,
      resultUnit: '× baseline',
    }),
  },
  {
    id: 'radius-scaling',
    title: 'Radius scaling of resistance',
    category: 'Vascular resistance',
    expression: 'R / R_{0} = (r_{0} / r)^{4}',
    summary:
      'Relative form of Poiseuille’s law used by the model to convert the arteriolar radius input into a resistance multiplier.',
    variables: [
      { symbol: 'R/R_{0}', name: 'Resistance relative to baseline', unit: 'dimensionless' },
      { symbol: 'r/r_{0}', name: 'Radius relative to baseline', unit: 'dimensionless' },
    ],
    assumptions: ['Viscosity and effective length are unchanged when radius changes.', 'All arterioles change radius by the same factor.'],
    applicability: 'Direct implementation of the radius slider used in Hemodynamics and Circulation.',
    limitations: [
      'A 10% radius reduction raises resistance by about 52%, so small slider moves produce large pressure changes.',
      'Baroreflex and autoregulation are modeled globally, not per vascular bed.',
    ],
    usedIn: ['Cardiovascular engine effective resistance', 'Hemodynamics Lab', 'Data Studio'],
    relatedKeys: ['svr', 'radius', 'map'],
    live: (p, s) => [
      lv('radiusFactor', 'r/r_{0}', 'Radius factor', '× baseline', p.arteriolarRadiusFactor, 3),
      lv('radiusScale', 'R/R_{0}', 'Resistance scaling', '× baseline', p.arteriolarRadiusFactor ** -4, 2),
      lv('svr', 'SVR_{model}', 'Model resistance', 'dyn·s·cm⁻⁵', s.derived.svr, 0),
    ],
    example: (p) => ({
      substitution: `r/r_0 = ${n(p.arteriolarRadiusFactor, 3)}`,
      result: `R/R_0 = (1 / ${n(p.arteriolarRadiusFactor, 3)})^{4} = ${n(p.arteriolarRadiusFactor ** -4, 2)}`,
      resultUnit: '× baseline',
    }),
  },
  {
    id: 'ohmic-flow',
    title: 'Pressure-driven flow',
    category: 'Vascular resistance',
    expression: 'Q = (P_{1} − P_{2}) / R',
    summary: 'Resistive flow between two compartments is proportional to the pressure difference.',
    variables: [
      { symbol: 'Q', name: 'Volumetric flow', unit: 'mL/s' },
      { symbol: 'P_{1} − P_{2}', name: 'Pressure difference', unit: 'mmHg' },
      { symbol: 'R', name: 'Resistance', unit: 'mmHg·s/mL' },
    ],
    assumptions: ['Instantaneous flow follows the pressure gradient without inertia.', 'Resistance is constant at a given parameter set and autonomic state.'],
    applicability: 'Used for systemic, pulmonary, and venous-return pathways in the 0D network.',
    limitations: [
      'Blood inertia is neglected, so the model does not produce pulse-wave propagation.',
      'Large-vessel flows are pulsatile in reality; the model resolves pulsatility through compliant compartments, not inertance.',
    ],
    usedIn: ['Cardiovascular engine (systemic, pulmonary, venous return)', 'Circulation'],
    relatedKeys: ['co', 'map', 'svr'],
    live: (_p, s) => [
      lv('qSys', 'Q_{sys}', 'Systemic bed flow', 'mL/s', s.flows.systemic, 1),
      lv('dPsys', 'ΔP_{sys}', 'Systemic pressure drop', 'mmHg', s.pressures.sa - s.pressures.sv, 1),
      lv('rSys', 'R_{sys}', 'Effective systemic resistance', 'dyn·s·cm⁻⁵', s.derived.svr, 0),
    ],
    example: (_p, s) => ({
      substitution: `P_{sa} = ${n(s.pressures.sa, 1)} mmHg, P_{sv} = ${n(s.pressures.sv, 1)} mmHg, Q_{sys} = ${n(s.flows.systemic, 1)} mL/s`,
      result: `Implied resistance = ${n((s.pressures.sa - s.pressures.sv) / Math.max(0.01, s.flows.systemic), 3)}`,
      resultUnit: 'mmHg·s/mL',
    }),
  },
  {
    id: 'valve-flow',
    title: 'Nonlinear valve flow',
    category: 'Vascular resistance',
    expression: 'Q_{v} = max(0, ΔP)/R_{f} − G_{rev} · max(0, −ΔP)',
    summary:
      'A pressure-gradient-driven valve: forward flow is opposed by resistance, and regurgitation adds reverse conductance down an adverse gradient.',
    variables: [
      { symbol: 'Q_{v}', name: 'Valve flow', unit: 'mL/s' },
      { symbol: 'ΔP', name: 'Upstream minus downstream pressure', unit: 'mmHg' },
      { symbol: 'R_{f}', name: 'Forward resistance', unit: 'mmHg·s/mL' },
      { symbol: 'G_{rev}', name: 'Reverse conductance from regurgitation', unit: 'mL/(s·mmHg)' },
    ],
    assumptions: [
      'Valves are memoryless; opening is inferred from flow and gradient rather than leaflet inertia.',
      'Aortic stenosis increases forward resistance: R_f = R₀ / (1 − s)³ for the aortic valve only.',
      'Regurgitation adds G_rev = 0.18 · regurgitation / R₀ across each valve.',
    ],
    applicability: 'Produces valve opening, closure, and reverse leak, and determines the pressure–volume loop shape.',
    limitations: [
      'No leaflet inertia, flutter, or dynamic opening area.',
      'Regurgitation is applied to all four valves together; lesions are not independently configurable.',
      'The cubic stenosis scaling is a calibrated teaching approximation, not an echocardiographic orifice equation.',
    ],
    usedIn: ['Cardiovascular engine', 'Electrical & valve inspector', 'Valve experiments'],
    relatedKeys: ['sv', 'ef', 'afterload', 'preload'],
    live: (_p, s) => [
      lv('qAo', 'Q_{ao}', 'Aortic valve flow', 'mL/s', s.valves.aortic.flow, 1),
      lv('gradAo', 'ΔP_{ao}', 'Aortic valve gradient', 'mmHg', s.valves.aortic.gradient, 1),
      lv('rAo', 'R_{f,ao}', 'Aortic forward resistance', 'mmHg·s/mL', s.valves.aortic.resistance, 4),
    ],
    example: (_p, s) => ({
      substitution: `ΔP_{ao} = ${n(s.valves.aortic.gradient, 1)} mmHg, R_{f,ao} = ${n(s.valves.aortic.resistance, 4)} mmHg·s/mL`,
      result: `Computed forward flow component ≈ ${n(Math.max(0, s.valves.aortic.gradient) / Math.max(1e-6, s.valves.aortic.resistance), 0)}`,
      resultUnit: 'mL/s',
    }),
  },

  // ───────────────────────── Arterial compliance ─────────────────────────
  {
    id: 'compliance-definition',
    title: 'Compartment compliance',
    category: 'Arterial compliance',
    expression: 'C = dV/dP   →   P = (V − V_{0}) / C',
    summary:
      'A compliant compartment stores a volume change as a pressure change. CardioSim linearizes each vascular compartment around an unstressed volume.',
    variables: [
      { symbol: 'C', name: 'Compliance', unit: 'mL/mmHg' },
      { symbol: 'V', name: 'Compartment volume', unit: 'mL' },
      { symbol: 'P', name: 'Compartment pressure', unit: 'mmHg' },
      { symbol: 'V_{0}', name: 'Unstressed volume', unit: 'mL' },
    ],
    assumptions: ['Linear pressure–volume relation above unstressed volume.', 'Pressure is uniform inside each compartment.', 'Volumes cannot drive pressure below zero.'],
    applicability: 'Arterial compliance input C_art; fixed compliance values for systemic veins, pulmonary arteries, and pulmonary veins.',
    limitations: [
      'Real arteries stiffen nonlinearly at high pressure.',
      'Venous compliance is much larger than arterial compliance (80 vs 1.8 mL/mmHg at baseline in this model).',
    ],
    usedIn: ['Cardiovascular engine vascular compartments', 'Circulation vessel inspector'],
    relatedKeys: ['compliance', 'pulsePressure', 'sbp', 'dbp'],
    live: (p, s) => [
      lv('cArt', 'C_{art}', 'Arterial compliance', 'mL/mmHg', p.arterialCompliance, 2),
      lv('vSa', 'V_{sa}', 'Systemic arterial volume', 'mL', s.volumes.sa, 1),
      lv('pSa', 'P_{sa}', 'Systemic arterial pressure', 'mmHg', s.pressures.sa, 1),
    ],
    example: (_p, s) => ({
      substitution: `V_{sa} = ${n(s.volumes.sa, 1)} mL, V_0 = 620 mL, C = ${n(s.effective.arterialCompliance, 2)} mL/mmHg`,
      result: `P_{sa} = ${n((s.volumes.sa - 620) / s.effective.arterialCompliance, 1)}`,
      resultUnit: 'mmHg',
    }),
  },
  {
    id: 'windkessel',
    title: 'Two-element Windkessel',
    category: 'Arterial compliance',
    expression: 'C · dP/dt = Q_{in} − (P − CVP) / R',
    summary:
      'During systole the compliant arteries store part of the stroke volume; during diastole they recoil and sustain flow through the peripheral resistance.',
    variables: [
      { symbol: 'C', name: 'Arterial compliance', unit: 'mL/mmHg' },
      { symbol: 'P', name: 'Arterial pressure', unit: 'mmHg' },
      { symbol: 'Q_{in}', name: 'Inflow to the arterial compartment', unit: 'mL/s' },
      { symbol: 'R', name: 'Downstream resistance', unit: 'mmHg·s/mL' },
      { symbol: 'CVP', name: 'Downstream venous pressure', unit: 'mmHg' },
    ],
    assumptions: [
      'The full model uses the systemic arterial compartment with inflow Q_ao and outflow Q_sys through R_sys.',
      'The full model’s downstream pressure is the systemic venous compartment pressure P_sv, not exactly CVP; P_sv ≈ CVP at steady state.',
      'Inertance and wave travel time are omitted.',
    ],
    applicability: 'Generates dynamic systolic and diastolic arterial pressures and the pulse pressure response to compliance.',
    limitations: [
      'A two-element Windkessel cannot reproduce wave reflections; a three- or four-element model would be needed.',
      'Mean pressure is less sensitive to compliance than pulse pressure because flow and baroreflex adjust.',
    ],
    usedIn: ['Cardiovascular engine arterial compartment', 'Hemodynamics Lab', 'Arterial compliance experiment'],
    relatedKeys: ['compliance', 'sbp', 'dbp', 'pulsePressure', 'co'],
    live: (_p, s) => [
      lv('qAo', 'Q_{in}', 'Aortic valve inflow', 'mL/s', s.flows.aortic, 1),
      lv('qSys', 'Q_{out}', 'Systemic outflow', 'mL/s', s.flows.systemic, 1),
      lv('cArt', 'C_{art}', 'Arterial compliance', 'mL/mmHg', s.effective.arterialCompliance, 2),
      lv('rSys', 'R_{sys}', 'Systemic resistance', 'mmHg·s/mL', s.effective.systemicResistance, 3),
    ],
    example: (_p, s) => ({
      substitution: `Q_{in} = ${n(s.flows.aortic, 1)} mL/s, Q_{out} = ${n(s.flows.systemic, 1)} mL/s, C = ${n(s.effective.arterialCompliance, 2)} mL/mmHg`,
      result: `dP_{sa}/dt = (Q_{in} − Q_{out}) / C = ${n((s.flows.aortic - s.flows.systemic) / s.effective.arterialCompliance, 1)}`,
      resultUnit: 'mmHg/s',
    }),
  },
  {
    id: 'volume-conservation',
    title: 'Conservation of blood volume',
    category: 'Arterial compliance',
    expression: 'dV_{i}/dt = ΣQ_{in,i} − ΣQ_{out,i},    Σ_{i} V_{i} = V_{total}',
    summary:
      'Each compartment gains inflow and loses outflow. Because every internal flow appears once as an inflow and once as an outflow, total circulating volume is conserved.',
    variables: [
      { symbol: 'V_{i}', name: 'Volume of compartment i', unit: 'mL' },
      { symbol: 'Q_{in,i}', name: 'Flows entering compartment i', unit: 'mL/s' },
      { symbol: 'Q_{out,i}', name: 'Flows leaving compartment i', unit: 'mL/s' },
      { symbol: 'V_{total}', name: 'Total blood volume', unit: 'mL' },
    ],
    assumptions: ['The eight compartments are closed to the outside; no capillary filtration or lymph return is modeled.', 'Changing blood volume adds or removes volume in the venous reservoir.'],
    applicability: 'The solver validates conservation after every step. The health badge reports the current error.',
    limitations: [
      'Microcirculation fluid exchange is outside the model.',
      'Volume is conserved numerically but not necessarily distributed as it would be in a real patient.',
    ],
    usedIn: ['Cardiovascular engine', 'Model health indicator', 'Validation tests'],
    relatedKeys: ['preload', 'sv', 'co', 'map'],
    live: (_p, s) => [
      lv('totalVol', 'V_{total}', 'Conserved total volume', 'mL', s.health.totalVolume, 2),
      lv('volumeError', '|ΔV|', 'Conservation error', 'mL', s.health.conservationError, 6),
    ],
    example: (_p, s) => ({
      substitution: `ΣV_{i} = ${n(s.health.totalVolume, 2)} mL, target = ${n(s.parameters.bloodVolume, 0)} mL`,
      result: `Conservation error = ${s.health.conservationError.toExponential(2)}`,
      resultUnit: 'mL',
    }),
  },

  // ───────────────────────── Electrical activity ─────────────────────────
  {
    id: 'ecg-synthesis',
    title: 'Synthetic ECG wave sum',
    category: 'Electrical activity',
    expression: 'V_{ECG}(t) = A · Σ_{j} a_{j} exp[−(t − t_{j})^{2} / (2σ_{j}^{2})] + ε(t)',
    summary:
      'The educational ECG generator sums Gaussian P, Q, R, S, and T waves with adjustable amplitudes, timing, and deterministic noise.',
    variables: [
      { symbol: 'V_{ECG}(t)', name: 'Synthetic ECG potential', unit: 'mV' },
      { symbol: 'A', name: 'ECG amplitude scale', unit: 'dimensionless' },
      { symbol: 'a_{j}', name: 'Nominal wave amplitude', unit: 'mV' },
      { symbol: 't_{j}', name: 'Wave center time', unit: 's' },
      { symbol: 'σ_{j}', name: 'Wave width', unit: 's' },
      { symbol: 'ε(t)', name: 'Deterministic noise term', unit: 'mV' },
    ],
    assumptions: [
      'One synthesised lead is shown; no 12-lead vector or torso conduction model is included.',
      'Wave timing is tied to the simulation clock: QRS coincides with ventricular activation onset; the P wave leads it by the rate-adjusted PR interval.',
      'The T-wave center follows QRS by max(0.15 s, QT − 0.10 s).',
    ],
    applicability: 'Demonstrates P–QRS–T morphology, rate changes, and timing intervals.',
    limitations: [
      'The waveform is synthetic and must never be used to diagnose, rule out, or classify a cardiac condition.',
      'It does not simulate arrhythmias, conduction block, ischemia, or electrolyte abnormalities.',
      'A synthetic ECG is not a recorded ECG dataset.',
    ],
    usedIn: ['Electrical Activity Lab', 'Overview ECG strip', 'Experiments'],
    relatedKeys: ['hr', 'electrical'],
    live: (p, s) => [
      lv('ecg', 'V_{ECG}', 'Current synthetic ECG', 'mV', s.ecg.value, 3),
      lv('ecgAmp', 'A', 'Amplitude scale', '', p.ecgAmplitude, 2),
      lv('pr', 'PR', 'Rate-adjusted PR interval', 's', Math.max(0.07, Math.min(0.3, p.prInterval * Math.min(1.12, Math.max(0.72, (0.833 / s.ecg.period) ** 0.35)))), 3),
      lv('qt', 'QT', 'QT interval', 's', p.qtInterval, 3),
    ],
    example: (p, s) => ({
      substitution: `A = ${n(p.ecgAmplitude, 2)}, QRS at φ = ${n(s.ecg.qrsTime / s.ecg.period, 3)}, current synthetic voltage = ${n(s.ecg.value, 3)} mV`,
      result: `Instantaneous synthetic ECG = ${n(s.ecg.value, 3)}`,
      resultUnit: 'mV',
    }),
  },
  {
    id: 'ecg-rate-sync',
    title: 'ECG–mechanical clock synchronization',
    category: 'Electrical activity',
    expression: 'T = 60 / HR_{eff},    t_{QRS} = φ_{start} · T',
    summary:
      'The ECG and mechanical contraction use the same beat period and cycle phase. The QRS is placed at the onset of ventricular activation.',
    variables: [
      { symbol: 'T', name: 'Cardiac period', unit: 's' },
      { symbol: 'HR_{eff}', name: 'Effective heart rate', unit: 'bpm' },
      { symbol: 'φ_{start}', name: 'Ventricular activation onset fraction', unit: 'dimensionless' },
      { symbol: 't_{QRS}', name: 'Time of the QRS complex', unit: 's' },
    ],
    assumptions: ['Every beat has the same period within one cycle; beat-to-beat period changes are tracked at cycle boundaries.', 'Ventricular activation begins at cycle fraction 0.06.'],
    applicability: 'Keeps the ECG viewer, heart animation, and cardiac phase display on one timeline.',
    limitations: ['The ECG module is independent of the pressure equations; only timing and rate are shared.', 'Real electromechanical delay is represented by a fixed phase relationship, not a cellular model.'],
    usedIn: ['Cardiovascular engine timing', 'Electrical Activity Lab', 'Heart Lab sync'],
    relatedKeys: ['hr', 'electrical'],
    live: (_p, s) => [
      lv('period', 'T', 'Period', 's', s.ecg.period, 3),
      lv('effHr', 'HR_{eff}', 'Effective heart rate', 'bpm', s.effective.heartRate, 1),
      lv('qrs', 't_{QRS}', 'QRS time in cycle', 's', s.ecg.qrsTime, 3),
    ],
    example: (_p, s) => ({
      substitution: `HR_{eff} = ${n(s.effective.heartRate, 1)} bpm, φ_{start} = 0.06`,
      result: `T = ${n(s.ecg.period, 3)} s, t_{QRS} = ${n(s.ecg.qrsTime, 3)} s`,
      resultUnit: 's',
    }),
  },

  // ───────────────────────── Oxygen transport ─────────────────────────
  {
    id: 'hill-saturation',
    title: 'Oxygen–hemoglobin dissociation (Hill form)',
    category: 'Oxygen transport',
    expression: 'S_{a}O_{2} = P_{a}O_{2}^{n} / (P_{a}O_{2}^{n} + P_{50}^{n}),   n = 2.7',
    summary:
      'Relates arterial oxygen tension to hemoglobin saturation with a Hill coefficient of 2.7 and a P₅₀ shifted by pH, temperature, CO₂, and 2,3-BPG.',
    variables: [
      { symbol: 'S_{a}O_{2}', name: 'Arterial oxygen saturation', unit: 'fraction' },
      { symbol: 'P_{a}O_{2}', name: 'Arterial oxygen tension', unit: 'mmHg' },
      { symbol: 'P_{50}', name: 'Tension at 50% saturation', unit: 'mmHg' },
      { symbol: 'n', name: 'Hill coefficient', unit: 'dimensionless' },
    ],
    assumptions: ['Adult hemoglobin only; no fetal hemoglobin or carboxyhemoglobin.', 'Hill coefficient is fixed at 2.7.', 'The curve shifts only through P₅₀; its shape is unchanged.'],
    applicability: 'Derives SaO₂ for oxygen content, delivery, and the dissociation curve viewer.',
    limitations: [
      'An educational approximation, not a blood-gas analyzer.',
      'Does not model methemoglobin, carboxyhemoglobin, or sickle-cell effects on the curve.',
    ],
    usedIn: ['Oxygen & Transport Lab', 'Oxygen experiments', 'Overview DO₂'],
    relatedKeys: ['oxygen'],
    live: (p, s) => [
      lv('pao2', 'P_{a}O_{2}', 'Arterial oxygen tension', 'mmHg', p.paO2, 1),
      lv('p50', 'P_{50}', 'Shifted P₅₀', 'mmHg', s.oxygen.p50, 1),
      lv('sao2', 'S_{a}O_{2}', 'Arterial oxygen saturation', '%', s.oxygen.saO2 * 100, 1),
    ],
    example: (_p, s) => ({
      substitution: `P_{a}O_{2} = ${n(s.oxygen.paO2, 0)} mmHg, P_{50} = ${n(s.oxygen.p50, 1)} mmHg, n = 2.7`,
      result: `S_{a}O_{2} = ${n(s.oxygen.saO2 * 100, 1)}%`,
      resultUnit: '%',
    }),
  },
  {
    id: 'p50-shift',
    title: 'P₅₀ shift with pH, temperature, CO₂, and 2,3-BPG',
    category: 'Oxygen transport',
    expression: 'log_{10}(P_{50}/26.6) = 0.48(7.4 − pH) + 0.024(T − 37) + 0.002(P_{a}CO_{2} − 40) + 0.30 log_{10}(BPG/4.7)',
    summary:
      'Right and left shifts of the dissociation curve: acidosis, warmth, hypercapnia, and higher 2,3-BPG raise P₅₀ so hemoglobin releases oxygen more readily.',
    variables: [
      { symbol: 'P_{50}', name: 'Half-saturation oxygen tension', unit: 'mmHg' },
      { symbol: 'pH', name: 'Arterial pH', unit: 'pH units' },
      { symbol: 'T', name: 'Body temperature', unit: '°C' },
      { symbol: 'P_{a}CO_{2}', name: 'Arterial carbon dioxide tension', unit: 'mmHg' },
      { symbol: 'BPG', name: '2,3-bisphosphoglycerate concentration', unit: 'mmol/L' },
    ],
    assumptions: ['Linear additivity in log₁₀(P₅₀) around a normal P₅₀ of 26.6 mmHg at pH 7.4, 37 °C, PaCO₂ 40 mmHg, and 2,3-BPG 4.7 mmol/L.', 'Coefficients are teaching approximations, not a clinical nomogram.'],
    applicability: 'Explains how local tissue conditions and stored-blood changes affect oxygen unloading.',
    limitations: [
      'The coefficients are simplified and not fitted to a specific reference dataset.',
      'No fetal hemoglobin or acclimatization change in 2,3-BPG over time is modeled automatically; BPG is a manual input.',
    ],
    usedIn: ['Oxygen & Transport Lab', 'Dissociation curve graph', 'Data Studio'],
    relatedKeys: ['oxygen'],
    live: (p, s) => [
      lv('p50', 'P_{50}', 'Shifted P₅₀', 'mmHg', s.oxygen.p50, 1),
      lv('ph', 'pH', 'Arterial pH', '', p.ph, 2),
      lv('temp', 'T', 'Temperature', '°C', p.temperature, 1),
      lv('dpg', 'BPG', '2,3-BPG', 'mmol/L', p.dpg, 1),
    ],
    example: (p) => ({
      substitution: `pH = ${n(p.ph, 2)}, T = ${n(p.temperature, 1)} °C, P_{a}CO_{2} = ${n(p.paCO2, 0)} mmHg, BPG = ${n(p.dpg, 1)} mmol/L`,
      result: `P_{50} = ${n(oxygenP50(p), 1)}`,
      resultUnit: 'mmHg',
    }),
  },
  {
    id: 'arterial-oxygen-content',
    title: 'Arterial oxygen content',
    category: 'Oxygen transport',
    expression: 'C_{a}O_{2} = 1.34 · Hb · S_{a}O_{2} + 0.003 · P_{a}O_{2}',
    summary: 'Oxygen carried per decilitre of arterial blood: hemoglobin-bound oxygen plus dissolved oxygen.',
    variables: [
      { symbol: 'C_{a}O_{2}', name: 'Arterial oxygen content', unit: 'mL O₂/dL blood' },
      { symbol: 'Hb', name: 'Hemoglobin concentration', unit: 'g/dL' },
      { symbol: 'S_{a}O_{2}', name: 'Arterial oxygen saturation', unit: 'fraction' },
      { symbol: 'P_{a}O_{2}', name: 'Arterial oxygen tension', unit: 'mmHg' },
    ],
    assumptions: ['Hüfner’s constant is 1.34 mL O₂ per gram of hemoglobin.', 'Dissolved oxygen solubility is 0.003 mL O₂ per dL per mmHg.', 'SaO₂ is a fraction between 0 and 1.'],
    applicability: 'Core of arterial oxygen delivery calculations.',
    limitations: [
      'Assumes normal hemoglobin species; abnormal hemoglobins are not modeled.',
      'The 1.34 constant is a standard approximation; reference values near 1.39 exist for pure hemoglobin.',
    ],
    usedIn: ['Oxygen & Transport Lab', 'Experiments', 'Data Studio'],
    relatedKeys: ['oxygen'],
    live: (p, s) => [
      lv('hb', 'Hb', 'Hemoglobin', 'g/dL', p.hemoglobin, 1),
      lv('sao2', 'S_{a}O_{2}', 'Arterial saturation', '%', s.oxygen.saO2 * 100, 1),
      lv('cao2', 'C_{a}O_{2}', 'Arterial oxygen content', 'mL O₂/dL', s.oxygen.caO2, 2),
    ],
    example: (p, s) => {
      const c = oxygenContent(p.hemoglobin, s.oxygen.saO2, p.paO2);
      return {
        substitution: `1.34 × ${n(p.hemoglobin, 1)} × ${n(s.oxygen.saO2, 3)} + 0.003 × ${n(p.paO2, 0)}`,
        result: `${n(c.bound, 1)} + ${n(c.dissolved, 2)} = ${n(c.total, 2)}`,
        resultUnit: 'mL O₂/dL blood',
      };
    },
  },
  {
    id: 'oxygen-delivery',
    title: 'Systemic oxygen delivery',
    category: 'Oxygen transport',
    expression: 'DO_{2} = CO · C_{a}O_{2} · 10',
    summary: 'The volume of oxygen delivered to the systemic circulation per minute.',
    variables: [
      { symbol: 'DO_{2}', name: 'Oxygen delivery', unit: 'mL O₂/min' },
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
      { symbol: 'C_{a}O_{2}', name: 'Arterial oxygen content', unit: 'mL O₂/dL' },
    ],
    assumptions: ['CO is in L/min and CaO₂ is in mL/dL; multiplying by 10 converts litres to decilitres.', 'Uses the same cardiac output as the mechanical engine.'],
    applicability: 'Links circulatory mechanics to oxygen transport. A fall in either CO or CaO₂ lowers DO₂.',
    limitations: ['Global delivery does not show regional or microcirculatory distribution of oxygen.', 'Not a measure of oxygen utilization or tissue oxygenation.'],
    usedIn: ['Oxygen & Transport Lab', 'Overview expanded metric', 'Experiments', 'Data Studio'],
    relatedKeys: ['co', 'oxygen'],
    live: (_p, s) => [
      lv('co', 'CO', 'Cardiac output', 'L/min', s.cardiac.cardiacOutput, 2),
      lv('cao2', 'C_{a}O_{2}', 'Arterial oxygen content', 'mL O₂/dL', s.oxygen.caO2, 2),
      lv('do2', 'DO_{2}', 'Oxygen delivery', 'mL O₂/min', s.oxygen.do2, 0),
    ],
    example: (_p, s) => ({
      substitution: `CO = ${n(s.cardiac.cardiacOutput, 2)} L/min, C_{a}O_{2} = ${n(s.oxygen.caO2, 2)} mL O₂/dL`,
      result: `DO_{2} = ${n(s.oxygen.do2, 0)}`,
      resultUnit: 'mL O₂/min',
    }),
  },
  {
    id: 'fick-venous',
    title: 'Fick principle for mixed venous content',
    category: 'Oxygen transport',
    expression: 'C_{v}O_{2} = C_{a}O_{2} − VO_{2} / (CO · 10)',
    summary:
      'Rearranged Fick equation: tissues remove a demanded amount of oxygen from the blood, lowering mixed venous oxygen content.',
    variables: [
      { symbol: 'C_{v}O_{2}', name: 'Mixed venous oxygen content', unit: 'mL O₂/dL' },
      { symbol: 'C_{a}O_{2}', name: 'Arterial oxygen content', unit: 'mL O₂/dL' },
      { symbol: 'VO_{2}', name: 'Oxygen consumption', unit: 'mL O₂/min' },
      { symbol: 'CO', name: 'Cardiac output', unit: 'L/min' },
    ],
    assumptions: ['Whole-body oxygen demand VO₂ is an input parameter.', 'The same factor 10 converts L/min to dL/min.', 'CvO₂ is bounded below at 0.15 mL/dL to keep model outputs finite.'],
    applicability: 'Derives mixed venous content and SvO₂, which fall when delivery falls or demand rises.',
    limitations: [
      'A global Fick balance cannot describe regional venous saturations or shunt.',
      'The lower clamp is a numerical guard, not a physiological floor.',
    ],
    usedIn: ['Oxygen & Transport Lab', 'Oxygen extraction display'],
    relatedKeys: ['co', 'oxygen'],
    live: (_p, s) => [
      lv('cao2', 'C_{a}O_{2}', 'Arterial oxygen content', 'mL O₂/dL', s.oxygen.caO2, 2),
      lv('cvo2', 'C_{v}O_{2}', 'Venous oxygen content', 'mL O₂/dL', s.oxygen.cvO2, 2),
      lv('svo2', 'S_{v}O_{2}', 'Mixed venous saturation', '%', s.oxygen.svO2 * 100, 1),
    ],
    example: (p, s) => ({
      substitution: `C_{a}O_{2} = ${n(s.oxygen.caO2, 2)}, VO_{2} = ${n(p.oxygenConsumption, 0)} mL/min, CO = ${n(s.cardiac.cardiacOutput, 2)} L/min`,
      result: `C_{v}O_{2} = ${n(s.oxygen.cvO2, 2)}`,
      resultUnit: 'mL O₂/dL',
    }),
  },
  {
    id: 'oxygen-extraction',
    title: 'Oxygen extraction ratio',
    category: 'Oxygen transport',
    expression: 'OER = (C_{a}O_{2} − C_{v}O_{2}) / C_{a}O_{2} = VO_{2} / DO_{2}',
    summary: 'The fraction of delivered oxygen removed by the tissues.',
    variables: [
      { symbol: 'OER', name: 'Oxygen extraction ratio', unit: 'fraction' },
      { symbol: 'C_{a}O_{2}, C_{v}O_{2}', name: 'Arterial and mixed venous oxygen content', unit: 'mL O₂/dL' },
      { symbol: 'VO_{2}', name: 'Oxygen consumption', unit: 'mL O₂/min' },
      { symbol: 'DO_{2}', name: 'Oxygen delivery', unit: 'mL O₂/min' },
    ],
    assumptions: ['Steady oxygen uptake with no intrapulmonary shunt or anomalous blood flow.', 'The Fick-derived CvO₂ is used in the content difference.'],
    applicability: 'Shows how tissues increase extraction when DO₂ falls, until a high-extraction warning is triggered.',
    limitations: ['Extraction ratio alone does not prove tissue hypoxia or anaerobic metabolism.', 'The model caps CvO₂ at a lower bound, so extreme demand states saturate the OER guard.'],
    usedIn: ['Oxygen & Transport Lab', 'Model warnings', 'Experiments'],
    relatedKeys: ['co', 'oxygen'],
    live: (_p, s) => [
      lv('cao2', 'C_{a}O_{2}', 'Arterial content', 'mL O₂/dL', s.oxygen.caO2, 2),
      lv('cvo2', 'C_{v}O_{2}', 'Venous content', 'mL O₂/dL', s.oxygen.cvO2, 2),
      lv('oer', 'OER', 'Oxygen extraction ratio', '%', s.oxygen.oer * 100, 1),
    ],
    example: (_p, s) => ({
      substitution: `C_{a}O_{2} = ${n(s.oxygen.caO2, 2)}, C_{v}O_{2} = ${n(s.oxygen.cvO2, 2)} mL O₂/dL`,
      result: `OER = ${n(s.oxygen.oer * 100, 1)}%  (VO_{2}/DO_{2} = ${n((s.oxygen.vo2 / Math.max(1, s.oxygen.do2)) * 100, 1)}%)`,
      resultUnit: '%',
    }),
  },

  // ───────────────────────── Autonomic regulation ─────────────────────────
  {
    id: 'baroreflex-error',
    title: 'Baroreflex error signal',
    category: 'Autonomic regulation',
    expression: 'e = (P_{f} − P_{set}) / P_{set}',
    summary:
      'Relative difference between filtered arterial pressure and the baroreflex setpoint. Positive error means pressure is above target.',
    variables: [
      { symbol: 'e', name: 'Relative baroreflex error', unit: 'dimensionless' },
      { symbol: 'P_{f}', name: 'Low-pass filtered arterial pressure', unit: 'mmHg' },
      { symbol: 'P_{set}', name: 'Baroreflex setpoint', unit: 'mmHg' },
    ],
    assumptions: ['Error is clamped to ±35% to prevent extreme autonomic drives.', 'Feedback is active only in Level 2 coupled fidelity and only when baroreflex is enabled.'],
    applicability: 'Drives reflex changes in sympathetic and parasympathetic tone.',
    limitations: ['A single setpoint and gain cannot capture afferent firing thresholds, resetting, or cardiopulmonary reflexes.'],
    usedIn: ['Autonomic regulation layer', 'Autonomic Control Lab', 'Model inspector'],
    relatedKeys: ['map', 'hr'],
    live: (p, s) => [
      lv('pFiltered', 'P_{f}', 'Filtered arterial pressure', 'mmHg', s.autonomic.baroreflexSignal, 1),
      lv('setpoint', 'P_{set}', 'Setpoint', 'mmHg', p.baroreflexSetpoint, 1),
      lv('error', 'e', 'Baroreflex error', '', s.autonomic.baroreflexError, 3),
    ],
    example: (p, s) => ({
      substitution: `P_{f} = ${n(s.autonomic.baroreflexSignal, 1)} mmHg, P_{set} = ${n(p.baroreflexSetpoint, 1)} mmHg`,
      result: `e = ${n(s.autonomic.baroreflexError, 3)} (${s.autonomic.baroreflexActive ? 'feedback active' : 'feedback inactive or lumped'})`,
      resultUnit: 'dimensionless',
    }),
  },
  {
    id: 'baroreflex-lowpass',
    title: 'Baroreceptor low-pass response',
    category: 'Autonomic regulation',
    expression: 'τ · dP_{f}/dt = P_{sa}(t) − P_{f},    τ = 2.5 s',
    summary: 'The baroreflex responds to a slowly varying representation of arterial pressure rather than each systolic peak.',
    variables: [
      { symbol: 'P_{f}', name: 'Filtered arterial pressure', unit: 'mmHg' },
      { symbol: 'P_{sa}(t)', name: 'Instantaneous arterial pressure', unit: 'mmHg' },
      { symbol: 'τ', name: 'Baroreflex time constant', unit: 's' },
    ],
    assumptions: ['One first-order low-pass filter with τ = 2.5 s.', 'The filter is integrated as a ninth state in the RK4 solver.'],
    applicability: 'Prevents the reflex from chasing every heartbeat and gives a multi-second settling time.',
    limitations: ['Real baroreceptor dynamics are frequency-dependent and non-linear.', 'Resetting in sustained hypertension is not modeled.'],
    usedIn: ['Cardiovascular engine state vector', 'Autonomic Control Lab'],
    relatedKeys: ['map', 'hr'],
    live: (_p, s) => [
      lv('pFiltered', 'P_{f}', 'Filtered pressure', 'mmHg', s.autonomic.baroreflexSignal, 1),
      lv('pSa', 'P_{sa}', 'Instantaneous pressure', 'mmHg', s.pressures.sa, 1),
      lv('tau', 'τ', 'Time constant', 's', 2.5, 1),
    ],
    example: (_p, s) => ({
      substitution: `P_{sa} = ${n(s.pressures.sa, 1)} mmHg, P_{f} = ${n(s.autonomic.baroreflexSignal, 1)} mmHg, τ = 2.5 s`,
      result: `dP_{f}/dt = ${n((s.pressures.sa - s.autonomic.baroreflexSignal) / 2.5, 2)}`,
      resultUnit: 'mmHg/s',
    }),
  },
  {
    id: 'autonomic-heart-rate',
    title: 'Autonomic heart-rate modulation',
    category: 'Autonomic regulation',
    expression: 'HR_{eff} = HR_{int} · clamp[1 + 0.70(S_{eff} − 0.25) − 0.38(P_{eff} − 0.25)]',
    summary:
      'Sympathetic drive raises and parasympathetic drive lowers the intrinsic heart rate. Tones of 0.25 are neutral by construction.',
    variables: [
      { symbol: 'HR_{eff}', name: 'Effective heart rate', unit: 'bpm' },
      { symbol: 'HR_{int}', name: 'Intrinsic heart-rate input', unit: 'bpm' },
      { symbol: 'S_{eff}', name: 'Effective sympathetic drive', unit: '0–1' },
      { symbol: 'P_{eff}', name: 'Effective parasympathetic drive', unit: '0–1' },
    ],
    assumptions: [
      'The heart-rate factor is clamped between 0.36 and 1.85; effective heart rate is clamped to 30–210 bpm.',
      'Sympathetic and parasympathetic effects are algebraically additive in this educational model.',
      'Sympathetic tone also raises contractility (1 + 0.55 ΔS), resistance (1 + 0.65 ΔS), and venous tone (venousTone + 0.35 ΔS).',
    ],
    applicability: 'Allows heart rate to respond to baroreflex and manual autonomic inputs while remaining one shared state.',
    limitations: [
      'Parasympathetic effects on contractility are omitted, and atrioventricular conduction time is not slowed by vagal tone.',
      'Real autonomic control has saturation, hysteresis, and respiratory modulation.',
    ],
    usedIn: ['Cardiovascular engine autonomic layer', 'Autonomic Control Lab', 'Exercise experiment'],
    relatedKeys: ['hr', 'co'],
    live: (p, s) => [
      lv('hrInt', 'HR_{int}', 'Intrinsic heart rate', 'bpm', p.heartRate, 0),
      lv('sym', 'S_{eff}', 'Effective sympathetic drive', '', s.autonomic.effectiveSympathetic, 3),
      lv('para', 'P_{eff}', 'Effective parasympathetic drive', '', s.autonomic.effectiveParasympathetic, 3),
      lv('hrFactor', 'factor', 'Chronotropic factor', '', s.autonomic.heartRateFactor, 3),
      lv('hrEff', 'HR_{eff}', 'Effective heart rate', 'bpm', s.effective.heartRate, 1),
    ],
    example: (p, s) => ({
      substitution: `HR_{int} = ${n(p.heartRate, 0)} bpm, S_{eff} = ${n(s.autonomic.effectiveSympathetic, 3)}, P_{eff} = ${n(s.autonomic.effectiveParasympathetic, 3)}, factor = ${n(s.autonomic.heartRateFactor, 3)}`,
      result: `HR_{eff} = ${n(s.effective.heartRate, 1)}`,
      resultUnit: 'bpm',
    }),
  },

  // ───────────────────────── Numerical methods ─────────────────────────
  {
    id: 'runge-kutta-4',
    title: 'Classical fourth-order Runge–Kutta step',
    category: 'Numerical methods',
    expression: 'y_{k+1} = y_{k} + (h/6)(k_{1} + 2k_{2} + 2k_{3} + k_{4})',
    summary:
      'The 9-state ODE system (eight compartment volumes plus filtered baroreflex pressure) is advanced with fixed-step RK4.',
    variables: [
      { symbol: 'y', name: 'State vector: V_ra, V_rv, V_la, V_lv, V_sa, V_sv, V_pa, V_pv, P_f', unit: 'mL or mmHg' },
      { symbol: 'h', name: 'Integration step', unit: 's' },
      { symbol: 'k_{1..4}', name: 'Stage derivatives', unit: 'state units per second' },
    ],
    assumptions: [
      'Fixed step h = 1, 2, or 4 ms; default 2 ms. Sampling is 4 ms, so h divides the sample interval.',
      'Valve flow is memoryless and evaluated inside each RK4 stage.',
      'Every accepted state is validated for finiteness, non-negative volumes, pressure bounds, and volume conservation. A failed step is retried with half steps.',
    ],
    applicability: 'Time integration of all dynamic cardiovascular and baroreflex states.',
    limitations: [
      'Fixed-step RK4 is not adaptive; very stiff parameter combinations could require smaller steps.',
      'Non-smooth valve switching reduces formal fourth-order accuracy at opening and closing events.',
      'Error is not estimated per step, so no formal tolerance guarantee is reported.',
    ],
    usedIn: ['Cardiovascular engine integration', 'Model health panel', 'Settings'],
    relatedKeys: ['co', 'map'],
    live: (_p, s) => [
      lv('h', 'h', 'Integration step', 'ms', s.health.integrationStep * 1000, 1),
      lv('steps', 'N', 'Accepted steps', '', s.health.stepCount, 0),
      lv('rejected', 'N_{rej}', 'Rejected steps', '', s.health.rejectedSteps, 0),
      lv('sample', 'Δt_{sample}', 'Sample interval', 'ms', s.health.sampleInterval * 1000, 1),
    ],
    example: (_p, s) => ({
      substitution: `h = ${n(s.health.integrationStep * 1000, 1)} ms, solver = ${s.health.solver}`,
      result: `Error per step is O(h^{5}); ${s.health.rejectedSteps} rejected step(s), conservation error ${s.health.conservationError.toExponential(2)} mL`,
      resultUnit: '',
    }),
  },
  {
    id: 'central-difference',
    title: 'Local sensitivity by finite difference',
    category: 'Numerical methods',
    expression: 'S_{x} = ∂Y/∂X ≈ [Y(X + ΔX) − Y(X − ΔX)] / (2ΔX)',
    summary:
      'Data Studio estimates how a steady-state output responds to a small change in one input, holding all other parameters fixed.',
    variables: [
      { symbol: 'S_{x}', name: 'Local sensitivity', unit: 'output unit per input unit' },
      { symbol: 'Y', name: 'Selected steady-state output', unit: 'varies' },
      { symbol: 'X', name: 'Selected input parameter', unit: 'varies' },
      { symbol: 'ΔX', name: 'Perturbation size', unit: 'input units' },
    ],
    assumptions: [
      'Perturbation is max(parameter step, 4% of current value) for single sensitivities, or 3% for rankings. Both probe points stay inside parameter bounds, so the step becomes one-sided at a bound.',
      'Each perturbed configuration is warmed up for 10 simulated seconds before measurement.',
      'Other parameters and the fidelity level stay fixed.',
    ],
    applicability: 'Ranks which model inputs most strongly influence a chosen output and produces dimensionless elasticities.',
    limitations: [
      'Finite differences can be affected by solver noise, threshold events, and parameter bounds.',
      'Sensitivity is local; a large change may produce a different response.',
      'Correlation and regression on sweep data describe model behavior, not clinical risk.',
    ],
    usedIn: ['Data Studio sensitivity analysis', 'Parameter sweeps'],
    relatedKeys: ['hr', 'co', 'map', 'sv'],
    live: (_p, s) => [
      lv('sample', 'Δt_{sample}', 'Sample interval', 'ms', s.health.sampleInterval * 1000, 1),
      lv('h', 'h', 'Integration step', 'ms', s.health.integrationStep * 1000, 1),
    ],
    example: (_p, s) => ({
      substitution: 'Example from the baseline: Y = MAP, X = systemic resistance, ΔX = 0.042 mmHg·s/mL',
      result: 'Use Data Studio → Sensitivity to compute Sₓ and elasticity from the current configuration',
      resultUnit: '',
    }),
  },
];

export const EQUATION_BY_ID: Record<string, EquationEntry> = Object.fromEntries(
  EQUATIONS.map((eq) => [eq.id, eq]),
);

export const EQUATION_COUNT_BY_CATEGORY = EQUATION_CATEGORIES.map((category) => ({
  category,
  count: EQUATIONS.filter((e) => e.category === category).length,
}));

/** Convert a compact markup string with _{...} and ^{...} into segments. */
export function parseMathMarkup(input: string): { text: string; script?: 'sub' | 'sup' }[] {
  const out: { text: string; script?: 'sub' | 'sup' }[] = [];
  let i = 0;
  let buffer = '';
  const flush = () => {
    if (buffer) {
      out.push({ text: buffer });
      buffer = '';
    }
  };
  while (i < input.length) {
    if ((input[i] === '_' || input[i] === '^') && input[i + 1] === '{') {
      const closing = input.indexOf('}', i + 2);
      if (closing !== -1) {
        flush();
        out.push({ text: input.slice(i + 2, closing), script: input[i] === '_' ? 'sub' : 'sup' });
        i = closing + 1;
        continue;
      }
    }
    buffer += input[i];
    i++;
  }
  flush();
  return out;
}

export function describeParameter(key: string): string {
  if (key in PARAMETER_DEFS) {
    const d = PARAMETER_DEFS[key as keyof typeof PARAMETER_DEFS];
    return `${d.label} (${d.unit || 'on/off'})`;
  }
  return key;
}
