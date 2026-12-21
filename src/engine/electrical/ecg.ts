import type {
  CardiovascularParameters,
  ConductionActivation,
  EcgSnapshot,
} from '../types';
import type { CardiacTiming } from '../cardiac/elastance';
import { clamp, deterministicNoise, wrapDelta } from '../math';

function gaussian(x: number, sigma: number): number {
  return Math.exp(-0.5 * (x / sigma) ** 2);
}

/**
 * Synthetic educational ECG generator, synchronized to the simulation clock.
 * It is intentionally separate from the mechanical equations: the QRS is
 * placed at ventricular activation onset, with P and T waves positioned by
 * the PR and QT intervals. It cannot diagnose cardiac conditions.
 */
export function computeEcg(
  params: CardiovascularParameters,
  timing: CardiacTiming,
  time: number,
  beatIndex: number,
): EcgSnapshot {
  const t = timing.cycleTime;
  const period = timing.period;

  const dP = wrapDelta(t - timing.pTime, period);
  const dQrs = wrapDelta(t - timing.qrsTime, period);
  const dT = wrapDelta(t - timing.tTime, period);

  const pWave = 0.13 * gaussian(dP, 0.024);
  const qWave = -0.085 * gaussian(dQrs + 0.021, 0.0065);
  const rWave = 1.15 * gaussian(dQrs, 0.0085);
  const sWave = -0.22 * gaussian(dQrs - 0.023, 0.008);
  const tSigma = 0.046 + 0.022 * clamp(params.qtInterval / 0.38, 0.7, 1.4);
  const tWave = 0.28 * gaussian(dT, tSigma);

  const amplitude = clamp(params.ecgAmplitude, 0.1, 3);
  const waves = { p: pWave, q: qWave, r: rWave, s: sWave, t: tWave };
  const waveSum = pWave + qWave + rWave + sWave + tWave;
  const noiseValue = deterministicNoise(Math.floor(time * 250) + beatIndex * 7919 + 1.37);
  const noise = clamp(params.ecgNoise, 0, 0.5) * noiseValue;

  return {
    value: waveSum * amplitude + noise,
    p: pWave * amplitude,
    q: qWave * amplitude,
    r: rWave * amplitude,
    s: sWave * amplitude,
    t: tWave * amplitude,
    noise,
    beatPhase: timing.cyclePhase,
    beatTime: t,
    period,
    qrsTime: timing.qrsTime,
    pTime: timing.pTime,
    tTime: timing.tTime,
    noiseValue,
  };
}

/**
 * Conduction system activation map (0–1) for animated visualization.
 * Timings are relative to the QRS so that Electrical Activity remains
 * synchronized with the mechanical cycle through the shared clock.
 */
export function computeConduction(
  timing: CardiacTiming,
): ConductionActivation {
  const t = timing.cycleTime;
  const period = timing.period;
  const d = (time: number) => wrapDelta(t - time, period);

  const saNode = gaussian(d(timing.pTime - 0.055), 0.03);
  const atria = gaussian(d(timing.pTime), 0.05);
  const avNode = gaussian(d(timing.qrsTime - 0.075), 0.038);
  const his = gaussian(d(timing.qrsTime - 0.04), 0.022);
  const bundleBranches = gaussian(d(timing.qrsTime - 0.02), 0.016);
  const purkinje = gaussian(d(timing.qrsTime + 0.002), 0.018);
  const ventricularDepol = gaussian(d(timing.qrsTime + 0.012), 0.034);
  const plateau = 0.42 * gaussian(d(timing.qrsTime + 0.2), 0.09);
  const ventricles = clamp(ventricularDepol + plateau, 0, 1);

  return {
    saNode: clamp(saNode, 0, 1),
    atria: clamp(atria, 0, 1),
    avNode: clamp(avNode, 0, 1),
    his: clamp(his, 0, 1),
    bundleBranches: clamp(bundleBranches, 0, 1),
    purkinje: clamp(purkinje, 0, 1),
    ventricles,
  };
}
