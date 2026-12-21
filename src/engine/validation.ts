import type { CompartmentKey, ModelWarning, NetworkFlows, ValveKey } from './types';
import type { SimulationSnapshot } from './types';

export const COMPARTMENT_KEYS: CompartmentKey[] = [
  'ra',
  'rv',
  'la',
  'lv',
  'sa',
  'sv',
  'pa',
  'pv',
];

export const VALVE_KEYS: ValveKey[] = ['tricuspid', 'pulmonary', 'mitral', 'aortic'];

export interface StateValidation {
  valid: boolean;
  issues: string[];
  conservationError: number;
  totalVolume: number;
}

/**
 * Runtime validation of a numerical state. It checks finiteness, non-negative
 * compartment volumes, total volume conservation, and broad pressure bounds.
 */
export function validateNumericalState(
  volumes: Record<CompartmentKey, number>,
  pressures: Record<CompartmentKey, number>,
  expectedTotalVolume: number,
  baroreflexSignal: number,
): StateValidation {
  const issues: string[] = [];
  let sum = 0;
  for (const key of COMPARTMENT_KEYS) {
    const v = volumes[key];
    if (!Number.isFinite(v)) issues.push(`Non-finite volume in ${key.toUpperCase()}`);
    else if (v < -1e-6) issues.push(`Negative volume in ${key.toUpperCase()} (${v.toFixed(3)} mL)`);
    else if (v > expectedTotalVolume + 1) issues.push(`Impossible volume in ${key.toUpperCase()} (${v.toFixed(1)} mL)`);
    sum += Number.isFinite(v) ? v : 0;
  }
  for (const key of COMPARTMENT_KEYS) {
    const p = pressures[key];
    if (!Number.isFinite(p)) issues.push(`Non-finite pressure in ${key.toUpperCase()}`);
    else if (p < -1 || p > 450) issues.push(`Pressure out of bounds in ${key.toUpperCase()} (${p.toFixed(1)} mmHg)`);
  }
  if (!Number.isFinite(baroreflexSignal)) issues.push('Non-finite baroreflex state');

  const conservationError = Math.abs(sum - expectedTotalVolume);
  if (conservationError > 0.02) {
    issues.push(`Volume conservation error ${conservationError.toFixed(4)} mL`);
  }
  return {
    valid: issues.length === 0,
    issues,
    conservationError,
    totalVolume: sum,
  };
}

export function validateFlows(
  flows: NetworkFlows,
  valveGradients: Partial<Record<ValveKey, number>>,
): string[] {
  const issues: string[] = [];
  for (const [key, value] of Object.entries(flows)) {
    if (!Number.isFinite(value)) issues.push(`Non-finite flow in ${key}`);
  }
  for (const key of VALVE_KEYS) {
    const gradient = valveGradients[key];
    const flow = flows[key];
    if (gradient === undefined || !Number.isFinite(gradient)) continue;
    if (!Number.isFinite(flow)) continue;
    // Valve flow must follow the pressure gradient: forward for a positive
    // gradient, reverse (with regurgitation) for a negative one.
    if ((gradient > 0.05 && flow < -0.25) || (gradient < -0.05 && flow > 0.25)) {
      issues.push(`Valve flow opposes pressure gradient in ${key.toUpperCase()}`);
    }
  }
  return issues;
}

export function buildModelWarnings(snapshot: Omit<SimulationSnapshot, 'warnings'>): ModelWarning[] {
  const warnings: ModelWarning[] = [];
  const { cardiac, derived, oxygen, effective, fidelity } = snapshot;

  if (derived.cardiacOutput < 3.0) {
    warnings.push({
      id: 'low-co',
      severity: derived.cardiacOutput < 2.2 ? 'critical' : 'warning',
      title: 'Low cardiac output',
      detail: `${derived.cardiacOutput.toFixed(1)} L/min is below the model’s usual resting range. Check preload, contractility, and afterload.`,
    });
  }
  if (cardiac.sbp > 155 || cardiac.dbp > 100) {
    warnings.push({
      id: 'high-bp',
      severity: 'warning',
      title: 'Elevated arterial pressure',
      detail: `Model arterial pressure is ${cardiac.sbp.toFixed(0)}/${cardiac.dbp.toFixed(0)} mmHg.`,
    });
  }
  if (cardiac.sbp < 85) {
    warnings.push({
      id: 'low-bp',
      severity: cardiac.sbp < 70 ? 'critical' : 'warning',
      title: 'Low arterial pressure',
      detail: `Model systolic pressure is ${cardiac.sbp.toFixed(0)} mmHg.`,
    });
  }
  if (cardiac.ejectionFraction < 40 && cardiac.ejectionFraction > 0) {
    warnings.push({
      id: 'low-ef',
      severity: 'warning',
      title: 'Reduced ejection fraction',
      detail: `Model ejection fraction is ${cardiac.ejectionFraction.toFixed(0)}%.`,
    });
  }
  if (oxygen.saO2 < 0.9) {
    warnings.push({
      id: 'low-sao2',
      severity: 'warning',
      title: 'Low arterial oxygen saturation',
      detail: `The dissociation model predicts SaO₂ = ${(oxygen.saO2 * 100).toFixed(0)}% at PaO₂ = ${oxygen.paO2.toFixed(0)} mmHg.`,
    });
  }
  if (oxygen.do2 < 600) {
    warnings.push({
      id: 'low-do2',
      severity: 'warning',
      title: 'Low oxygen delivery',
      detail: `Calculated DO₂ is ${oxygen.do2.toFixed(0)} mL/min for a VO₂ of ${oxygen.vo2.toFixed(0)} mL/min.`,
    });
  }
  if (oxygen.oer > 0.75) {
    warnings.push({
      id: 'high-oer',
      severity: 'warning',
      title: 'High oxygen extraction',
      detail: `The model requires ${(oxygen.oer * 100).toFixed(0)}% oxygen extraction to meet VO₂.`,
    });
  }
  if (effective.heartRate > 150) {
    warnings.push({
      id: 'tachycardia',
      severity: 'info',
      title: 'High effective heart rate',
      detail: `${effective.heartRate.toFixed(0)} bpm shortens diastolic filling time in the model.`,
    });
  }
  if (fidelity === 'lumped') {
    warnings.push({
      id: 'lumped-fidelity',
      severity: 'info',
      title: 'Level 1 fidelity active',
      detail: 'Atrial contraction, baroreflex, and autonomic modulation are disabled in the lumped model.',
    });
  }
  return warnings;
}
