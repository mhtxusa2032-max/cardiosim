import type { ValveKey, ValveSnapshot, ValveState } from '../types';
import { clamp } from '../math';

export const VALVE_BASE_RESISTANCE: Record<ValveKey, number> = {
  tricuspid: 0.018,
  pulmonary: 0.016,
  mitral: 0.017,
  aortic: 0.017,
};

export interface ValveFlowResult {
  flow: number;
  forward: number;
  reverse: number;
  gradient: number;
  resistance: number;
  opening: number;
  state: ValveState;
}

/**
 * Nonlinear one-way valve with optional regurgitation.
 * Forward flow is Q = max(0, ΔP) / R_f. Stenosis raises R_f as (1 − s)².
 * Regurgitation adds a small reverse conductance down an adverse gradient.
 */
export function computeValveFlow(
  key: ValveKey,
  upstreamPressure: number,
  downstreamPressure: number,
  stenosis = 0,
  regurgitation = 0,
): ValveFlowResult {
  const baseR = VALVE_BASE_RESISTANCE[key];
  const openFraction = Math.max(0.04, 1 - clamp(stenosis, 0, 0.95));
  // Only the aortic valve receives the stenosis input in this model.
  const stenosisApplies = key === 'aortic';
  const forwardResistance = stenosisApplies
    ? baseR / (openFraction * openFraction * openFraction)
    : baseR;
  const gradient = upstreamPressure - downstreamPressure;

  const forward = Math.max(0, gradient) / forwardResistance;
  const reverseConductance =
    regurgitation > 0 ? (regurgitation * 0.18) / baseR : 0;
  const reverse = Math.max(0, -gradient) * reverseConductance;
  const flow = forward - reverse;

  const opening = clamp((forward + reverse) / 320, 0, 1);
  let state: ValveState;
  if (gradient < -0.05 && reverse > 0.25) state = 'regurgitant';
  else if (forward > 0.25) state = 'open';
  else state = 'closed';

  return {
    flow,
    forward,
    reverse,
    gradient,
    resistance: forwardResistance,
    opening,
    state,
  };
}

export function toValveSnapshot(result: ValveFlowResult): ValveSnapshot {
  return {
    state: result.state,
    flow: result.flow,
    gradient: result.gradient,
    opening: result.opening,
    resistance: result.resistance,
  };
}
