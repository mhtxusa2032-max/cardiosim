import type {
  CardiovascularParameters,
  CycleWaveforms,
  ModelFidelity,
  SimulationSnapshot,
} from '@/engine/types';

export type EntryKind = 'experiment' | 'state' | 'custom';

export interface EngineConfigSnapshot {
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  scenarioId?: string;
}

export interface EntryDelta {
  metric: string;
  label: string;
  unit: string;
  baseline: number;
  experimental: number;
  absolute: number;
  percent: number;
  digits: number;
}

export interface NotebookEntry {
  id: string;
  title: string;
  kind: EntryKind;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  question: string;
  hypothesis: string;
  independentVariable: string;
  dependentVariable: string;
  controlledVariables: string;
  model: string;
  baselineConfig?: EngineConfigSnapshot;
  experimentalConfig: EngineConfigSnapshot;
  changes: { label: string; from: string; to: string; unit: string }[];
  result: SimulationSnapshot;
  baselineResult?: SimulationSnapshot;
  waveforms?: CycleWaveforms;
  baselineWaveforms?: CycleWaveforms;
  deltas: EntryDelta[];
  equations: string[];
  interpretation: string;
  limitations: string;
  conclusion: string;
  notes: string;
  sourceExperimentId?: string;
}
