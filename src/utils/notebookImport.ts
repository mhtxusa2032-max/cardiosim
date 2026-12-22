import type {
  CardiovascularParameters,
  CycleWaveforms,
  ModelFidelity,
  SimulationSnapshot,
} from '@/engine/types';
import { normalizeParameters } from '@/engine/parameters';
import { modelLabel } from '@/utils/modelLabel';
import type {
  EngineConfigSnapshot,
  EntryDelta,
  EntryKind,
  NotebookEntry,
} from '@/types/notebook';

export const MAX_NOTEBOOK_IMPORT_CHARS = 20 * 1024 * 1024;

const ENTRY_KINDS: EntryKind[] = ['experiment', 'state', 'custom'];

const REQUIRED_SNAPSHOT_METRICS: Record<string, string[]> = {
  cardiac: [
    'heartRate',
    'strokeVolume',
    'cardiacOutput',
    'ejectionFraction',
    'sbp',
    'dbp',
    'map',
    'pulsePressure',
    'edv',
    'esv',
    'endDiastolicPressure',
    'endSystolicPressure',
    'strokeWork',
    'meanPulmonaryArteryPressure',
  ],
  derived: ['svrCalculated', 'svr', 'pvrCalculated', 'cardiacPower', 'ratePressureProduct'],
  oxygen: ['do2', 'caO2', 'oer', 'svO2', 'saO2'],
};

const WAVEFORM_ARRAY_KEYS: (keyof CycleWaveforms)[] = [
  'time',
  'cycleFraction',
  'pLv',
  'pAorta',
  'pLa',
  'pRa',
  'pRv',
  'pPa',
  'vLv',
  'vRv',
  'flowAortic',
  'flowMitral',
  'ecg',
];

type Dict = Record<string, unknown>;

function isRecord(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function stringArray(value: unknown, limit = 100): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, limit);
}

function sanitizeConfig(raw: unknown): EngineConfigSnapshot | null {
  if (!isRecord(raw)) return null;
  const fidelity: ModelFidelity | null =
    raw.fidelity === 'coupled' || raw.fidelity === 'lumped' ? raw.fidelity : null;
  if (!fidelity || !isRecord(raw.params)) return null;
  const config: EngineConfigSnapshot = {
    params: normalizeParameters(raw.params as unknown as CardiovascularParameters),
    fidelity,
  };
  if (typeof raw.scenarioId === 'string' && raw.scenarioId.trim().length > 0) {
    config.scenarioId = raw.scenarioId.trim();
  }
  return config;
}

function sanitizeSnapshot(
  raw: unknown,
  fallbackParams: CardiovascularParameters,
): SimulationSnapshot | null {
  if (!isRecord(raw)) return null;
  for (const [group, keys] of Object.entries(REQUIRED_SNAPSHOT_METRICS)) {
    const values = raw[group];
    if (!isRecord(values)) return null;
    for (const key of keys) {
      if (!isFiniteNumber(values[key])) return null;
    }
  }
  return {
    ...(raw as unknown as SimulationSnapshot),
    parameters: isRecord(raw.parameters)
      ? normalizeParameters(raw.parameters as unknown as CardiovascularParameters)
      : { ...fallbackParams },
  };
}

function sanitizeWaveforms(raw: unknown): CycleWaveforms | undefined {
  if (!isRecord(raw) || !isFiniteNumber(raw.duration)) return undefined;
  for (const key of WAVEFORM_ARRAY_KEYS) {
    const series = raw[key];
    if (!Array.isArray(series) || !series.every(isFiniteNumber)) return undefined;
  }
  if (!Array.isArray(raw.phases)) return undefined;
  return raw as unknown as CycleWaveforms;
}

function sanitizeChanges(raw: unknown): NotebookEntry['changes'] {
  if (!Array.isArray(raw)) return [];
  const changes: NotebookEntry['changes'] = [];
  for (const item of raw) {
    if (
      isRecord(item) &&
      typeof item.label === 'string' &&
      typeof item.from === 'string' &&
      typeof item.to === 'string' &&
      typeof item.unit === 'string'
    ) {
      changes.push({ label: item.label, from: item.from, to: item.to, unit: item.unit });
    }
  }
  return changes;
}

function sanitizeDeltas(raw: unknown): EntryDelta[] {
  if (!Array.isArray(raw)) return [];
  const deltas: EntryDelta[] = [];
  for (const item of raw) {
    if (
      isRecord(item) &&
      typeof item.metric === 'string' &&
      typeof item.label === 'string' &&
      typeof item.unit === 'string' &&
      isFiniteNumber(item.baseline) &&
      isFiniteNumber(item.experimental) &&
      isFiniteNumber(item.absolute) &&
      isFiniteNumber(item.percent) &&
      isFiniteNumber(item.digits)
    ) {
      deltas.push({
        metric: item.metric,
        label: item.label,
        unit: item.unit,
        baseline: item.baseline,
        experimental: item.experimental,
        absolute: item.absolute,
        percent: item.percent,
        digits: Math.max(0, Math.min(6, Math.round(item.digits))),
      });
    }
  }
  return deltas;
}

/**
 * Validate and rebuild one notebook record from untrusted JSON.
 * Unknown fields are dropped, inputs are normalized, and missing text values
 * fall back to safe defaults. Core result metrics are required.
 */
export function sanitizeNotebookEntry(raw: unknown): NotebookEntry | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const kind = ENTRY_KINDS.includes(raw.kind as EntryKind) ? (raw.kind as EntryKind) : null;
  if (!id || !title || !kind) return null;

  const experimentalConfig = sanitizeConfig(raw.experimentalConfig);
  if (!experimentalConfig) return null;
  const result = sanitizeSnapshot(raw.result, experimentalConfig.params);
  if (!result) return null;

  const baselineConfig = raw.baselineConfig === undefined ? undefined : sanitizeConfig(raw.baselineConfig) ?? undefined;
  const baselineResult =
    raw.baselineResult === undefined
      ? undefined
      : sanitizeSnapshot(raw.baselineResult, baselineConfig?.params ?? experimentalConfig.params) ?? undefined;
  const waveforms = sanitizeWaveforms(raw.waveforms);
  const baselineWaveforms = sanitizeWaveforms(raw.baselineWaveforms);

  const now = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt))
      ? raw.createdAt
      : now;
  const updatedAt =
    typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
      ? raw.updatedAt
      : createdAt;

  const entry: NotebookEntry = {
    id,
    title,
    kind,
    createdAt,
    updatedAt,
    tags: stringArray(raw.tags, 40),
    question: text(raw.question),
    hypothesis: text(raw.hypothesis),
    independentVariable: text(raw.independentVariable),
    dependentVariable: text(raw.dependentVariable),
    controlledVariables: text(raw.controlledVariables),
    model: text(raw.model).trim() || modelLabel(experimentalConfig.fidelity),
    experimentalConfig,
    changes: sanitizeChanges(raw.changes),
    result,
    deltas: sanitizeDeltas(raw.deltas),
    equations: stringArray(raw.equations),
    interpretation: text(raw.interpretation),
    limitations: text(raw.limitations),
    conclusion: text(raw.conclusion),
    notes: text(raw.notes),
  };
  if (baselineConfig) entry.baselineConfig = baselineConfig;
  if (baselineResult) entry.baselineResult = baselineResult;
  if (waveforms) entry.waveforms = waveforms;
  if (baselineWaveforms) entry.baselineWaveforms = baselineWaveforms;
  if (typeof raw.sourceExperimentId === 'string' && raw.sourceExperimentId.trim().length > 0) {
    entry.sourceExperimentId = raw.sourceExperimentId.trim();
  }
  return entry;
}

export interface NotebookImportParseResult {
  entries: NotebookEntry[];
  total: number;
  invalid: number;
}

/**
 * Parse a CardioSim notebook JSON file. Accepts the full-notebook export
 * (entries array), a single-record export (entry object), or one raw record.
 * Throws a user-readable error when the file as a whole cannot be used.
 */
export function parseNotebookImport(input: string): NotebookImportParseResult {
  if (typeof input !== 'string' || input.trim().length === 0) {
    throw new Error('The file is empty.');
  }
  if (input.length > MAX_NOTEBOOK_IMPORT_CHARS) {
    throw new Error('The notebook file is too large. Use a JSON export under 20 MB.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    throw new Error('The file is not valid JSON.');
  }

  if (!isRecord(parsed)) {
    throw new Error('This JSON file is not a CardioSim notebook export.');
  }
  if (parsed.app !== undefined && parsed.app !== 'CardioSim') {
    throw new Error('This JSON file is not a CardioSim notebook export.');
  }
  if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== 1) {
    throw new Error('This notebook file uses an unsupported schema version.');
  }

  let rawEntries: unknown[];
  if (Array.isArray(parsed.entries)) {
    rawEntries = parsed.entries;
  } else if (parsed.entry !== undefined) {
    rawEntries = [parsed.entry];
  } else if (isRecord(parsed.experimentalConfig) && isRecord(parsed.result)) {
    rawEntries = [parsed];
  } else {
    throw new Error('This JSON file does not contain any notebook records.');
  }

  const entries: NotebookEntry[] = [];
  let invalid = 0;
  for (const raw of rawEntries) {
    const entry = sanitizeNotebookEntry(raw);
    if (entry) entries.push(entry);
    else invalid += 1;
  }
  return { entries, total: rawEntries.length, invalid };
}
