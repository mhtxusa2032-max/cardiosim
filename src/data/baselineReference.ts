import { DEFAULT_PARAMETERS } from '@/engine/parameters';
import { runSteadyAnalysis, type AnalysisResult } from '@/engine/analysis';

let cached: AnalysisResult | null = null;

/**
 * Steady-state resting baseline analysis (snapshot + one aligned cycle).
 * Computed once on first use from the same engine as every other reading.
 */
export function getBaselineAnalysis(): AnalysisResult {
  if (!cached) {
    cached = runSteadyAnalysis(DEFAULT_PARAMETERS, 'coupled');
  }
  return cached;
}
