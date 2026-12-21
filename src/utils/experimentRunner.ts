import {
  computeExperimentDeltas,
  getExperimentBaselineConfig,
  getExperimentConfig,
  describeChanges,
  type ExperimentDefinition,
  type ExperimentRunResult,
} from '@/data/experiments';
import {
  runSteadyAnalysis,
  type AnalysisResult,
} from '@/engine/analysis';
import type { CardiovascularParameters, ModelFidelity } from '@/engine/types';

const steadyCache = new Map<string, AnalysisResult>();

/** Cached steady-state run (10 s warm-up + aligned cycle) used by comparisons. */
export function runSteadyCached(
  params: CardiovascularParameters,
  fidelity: ModelFidelity,
): AnalysisResult {
  const key = `${fidelity}|${JSON.stringify(params)}`;
  const cached = steadyCache.get(key);
  if (cached) return cached;
  const result = runSteadyAnalysis(params, fidelity);
  if (steadyCache.size >= 32) {
    const oldest = steadyCache.keys().next().value;
    if (oldest !== undefined) steadyCache.delete(oldest);
  }
  steadyCache.set(key, result);
  return result;
}

/** Run a library experiment from its own baseline and experimental configurations. */
export function runExperiment(exp: ExperimentDefinition): ExperimentRunResult {
  const baselineConfig = getExperimentBaselineConfig(exp);
  const experimentalConfig = getExperimentConfig(exp);
  const baseline = runSteadyAnalysis(baselineConfig, 'coupled');
  const experimental = runSteadyAnalysis(experimentalConfig, 'coupled');
  const deltas = computeExperimentDeltas(
    baseline.snapshot,
    experimental.snapshot,
    exp.dependentMetrics,
  );
  const changes = describeChanges(baselineConfig, experimentalConfig);
  const interpretation = [exp.interpret(baseline.snapshot, experimental.snapshot), exp.interpretationNotes]
    .filter(Boolean)
    .join('\n\n');
  return {
    experiment: exp,
    baseline: baseline.snapshot,
    experimental: experimental.snapshot,
    baselineWaveforms: baseline.waveforms,
    experimentalWaveforms: experimental.waveforms,
    baselineConfig,
    experimentalConfig,
    changes,
    interpretation,
    deltas,
  };
}
