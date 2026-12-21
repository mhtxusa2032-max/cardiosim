import type { CardiovascularParameters, OxygenOutputs } from './types';

export const SAMPLE_INTERVAL = 0.004; // 250 Hz
export const DYNS_PER_MMHG_S_PER_ML = 1333.22;
export const MMHG_ML_TO_JOULES = 1.33322e-4;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function frac(x: number): number {
  return x - Math.floor(x);
}

/** Wrap a time difference into (-period/2, period/2]. */
export function wrapDelta(dt: number, period: number): number {
  let d = dt % period;
  if (d > period / 2) d -= period;
  if (d <= -period / 2) d += period;
  return d;
}

/**
 * Cardiac output from heart rate and stroke volume.
 * HR in beats/min, SV in mL/beat -> L/min.
 */
export function cardiacOutput(heartRate: number, strokeVolume: number): number {
  return (heartRate * strokeVolume) / 1000;
}

/** Stroke volume from end-diastolic and end-systolic volume (mL). */
export function strokeVolume(edv: number, esv: number): number {
  return edv - esv;
}

/** Ejection fraction in percent. */
export function ejectionFraction(strokeVolumeMl: number, edv: number): number {
  if (edv <= 0) return 0;
  return (strokeVolumeMl / edv) * 100;
}

/**
 * Simplified MAP relation in consistent units.
 * SVR is entered as mmHg·s/mL and converted to mmHg·min/L by ×(1000/60).
 */
export function mapFromResistance(
  coLPerMin: number,
  resistanceMmHgSPerMl: number,
  cvpMmHg: number,
): number {
  return coLPerMin * resistanceMmHgSPerMl * (1000 / 60) + cvpMmHg;
}

/** SVR in dyn·s·cm⁻⁵ from MAP, CVP (mmHg) and CO (L/min). */
export function svrFromPressureFlow(
  mapMmHg: number,
  cvpMmHg: number,
  coLPerMin: number,
): number {
  if (coLPerMin <= 0) return 0;
  return (80 * (mapMmHg - cvpMmHg)) / coLPerMin;
}

/** Pulmonary vascular resistance in dyn·s·cm⁻⁵. */
export function pvrFromPressureFlow(
  meanPaMmHg: number,
  meanPvMmHg: number,
  coLPerMin: number,
): number {
  if (coLPerMin <= 0) return 0;
  return (80 * (meanPaMmHg - meanPvMmHg)) / coLPerMin;
}

/** Pulse pressure = systolic − diastolic (mmHg). */
export function pulsePressure(sbp: number, dbp: number): number {
  return sbp - dbp;
}

/**
 * Idealized Poiseuille resistance: R = 8 η L / (π r⁴).
 * Inputs in SI units: viscosity (Pa·s), length (m), radius (m).
 * Returns Pa·s/m³.
 */
export function poiseuilleResistance(
  viscosityPaS: number,
  lengthM: number,
  radiusM: number,
): number {
  if (radiusM <= 0) return Number.POSITIVE_INFINITY;
  return (8 * viscosityPaS * lengthM) / (Math.PI * radiusM ** 4);
}

/**
 * Relative resistance change when a vessel radius changes from r0 to r.
 * R/R0 = (r0/r)^4 at constant viscosity and length.
 */
export function poiseuilleRadiusScale(radiusFactor: number): number {
  if (radiusFactor <= 0) return Number.POSITIVE_INFINITY;
  return 1 / radiusFactor ** 4;
}

/**
 * One explicit-Euler windkessel step for illustration and unit checks:
 * C dP/dt = Qin − (P − CVP)/R.
 */
export function windkesselStep(
  pressure: number,
  inflow: number,
  compliance: number,
  resistance: number,
  cvp: number,
  dt: number,
): { pressure: number; outflow: number; dPdt: number } {
  const outflow = (pressure - cvp) / resistance;
  const dPdt = (inflow - outflow) / compliance;
  return { pressure: pressure + dPdt * dt, outflow, dPdt };
}

/**
 * Normalized ventricular activation, e(t), in [0, 1] for cycle phase φ.
 * Onset and end are fractions of the cardiac period.
 */
export function ventricularActivation(
  phase: number,
  start: number,
  peak: number,
  end: number,
): number {
  if (phase <= start || phase >= end) return 0;
  if (phase <= peak) {
    const x = (phase - start) / (peak - start);
    return 0.5 - 0.5 * Math.cos(Math.PI * x);
  }
  const x = (phase - peak) / (end - peak);
  return 0.5 + 0.5 * Math.cos(Math.PI * x);
}

export function systolicFractions(heartRate: number): {
  start: number;
  peak: number;
  end: number;
} {
  const start = 0.06;
  // Systole occupies a larger share of the cycle as heart rate rises.
  const end = clamp(0.48 + (heartRate - 60) * 0.0016, 0.43, 0.6);
  const peak = start + 0.58 * (end - start);
  return { start, peak, end };
}

export interface AtrialActivation {
  activation: number;
  startRel: number;
  duration: number;
}

/**
 * Atrial activation relative to the current cycle time (seconds from cycle start).
 * The P wave occurs at qrsTime - pr, and atrial contraction begins shortly after.
 */
export function atrialActivation(
  cycleTime: number,
  period: number,
  qrsTime: number,
  prInterval: number,
): AtrialActivation {
  const startRel = qrsTime - prInterval + 0.085;
  const rise = 0.085;
  const fall = 0.115;
  const duration = rise + fall;
  let rel = (cycleTime - startRel) % period;
  if (rel < 0) rel += period;
  let activation = 0;
  if (rel < rise) {
    activation = Math.sin((Math.PI / 2) * (rel / rise)) ** 2;
  } else if (rel < duration) {
    activation = Math.cos((Math.PI / 2) * ((rel - rise) / fall)) ** 2;
  }
  return { activation, startRel, duration };
}

/**
 * Oxygen–hemoglobin dissociation model.
 * Hill equation with P50 shifted by pH, temperature, CO2 and 2,3-BPG.
 * Educational approximation; not a clinical blood-gas model.
 */
export function oxygenP50(params: {
  ph: number;
  temperature: number;
  paCO2: number;
  dpg: number;
}): number {
  const logShift =
    0.48 * (7.4 - params.ph) +
    0.024 * (params.temperature - 37) +
    0.002 * (params.paCO2 - 40) +
    0.3 * Math.log10(Math.max(0.5, params.dpg) / 4.7);
  return 26.6 * 10 ** logShift;
}

export function hillSaturation(paO2: number, p50: number, n = 2.7): number {
  if (paO2 <= 0) return 0;
  const a = paO2 ** n;
  const b = p50 ** n;
  return clamp(a / (a + b), 0, 1);
}

export function hillPartialPressure(saturation: number, p50: number, n = 2.7): number {
  const s = clamp(saturation, 0.001, 0.999);
  return p50 * (s / (1 - s)) ** (1 / n);
}

/** Oxygen content in mL O₂ per dL of blood. */
export function oxygenContent(
  hemoglobin: number,
  saturation: number,
  paO2: number,
): { bound: number; dissolved: number; total: number } {
  const bound = 1.34 * hemoglobin * saturation;
  const dissolved = 0.003 * paO2;
  return { bound, dissolved, total: bound + dissolved };
}

/**
 * Quasi-static oxygen transport module. It consumes the engine's cardiac
 * output so that oxygen delivery always follows the same simulation state.
 */
export function computeOxygen(
  params: Pick<
    CardiovascularParameters,
    'hemoglobin' | 'paO2' | 'oxygenConsumption' | 'temperature' | 'ph' | 'paCO2' | 'dpg'
  >,
  cardiacOutputLPerMin: number,
): OxygenOutputs {
  const p50 = oxygenP50(params);
  const saO2 = hillSaturation(params.paO2, p50);
  const arterial = oxygenContent(params.hemoglobin, saO2, params.paO2);
  const co = Math.max(0.05, cardiacOutputLPerMin);
  const vo2Demand = Math.max(0, params.oxygenConsumption);
  // Fick principle: VO2 = CO × (CaO2 − CvO2) × 10.
  let cvO2 = arterial.total - vo2Demand / (co * 10);
  cvO2 = clamp(cvO2, 0.15, arterial.total - 0.01);
  const svO2 = clamp(cvO2 / Math.max(0.1, 1.34 * params.hemoglobin), 0.02, 0.98);
  const pvO2 = hillPartialPressure(svO2, p50);
  const do2 = co * arterial.total * 10;
  const oer = clamp((arterial.total - cvO2) / Math.max(0.01, arterial.total), 0, 1);
  return {
    saO2,
    svO2,
    paO2: params.paO2,
    pvO2,
    p50,
    calciumBoundO2: arterial.bound,
    dissolvedO2: arterial.dissolved,
    caO2: arterial.total,
    cvO2,
    do2,
    vo2: vo2Demand,
    oer,
    oxygenExtraction: oer,
    mixedVenousSaturation: svO2,
  };
}

/** Dissociation curve points for plotting. */
export function oxygenDissociationCurve(
  params: Pick<CardiovascularParameters, 'ph' | 'temperature' | 'paCO2' | 'dpg'>,
  maxPo2 = 120,
  points = 121,
): { po2: number[]; saturation: number[]; p50: number } {
  const p50 = oxygenP50(params);
  const po2: number[] = [];
  const saturation: number[] = [];
  for (let i = 0; i < points; i++) {
    const p = (maxPo2 * i) / (points - 1);
    po2.push(p);
    saturation.push(hillSaturation(p, p50) * 100);
  }
  return { po2, saturation, p50 };
}

/** Deterministic pseudo-noise in [-1, 1] used by the synthetic ECG. */
export function deterministicNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const y = Math.sin(seed * 39.3467 + 11.135) * 24634.6345;
  return clamp((x - Math.floor(x)) * 2 - 1 + ((y - Math.floor(y)) * 2 - 1) * 0.35, -1, 1);
}

export function toDyn(resistanceMmHgSPerMl: number): number {
  return resistanceMmHgSPerMl * DYNS_PER_MMHG_S_PER_ML;
}

export function formatSigned(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded).toFixed(digits)}`;
}
