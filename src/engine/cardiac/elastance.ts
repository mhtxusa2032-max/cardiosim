import type {
  CardiovascularParameters,
  EffectiveState,
  ModelFidelity,
} from '../types';
import {
  atrialActivation,
  clamp,
  systolicFractions,
  ventricularActivation,
} from '../math';

export interface CardiacTiming {
  period: number;
  cyclePhase: number;
  cycleTime: number;
  heartRate: number;
  systolic: { start: number; peak: number; end: number };
  qrsTime: number;
  prEffective: number;
  atrialStartRel: number;
  atrialDuration: number;
  atrialActivation: number;
  ventricularActivation: number;
  pTime: number;
  tTime: number;
  rrInterval: number;
}

export function computeCardiacTiming(
  time: number,
  heartRate: number,
  prInterval: number,
  qtInterval: number,
): CardiacTiming {
  const period = 60 / clamp(heartRate, 20, 240);
  const cyclePhase = ((time % period) + period) % period / period;
  const cycleTime = cyclePhase * period;
  const systolic = systolicFractions(heartRate);
  const qrsTime = systolic.start * period;
  // Conduction time shortens modestly as rate rises (rate-dependent PR).
  const prScale = clamp((0.833 / period) ** 0.35, 0.72, 1.12);
  const prEffective = clamp(prInterval * prScale, 0.07, 0.3);
  const atrial = atrialActivation(cycleTime, period, qrsTime, prEffective);
  const eAct = ventricularActivation(
    cyclePhase,
    systolic.start,
    systolic.peak,
    systolic.end,
  );
  const pTime = qrsTime - prEffective;
  const tOffset = Math.max(0.15, qtInterval - 0.1);
  const tTime = qrsTime + tOffset;
  return {
    period,
    cyclePhase,
    cycleTime,
    heartRate,
    systolic,
    qrsTime,
    prEffective,
    atrialStartRel: ((atrial.startRel % period) + period) % period,
    atrialDuration: atrial.duration,
    atrialActivation: atrial.activation,
    ventricularActivation: eAct,
    pTime,
    tTime,
    rrInterval: period,
  };
}

export interface ElastanceOutput {
  ra: number;
  la: number;
  rv: number;
  lv: number;
  activation: { ra: number; la: number; rv: number; lv: number };
}

/**
 * Four-chamber time-varying elastance.
 * In Level 1 (lumped), the atria are passive reservoirs and the active atrial
 * kick is disabled. In Level 2 (coupled), all four chambers contract.
 */
export function computeElastances(
  params: CardiovascularParameters,
  fidelity: ModelFidelity,
  timing: CardiacTiming,
  effective: Pick<EffectiveState, 'lvElastanceMin' | 'lvElastanceMax' | 'rvElastanceMin' | 'rvElastanceMax'>,
): ElastanceOutput {
  const ePassiveAtria = 0.07;
  const eActiveAtria = 0.27;
  const eAtria =
    fidelity === 'coupled'
      ? ePassiveAtria + (eActiveAtria - ePassiveAtria) * timing.atrialActivation
      : ePassiveAtria;

  const eLv =
    effective.lvElastanceMin +
    (effective.lvElastanceMax - effective.lvElastanceMin) * timing.ventricularActivation;
  const eRv =
    effective.rvElastanceMin +
    (effective.rvElastanceMax - effective.rvElastanceMin) * timing.ventricularActivation;

  return {
    ra: eAtria,
    la: eAtria,
    rv: eRv,
    lv: eLv,
    activation: {
      ra: fidelity === 'coupled' ? timing.atrialActivation : 0,
      la: fidelity === 'coupled' ? timing.atrialActivation : 0,
      rv: timing.ventricularActivation,
      lv: timing.ventricularActivation,
    },
  };
}

/**
 * End-systolic and end-diastolic elastance derived from parameters and
 * autonomic/baroreflex modulation.
 */
export function elastanceBounds(params: CardiovascularParameters, contractilityEff: number) {
  const compliance = Math.max(0.2, params.ventricularCompliance);
  return {
    lvElastanceMax: 2.72 * contractilityEff,
    lvElastanceMin: 0.075 / compliance,
    rvElastanceMax: 0.86 * contractilityEff,
    rvElastanceMin: 0.05 / compliance,
  };
}

/** Chamber pressure from elastance and volume, clamped at zero. */
export function chamberPressure(elastance: number, volume: number, unstressedVolume: number): number {
  return Math.max(0, elastance * (volume - unstressedVolume));
}
