import type { AutonomicState, CardiovascularParameters, ModelFidelity } from '../types';
import { clamp } from '../math';

/**
 * Autonomic regulation layer.
 * Sympathetic and parasympathetic drives are normalized to [0, 1]. The default
 * drives (0.25, 0.25) are defined as neutral for the heart-rate factor, so the
 * intrinsic heart-rate parameter equals the effective rate when baroreflex
 * error is zero.
 */
export function computeAutonomic(
  params: CardiovascularParameters,
  fidelity: ModelFidelity,
  baroreflexSignal: number,
): AutonomicState {
  if (fidelity === 'lumped') {
    return {
      effectiveSympathetic: params.sympatheticTone,
      effectiveParasympathetic: params.parasympatheticTone,
      baroreflexSignal,
      baroreflexError: 0,
      baroreflexActive: false,
      heartRateFactor: 1,
      contractilityFactor: 1,
      resistanceFactor: 1,
      pulmonaryResistanceFactor: 1,
      venousToneEffective: params.venousTone,
    };
  }

  const setpoint = Math.max(40, params.baroreflexSetpoint);
  const error = clamp((baroreflexSignal - setpoint) / setpoint, -0.35, 0.35);
  const active = params.baroreflexEnabled;
  const gain = clamp(params.baroreflexGain, 0, 2.5);

  const sym = clamp(
    params.sympatheticTone - (active ? gain * 0.62 * error : 0),
    0,
    1,
  );
  const para = clamp(
    params.parasympatheticTone + (active ? gain * 0.5 * error : 0),
    0,
    1,
  );

  const neutralSym = 0.25;
  const neutralPara = 0.25;
  const dSym = sym - neutralSym;
  const dPara = para - neutralPara;

  const heartRateFactor = clamp(
    1 + 0.7 * dSym - 0.38 * dPara,
    0.36,
    1.85,
  );
  const contractilityFactor = clamp(1 + 0.55 * dSym, 0.55, 1.7);
  const resistanceFactor = clamp(1 + 0.65 * dSym, 0.6, 1.9);
  const pulmonaryResistanceFactor = clamp(1 + 0.25 * dSym, 0.75, 1.3);
  const venousToneEffective = clamp(params.venousTone + 0.35 * dSym, 0, 1.25);

  return {
    effectiveSympathetic: sym,
    effectiveParasympathetic: para,
    baroreflexSignal,
    baroreflexError: error,
    baroreflexActive: active,
    heartRateFactor,
    contractilityFactor,
    resistanceFactor,
    pulmonaryResistanceFactor,
    venousToneEffective,
  };
}
