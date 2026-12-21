import type {
  CardiovascularParameters,
  CycleWaveforms,
  HistorySample,
  ModelFidelity,
  ParameterKey,
  SimulationSnapshot,
} from './types';
import { CardiovascularEngine } from './CardiovascularEngine';
import { PARAMETER_DEFS, DEFAULT_PARAMETERS, normalizeParameters } from './parameters';
import { clamp, poiseuilleRadiusScale } from './math';

export type MetricKey =
  | 'heartRate'
  | 'strokeVolume'
  | 'cardiacOutput'
  | 'ejectionFraction'
  | 'sbp'
  | 'dbp'
  | 'map'
  | 'pulsePressure'
  | 'edv'
  | 'esv'
  | 'endDiastolicPressure'
  | 'endSystolicPressure'
  | 'strokeWork'
  | 'meanPulmonaryArteryPressure'
  | 'svrCalculated'
  | 'svr'
  | 'pvrCalculated'
  | 'do2'
  | 'caO2'
  | 'oer'
  | 'svO2'
  | 'saO2'
  | 'cardiacPower'
  | 'ratePressureProduct';

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  unit: string;
  digits: number;
  accessor: (s: SimulationSnapshot) => number;
  description: string;
}

export const METRIC_DEFINITIONS: Record<MetricKey, MetricDefinition> = {
  heartRate: {
    key: 'heartRate',
    label: 'Heart rate',
    shortLabel: 'HR',
    unit: 'bpm',
    digits: 0,
    accessor: (s) => s.cardiac.heartRate,
    description: 'Beats per minute. Includes autonomic modulation of the intrinsic rate.',
  },
  strokeVolume: {
    key: 'strokeVolume',
    label: 'Stroke volume',
    shortLabel: 'SV',
    unit: 'mL',
    digits: 1,
    accessor: (s) => s.cardiac.strokeVolume,
    description: 'Net forward volume ejected by the left ventricle per beat.',
  },
  cardiacOutput: {
    key: 'cardiacOutput',
    label: 'Cardiac output',
    shortLabel: 'CO',
    unit: 'L/min',
    digits: 2,
    accessor: (s) => s.cardiac.cardiacOutput,
    description: 'Blood pumped by the left ventricle per minute: HR × SV / 1000.',
  },
  ejectionFraction: {
    key: 'ejectionFraction',
    label: 'Ejection fraction',
    shortLabel: 'EF',
    unit: '%',
    digits: 1,
    accessor: (s) => s.cardiac.ejectionFraction,
    description: 'Fraction of end-diastolic volume ejected per beat.',
  },
  sbp: {
    key: 'sbp',
    label: 'Systolic pressure',
    shortLabel: 'SBP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.sbp,
    description: 'Peak systemic arterial pressure during the last completed beat.',
  },
  dbp: {
    key: 'dbp',
    label: 'Diastolic pressure',
    shortLabel: 'DBP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.dbp,
    description: 'Minimum systemic arterial pressure during the last completed beat.',
  },
  map: {
    key: 'map',
    label: 'Mean arterial pressure',
    shortLabel: 'MAP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.map,
    description: 'Time-averaged systemic arterial pressure over one cardiac cycle.',
  },
  pulsePressure: {
    key: 'pulsePressure',
    label: 'Pulse pressure',
    shortLabel: 'PP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.pulsePressure,
    description: 'Systolic pressure minus diastolic pressure.',
  },
  edv: {
    key: 'edv',
    label: 'End-diastolic volume',
    shortLabel: 'EDV',
    unit: 'mL',
    digits: 1,
    accessor: (s) => s.cardiac.edv,
    description: 'Largest left ventricular volume during the last beat.',
  },
  esv: {
    key: 'esv',
    label: 'End-systolic volume',
    shortLabel: 'ESV',
    unit: 'mL',
    digits: 1,
    accessor: (s) => s.cardiac.esv,
    description: 'Smallest left ventricular volume during the last beat.',
  },
  endDiastolicPressure: {
    key: 'endDiastolicPressure',
    label: 'End-diastolic pressure',
    shortLabel: 'EDP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.endDiastolicPressure,
    description: 'Left ventricular pressure at end-diastolic volume.',
  },
  endSystolicPressure: {
    key: 'endSystolicPressure',
    label: 'End-systolic pressure',
    shortLabel: 'ESP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.endSystolicPressure,
    description: 'Left ventricular pressure at end-systolic volume.',
  },
  strokeWork: {
    key: 'strokeWork',
    label: 'Stroke work',
    shortLabel: 'SW',
    unit: 'J',
    digits: 2,
    accessor: (s) => s.cardiac.strokeWork,
    description: 'External mechanical work of the left ventricle per beat (PV loop area).',
  },
  meanPulmonaryArteryPressure: {
    key: 'meanPulmonaryArteryPressure',
    label: 'Mean pulmonary artery pressure',
    shortLabel: 'mPAP',
    unit: 'mmHg',
    digits: 1,
    accessor: (s) => s.cardiac.meanPulmonaryArteryPressure,
    description: 'Time-averaged pressure in the pulmonary arteries.',
  },
  svrCalculated: {
    key: 'svrCalculated',
    label: 'Systemic vascular resistance',
    shortLabel: 'SVR',
    unit: 'dyn·s·cm⁻⁵',
    digits: 0,
    accessor: (s) => s.derived.svrCalculated,
    description: 'SVR calculated from the simulated pressure and flow: 80 × (MAP − CVP) / CO.',
  },
  svr: {
    key: 'svr',
    label: 'Model systemic resistance',
    shortLabel: 'R_sys',
    unit: 'dyn·s·cm⁻⁵',
    digits: 0,
    accessor: (s) => s.derived.svr,
    description: 'Effective systemic resistance used by the vascular equations.',
  },
  pvrCalculated: {
    key: 'pvrCalculated',
    label: 'Pulmonary vascular resistance',
    shortLabel: 'PVR',
    unit: 'dyn·s·cm⁻⁵',
    digits: 0,
    accessor: (s) => s.derived.pvrCalculated,
    description: 'PVR calculated from simulated pulmonary pressures and cardiac output.',
  },
  do2: {
    key: 'do2',
    label: 'Oxygen delivery',
    shortLabel: 'DO₂',
    unit: 'mL/min',
    digits: 0,
    accessor: (s) => s.oxygen.do2,
    description: 'Oxygen delivered to the systemic circulation per minute: CO × CaO₂ × 10.',
  },
  caO2: {
    key: 'caO2',
    label: 'Arterial oxygen content',
    shortLabel: 'CaO₂',
    unit: 'mL O₂/dL',
    digits: 2,
    accessor: (s) => s.oxygen.caO2,
    description: 'Oxygen carried in arterial blood per deciliter, bound plus dissolved.',
  },
  oer: {
    key: 'oer',
    label: 'Oxygen extraction ratio',
    shortLabel: 'OER',
    unit: 'fraction',
    digits: 3,
    accessor: (s) => s.oxygen.oer,
    description: 'Fraction of delivered oxygen removed by tissues: (CaO₂ − CvO₂) / CaO₂.',
  },
  svO2: {
    key: 'svO2',
    label: 'Mixed venous saturation',
    shortLabel: 'SvO₂',
    unit: 'fraction',
    digits: 3,
    accessor: (s) => s.oxygen.svO2,
    description: 'Mixed venous oxygen saturation derived with the Fick principle.',
  },
  saO2: {
    key: 'saO2',
    label: 'Arterial oxygen saturation',
    shortLabel: 'SaO₂',
    unit: 'fraction',
    digits: 3,
    accessor: (s) => s.oxygen.saO2,
    description: 'Hemoglobin oxygen saturation derived from PaO₂ and the shifted dissociation curve.',
  },
  cardiacPower: {
    key: 'cardiacPower',
    label: 'Cardiac power output',
    shortLabel: 'CPO',
    unit: 'W',
    digits: 2,
    accessor: (s) => s.derived.cardiacPower,
    description: 'Hydraulic power of the left ventricle: MAP × CO / 451.',
  },
  ratePressureProduct: {
    key: 'ratePressureProduct',
    label: 'Rate–pressure product',
    shortLabel: 'RPP',
    unit: 'mmHg·bpm',
    digits: 0,
    accessor: (s) => s.derived.ratePressureProduct,
    description: 'Heart rate multiplied by systolic arterial pressure.',
  },
};

export const METRIC_KEYS = Object.keys(METRIC_DEFINITIONS) as MetricKey[];

export interface AnalysisResult {
  snapshot: SimulationSnapshot;
  waveforms: CycleWaveforms;
  samples: HistorySample[];
}

export function samplesToWaveforms(samples: HistorySample[]): CycleWaveforms {
  const first = samples[0]?.t ?? 0;
  const last = samples[samples.length - 1]?.t ?? 0;
  const duration = Math.max(0.01, last - first);
  return {
    time: samples.map((s) => s.t - first),
    cycleFraction: samples.map((s) => (s.t - first) / duration),
    duration,
    pLv: samples.map((s) => s.pLv),
    pAorta: samples.map((s) => s.pAorta),
    pLa: samples.map((s) => s.pLa),
    pRa: samples.map((s) => s.pRa),
    pRv: samples.map((s) => s.pRv),
    pPa: samples.map((s) => s.pPa),
    vLv: samples.map((s) => s.vLv),
    vRv: samples.map((s) => s.vRv),
    flowAortic: samples.map((s) => s.flowAortic),
    flowMitral: samples.map((s) => s.flowMitral),
    ecg: samples.map((s) => s.ecg),
    phases: samples.map((s) => s.phase),
  };
}

/** Steady snapshot after warm-up. Lighter than a full waveform capture. */
export function evaluateSteady(
  parameters: Partial<CardiovascularParameters>,
  fidelity: ModelFidelity = 'coupled',
  warmupSeconds = 10,
): SimulationSnapshot {
  const engine = new CardiovascularEngine(parameters, { fidelity, warmupSeconds });
  return engine.getSnapshot();
}

/** Full reproducible analysis: aligned one-cycle waveform plus steady outputs. */
export function runSteadyAnalysis(
  parameters: Partial<CardiovascularParameters>,
  fidelity: ModelFidelity = 'coupled',
): AnalysisResult {
  const engine = new CardiovascularEngine(parameters, {
    fidelity,
    warmupSeconds: 10,
  });
  const samples = engine.alignAndCaptureCycle();
  return {
    snapshot: engine.getSnapshot(),
    waveforms: samplesToWaveforms(samples),
    samples,
  };
}

export interface SweepRow {
  x: number;
  metrics: Record<MetricKey, number>;
}

export interface SweepResult {
  variable: ParameterKey;
  variableLabel: string;
  variableUnit: string;
  xs: number[];
  rows: SweepRow[];
  durationMs: number;
}

export function runParameterSweep(options: {
  parameters: CardiovascularParameters;
  fidelity?: ModelFidelity;
  variable: ParameterKey;
  min: number;
  max: number;
  steps: number;
  metrics: MetricKey[];
  warmupSeconds?: number;
}): SweepResult {
  const {
    parameters,
    fidelity = 'coupled',
    variable,
    min,
    max,
    steps,
    metrics,
    warmupSeconds = 10,
  } = options;
  const start = performance.now();
  const n = clamp(Math.round(steps), 3, 41);
  const def = PARAMETER_DEFS[variable];
  const lo = clamp(Math.min(min, max), def.min, def.max);
  const hi = clamp(Math.max(min, max), def.min, def.max);
  const base = normalizeParameters(parameters);
  const xs: number[] = [];
  const rows: SweepRow[] = [];
  for (let i = 0; i < n; i++) {
    const x = lo + ((hi - lo) * i) / (n - 1);
    const overrides: Partial<CardiovascularParameters> = { ...base };
    (overrides[variable] as number) = x;
    const snapshot = evaluateSteady(overrides, fidelity, warmupSeconds);
    const values = {} as Record<MetricKey, number>;
    for (const metric of metrics) values[metric] = METRIC_DEFINITIONS[metric].accessor(snapshot);
    xs.push(x);
    rows.push({ x, metrics: values });
  }
  return {
    variable,
    variableLabel: def.label,
    variableUnit: def.unit,
    xs,
    rows,
    durationMs: performance.now() - start,
  };
}

export interface SensitivityResult {
  variable: ParameterKey;
  variableLabel: string;
  variableUnit: string;
  metric: MetricKey;
  metricLabel: string;
  metricUnit: string;
  x: number;
  deltaX: number;
  yBase: number;
  yLow: number;
  yHigh: number;
  sensitivity: number;
  elasticity: number;
}

/**
 * Local sensitivity with a central finite difference:
 * S_x ≈ [Y(X + ΔX) − Y(X − ΔX)] / (2 ΔX).
 * Elasticity is the dimensionless form: S_x × (X / Y).
 */
export function computeSensitivity(options: {
  parameters: CardiovascularParameters;
  fidelity?: ModelFidelity;
  variable: ParameterKey;
  metric: MetricKey;
  deltaFraction?: number;
  warmupSeconds?: number;
}): SensitivityResult {
  const {
    parameters,
    fidelity = 'coupled',
    variable,
    metric,
    deltaFraction = 0.04,
    warmupSeconds = 10,
  } = options;
  const def = PARAMETER_DEFS[variable];
  const baseParams = normalizeParameters(parameters);
  const x = Number(baseParams[variable as keyof CardiovascularParameters]);
  const rawDelta = Math.max(def.step, Math.abs(x) * deltaFraction);
  // Keep both probe points inside the allowed parameter range. Near a bound the
  // step becomes one-sided; ΔX is the half-span, so (yHigh − yLow) / (2 ΔX)
  // always equals the slope over the evaluated interval.
  const stepBelow = Math.max(0, Math.min(rawDelta, x - def.min));
  const stepAbove = Math.max(0, Math.min(rawDelta, def.max - x));
  const xLow = x - stepBelow;
  const xHigh = x + stepAbove;
  const span = xHigh - xLow;
  const deltaX = span / 2;
  const baseSnapshot = evaluateSteady(baseParams, fidelity, warmupSeconds);
  const lowSnapshot = evaluateSteady(
    { ...baseParams, [variable]: xLow },
    fidelity,
    warmupSeconds,
  );
  const highSnapshot = evaluateSteady(
    { ...baseParams, [variable]: xHigh },
    fidelity,
    warmupSeconds,
  );
  const accessor = METRIC_DEFINITIONS[metric].accessor;
  const yBase = accessor(baseSnapshot);
  const yLow = accessor(lowSnapshot);
  const yHigh = accessor(highSnapshot);
  const sensitivity = span > 1e-12 ? (yHigh - yLow) / span : 0;
  const elasticity = yBase !== 0 ? sensitivity * (x / yBase) : 0;
  return {
    variable,
    variableLabel: def.label,
    variableUnit: def.unit,
    metric,
    metricLabel: METRIC_DEFINITIONS[metric].label,
    metricUnit: METRIC_DEFINITIONS[metric].unit,
    x,
    deltaX,
    yBase,
    yLow,
    yHigh,
    sensitivity,
    elasticity,
  };
}

export const SENSITIVITY_VARIABLES: ParameterKey[] = [
  'heartRate',
  'contractility',
  'systemicResistance',
  'pulmonaryResistance',
  'arterialCompliance',
  'venousTone',
  'bloodVolume',
  'bloodViscosity',
  'arteriolarRadiusFactor',
  'ventricularCompliance',
  'valveRegurgitation',
  'aorticStenosis',
  'hemoglobin',
  'paO2',
  'oxygenConsumption',
  'sympatheticTone',
  'parasympatheticTone',
];

export function computeSensitivityRanking(options: {
  parameters: CardiovascularParameters;
  fidelity?: ModelFidelity;
  metric: MetricKey;
  variables?: ParameterKey[];
  deltaFraction?: number;
}): SensitivityResult[] {
  const variables = options.variables ?? SENSITIVITY_VARIABLES;
  const results = variables
    .filter((key) => {
      const def = PARAMETER_DEFS[key];
      const value = options.parameters[key];
      return typeof value === 'number' && Number.isFinite(value) && value !== 0 && def.key !== 'baroreflexEnabled';
    })
    .map((variable) =>
      computeSensitivity({
        parameters: options.parameters,
        fidelity: options.fidelity,
        variable,
        metric: options.metric,
        deltaFraction: options.deltaFraction ?? 0.03,
      }),
    )
    .filter((r) => Number.isFinite(r.elasticity));
  return results.sort((a, b) => Math.abs(b.elasticity) - Math.abs(a.elasticity));
}

export interface RegressionStats {
  n: number;
  minY: number;
  maxY: number;
  meanY: number;
  stdY: number;
  meanX: number;
  slope: number;
  intercept: number;
  correlation: number;
  rSquared: number;
  rmse: number;
  mae: number;
}

/** Descriptive statistics and ordinary least-squares linear regression. */
export function computeStats(xs: number[], ys: number[]): RegressionStats {
  const n = Math.min(xs.length, ys.length);
  if (n === 0) {
    return {
      n: 0,
      minY: 0,
      maxY: 0,
      meanY: 0,
      stdY: 0,
      meanX: 0,
      slope: 0,
      intercept: 0,
      correlation: 0,
      rSquared: 0,
      rmse: 0,
      mae: 0,
    };
  }
  const meanX = xs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const meanY = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
    minY = Math.min(minY, ys[i]);
    maxY = Math.max(maxY, ys[i]);
  }
  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  const correlation = sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
  let sse = 0;
  let sae = 0;
  for (let i = 0; i < n; i++) {
    const residual = ys[i] - (intercept + slope * xs[i]);
    sse += residual * residual;
    sae += Math.abs(residual);
  }
  return {
    n,
    minY,
    maxY,
    meanY,
    stdY: Math.sqrt(syy / n),
    meanX,
    slope,
    intercept,
    correlation,
    rSquared: correlation * correlation,
    rmse: Math.sqrt(sse / n),
    mae: sae / n,
  };
}

export interface PoiseuillePoint {
  radiusFactor: number;
  radiusMm: number;
  resistanceDyn: number;
}

export function poiseuilleCurve(options: {
  referenceResistanceDyn: number;
  baselineRadiusMm?: number;
  minFactor?: number;
  maxFactor?: number;
  points?: number;
}): PoiseuillePoint[] {
  const {
    referenceResistanceDyn,
    baselineRadiusMm = 0.06,
    minFactor = 0.6,
    maxFactor = 1.4,
    points = 81,
  } = options;
  const out: PoiseuillePoint[] = [];
  for (let i = 0; i < points; i++) {
    const factor = minFactor + ((maxFactor - minFactor) * i) / (points - 1);
    out.push({
      radiusFactor: factor,
      radiusMm: baselineRadiusMm * factor,
      resistanceDyn: referenceResistanceDyn * poiseuilleRadiusScale(factor),
    });
  }
  return out;
}

export function resistanceAtRadius(referenceResistanceDyn: number, radiusFactor: number): number {
  return referenceResistanceDyn * poiseuilleRadiusScale(radiusFactor);
}

export interface ReferencePoint {
  phase: number;
  value: number;
}

export interface ReferenceValidationResult {
  signal: string;
  label: string;
  points: { phase: number; reference: number; simulated: number; difference: number }[];
  mae: number;
  rmse: number;
  correlation: number;
  meanBias: number;
  n: number;
}

export type ReferenceSignal = 'pAorta' | 'pLv' | 'vLv' | 'flowAortic' | 'ecg';

export const REFERENCE_SIGNALS: { key: ReferenceSignal; label: string; unit: string }[] = [
  { key: 'pAorta', label: 'Aortic pressure', unit: 'mmHg' },
  { key: 'pLv', label: 'Left ventricular pressure', unit: 'mmHg' },
  { key: 'vLv', label: 'Left ventricular volume', unit: 'mL' },
  { key: 'flowAortic', label: 'Aortic flow', unit: 'mL/s' },
  { key: 'ecg', label: 'Synthetic ECG', unit: 'mV' },
];

/**
 * Compare a user-supplied reference series (phase 0–1, value) with one aligned
 * simulated cycle. The reference is interpolated to the simulated time base.
 */
export function validateAgainstReference(
  waveforms: CycleWaveforms,
  reference: ReferencePoint[],
  signal: ReferenceSignal,
): ReferenceValidationResult {
  const label = REFERENCE_SIGNALS.find((s) => s.key === signal)?.label ?? signal;
  const sim = waveforms[signal] as number[];
  const simPhase = waveforms.cycleFraction;
  const sorted = [...reference]
    .filter((p) => Number.isFinite(p.phase) && Number.isFinite(p.value))
    .sort((a, b) => a.phase - b.phase);
  const points: ReferenceValidationResult['points'] = [];
  const refVals: number[] = [];
  const simVals: number[] = [];
  let sumAbs = 0;
  let sumSq = 0;
  let sumDiff = 0;
  for (const rp of sorted) {
    const phase = clamp(rp.phase, 0, 1);
    // Linear interpolation on the simulated cycle.
    let hi = simPhase.findIndex((p) => p >= phase);
    if (hi <= 0) hi = 1;
    const p0 = simPhase[hi - 1];
    const p1 = simPhase[hi];
    const frac = p1 > p0 ? (phase - p0) / (p1 - p0) : 0;
    const simulated = sim[hi - 1] + (sim[hi] - sim[hi - 1]) * clamp(frac, 0, 1);
    const difference = simulated - rp.value;
    points.push({ phase, reference: rp.value, simulated, difference });
    refVals.push(rp.value);
    simVals.push(simulated);
    sumAbs += Math.abs(difference);
    sumSq += difference * difference;
    sumDiff += difference;
  }
  const n = points.length;
  let correlation = 0;
  if (n > 1) {
    const mx = refVals.reduce((a, b) => a + b, 0) / n;
    const my = simVals.reduce((a, b) => a + b, 0) / n;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = refVals[i] - mx;
      const dy = simVals[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    correlation = sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
  }
  return {
    signal,
    label,
    points,
    mae: n ? sumAbs / n : 0,
    rmse: n ? Math.sqrt(sumSq / n) : 0,
    correlation,
    meanBias: n ? sumDiff / n : 0,
    n,
  };
}

export function describeElasticity(elasticity: number): string {
  const abs = Math.abs(elasticity);
  const direction = elasticity > 0 ? 'increases' : 'decreases';
  const magnitude =
    abs < 0.05
      ? 'almost no change'
      : abs < 0.3
        ? 'a small'
        : abs < 1
          ? 'a moderate'
          : abs < 2.5
            ? 'a large'
            : 'a very large';
  const percent = Math.abs(elasticity * 100);
  return `A 1% increase in this input ${direction} the output by about ${percent.toFixed(2)}% (${magnitude} response in this model).`;
}

export { DEFAULT_PARAMETERS };
