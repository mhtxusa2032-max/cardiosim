import type { CardiovascularParameters, ModelFidelity } from '@/engine/types';
import { runSteadyAnalysis } from '@/engine/analysis';
import type { ExperimentRunResult } from '@/data/experiments';
import type { EngineConfigSnapshot, EntryDelta, NotebookEntry } from '@/types/notebook';
import { formatDateTime, uid } from '@/utils/format';

export function modelLabel(fidelity: ModelFidelity): string {
  return fidelity === 'coupled'
    ? 'Level 2 · Coupled four-chamber 0D model · RK4'
    : 'Level 1 · Lumped 0D model · RK4';
}

const GENERAL_LIMITATION =
  'CardioSim is an educational 0D model. Outputs are simulated, not measured. Do not use them for diagnosis or treatment decisions.';

export function buildStateEntry(options: {
  title: string;
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  scenarioId?: string;
  notes?: string;
  tags?: string[];
}): NotebookEntry {
  const analysis = runSteadyAnalysis(options.params, options.fidelity);
  const now = new Date().toISOString();
  const config: EngineConfigSnapshot = {
    params: { ...options.params },
    fidelity: options.fidelity,
    scenarioId: options.scenarioId,
  };
  return {
    id: uid('note'),
    title: options.title.trim() || `Saved state · ${formatDateTime(now)}`,
    kind: 'state',
    createdAt: now,
    updatedAt: now,
    tags: options.tags ?? ['saved-state', ...(options.scenarioId && options.scenarioId !== 'baseline' ? [options.scenarioId] : [])],
    question: 'What steady-state outputs does this saved model configuration produce?',
    hypothesis: 'No experimental hypothesis — this is a saved reference configuration.',
    independentVariable: 'None (configuration snapshot)',
    dependentVariable: 'Full steady-state model output',
    controlledVariables: 'All parameters are fixed at the values stored in the configuration.',
    model: modelLabel(options.fidelity),
    experimentalConfig: config,
    changes: [],
    result: analysis.snapshot,
    waveforms: analysis.waveforms,
    deltas: [],
    equations: ['cardiac-output', 'stroke-volume', 'mean-arterial-pressure'],
    interpretation:
      `This entry records a reproducible steady-state run. The engine reports cardiac output ${analysis.snapshot.cardiac.cardiacOutput.toFixed(2)} L/min, ` +
      `arterial pressure ${analysis.snapshot.cardiac.sbp.toFixed(0)}/${analysis.snapshot.cardiac.dbp.toFixed(0)} mmHg, ` +
      `and oxygen delivery ${analysis.snapshot.oxygen.do2.toFixed(0)} mL/min for the stored inputs. Restore the configuration to reproduce the same values.`,
    limitations: GENERAL_LIMITATION,
    conclusion: '',
    notes: options.notes ?? '',
  };
}

export function buildExperimentEntry(
  run: ExperimentRunResult,
  options?: { title?: string; notes?: string; tags?: string[] },
): NotebookEntry {
  const now = new Date().toISOString();
  const exp = run.experiment;
  const baselineConfig: EngineConfigSnapshot = {
    params: { ...run.baselineConfig },
    fidelity: 'coupled',
  };
  const experimentalConfig: EngineConfigSnapshot = {
    params: { ...run.experimentalConfig },
    fidelity: 'coupled',
  };
  const deltas: EntryDelta[] = run.deltas.map((d) => ({
    metric: d.metric,
    label: d.label,
    unit: d.unit,
    baseline: d.baseline,
    experimental: d.experimental,
    absolute: d.absolute,
    percent: d.percent,
    digits: d.digits,
  }));
  return {
    id: uid('note'),
    title: options?.title?.trim() || exp.title,
    kind: 'experiment',
    createdAt: now,
    updatedAt: now,
    tags: options?.tags ?? ['experiment', exp.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')],
    question: exp.question,
    hypothesis: exp.hypothesis,
    independentVariable: exp.independentVariable,
    dependentVariable: exp.dependentVariable,
    controlledVariables: exp.controlledVariables,
    model: modelLabel('coupled'),
    baselineConfig,
    experimentalConfig,
    changes: run.changes.map((c) => ({
      label: c.label,
      from: c.from,
      to: c.to,
      unit: c.unit,
    })),
    result: run.experimental,
    baselineResult: run.baseline,
    waveforms: run.experimentalWaveforms,
    baselineWaveforms: run.baselineWaveforms,
    deltas,
    equations: exp.equationIds,
    interpretation: run.interpretation,
    limitations: exp.limitations.map((l) => `• ${l}`).join('\n') + `\n• ${GENERAL_LIMITATION}`,
    conclusion: '',
    notes: options?.notes ?? '',
    sourceExperimentId: exp.id,
  };
}
