import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMETERS, PARAMETER_DEFS } from '@/engine/parameters';
import { parseNotebookImport, sanitizeNotebookEntry } from '@/utils/notebookImport';

function makeSnapshot() {
  return {
    cardiac: {
      heartRate: 72,
      strokeVolume: 70,
      cardiacOutput: 5,
      ejectionFraction: 58,
      sbp: 120,
      dbp: 80,
      map: 93,
      pulsePressure: 40,
      edv: 120,
      esv: 50,
      endDiastolicPressure: 8,
      endSystolicPressure: 120,
      strokeWork: 1.2,
      meanPulmonaryArteryPressure: 15,
    },
    derived: {
      svrCalculated: 1000,
      svr: 1.05,
      pvrCalculated: 80,
      cardiacPower: 1.1,
      ratePressureProduct: 8600,
    },
    oxygen: { do2: 980, caO2: 19.8, oer: 0.25, svO2: 0.72, saO2: 0.98 },
    parameters: { ...DEFAULT_PARAMETERS },
  };
}

function makeEntry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'note-1',
    title: 'Exercise test',
    kind: 'experiment',
    createdAt: '2026-01-02T03:04:05.000Z',
    updatedAt: '2026-01-02T03:04:05.000Z',
    tags: ['experiment', 'cardiac'],
    question: 'How does exercise change cardiac output?',
    hypothesis: 'Cardiac output rises.',
    independentVariable: 'Heart rate',
    dependentVariable: 'Cardiac output',
    controlledVariables: 'Contractility',
    model: 'Level 2 · Coupled',
    experimentalConfig: {
      params: { ...DEFAULT_PARAMETERS, heartRate: 100 },
      fidelity: 'coupled',
      scenarioId: 'exercise',
    },
    changes: [{ label: 'Heart rate', from: '72', to: '100', unit: 'bpm' }],
    result: makeSnapshot(),
    waveforms: {
      time: [0, 1],
      cycleFraction: [0, 1],
      duration: 1,
      pLv: [5, 120],
      pAorta: [80, 120],
      pLa: [8, 10],
      pRa: [3, 4],
      pRv: [15, 20],
      pPa: [12, 18],
      vLv: [120, 50],
      vRv: [120, 50],
      flowAortic: [0, 300],
      flowMitral: [0, 250],
      ecg: [0, 1],
      phases: ['ventricular-filling', 'ventricular-ejection'],
    },
    deltas: [
      {
        metric: 'cardiacOutput',
        label: 'Cardiac output',
        unit: 'L/min',
        baseline: 5,
        experimental: 7,
        absolute: 2,
        percent: 40,
        digits: 2,
      },
    ],
    equations: ['cardiac-output'],
    interpretation: 'Cardiac output rose.',
    limitations: 'Educational model only.',
    conclusion: '',
    notes: 'Saved for review.',
    ...overrides,
  };
}

describe('notebook import parser', () => {
  it('parses a full notebook export', () => {
    const text = JSON.stringify({
      schemaVersion: 1,
      app: 'CardioSim',
      entries: [makeEntry(), makeEntry({ id: 'note-2', title: 'Second record' })],
    });
    const result = parseNotebookImport(text);
    expect(result.total).toBe(2);
    expect(result.invalid).toBe(0);
    expect(result.entries.map((entry) => entry.id)).toEqual(['note-1', 'note-2']);
    expect(result.entries[0].experimentalConfig.params.heartRate).toBe(100);
    expect(result.entries[0].waveforms?.pLv).toEqual([5, 120]);
    expect(result.entries[0].deltas[0].percent).toBe(40);
  });

  it('parses a single-record export and a raw record', () => {
    const single = JSON.stringify({ schemaVersion: 1, app: 'CardioSim', entry: makeEntry() });
    expect(parseNotebookImport(single).entries).toHaveLength(1);

    const raw = JSON.stringify(makeEntry());
    expect(parseNotebookImport(raw).entries).toHaveLength(1);
  });

  it('rejects files that are not CardioSim v1 notebook exports', () => {
    expect(() => parseNotebookImport('')).toThrow(/empty/i);
    expect(() => parseNotebookImport('{not json')).toThrow(/not valid JSON/i);
    expect(() => parseNotebookImport('[]')).toThrow(/not a CardioSim notebook export/i);
    expect(() =>
      parseNotebookImport(JSON.stringify({ app: 'OtherApp', entries: [] })),
    ).toThrow(/not a CardioSim notebook export/i);
    expect(() =>
      parseNotebookImport(JSON.stringify({ app: 'CardioSim', schemaVersion: 2, entries: [] })),
    ).toThrow(/unsupported schema version/i);
    expect(() =>
      parseNotebookImport(JSON.stringify({ app: 'CardioSim', schemaVersion: 1, foo: true })),
    ).toThrow(/does not contain any notebook records/i);
  });

  it('skips invalid records but keeps valid ones', () => {
    const text = JSON.stringify({
      app: 'CardioSim',
      schemaVersion: 1,
      entries: [
        makeEntry(),
        { id: 'bad', title: 'Missing result', kind: 'state' },
        makeEntry({ id: '', title: 'No id' }),
        makeEntry({ id: 'bad-kind', kind: 'mystery' }),
      ],
    });
    const result = parseNotebookImport(text);
    expect(result.total).toBe(4);
    expect(result.invalid).toBe(3);
    expect(result.entries.map((entry) => entry.id)).toEqual(['note-1']);
  });

  it('normalizes inputs, drops malformed attachments, and fills safe defaults', () => {
    const entry = sanitizeNotebookEntry(
      makeEntry({
        tags: ['Cardiac', 12, '  '],
        createdAt: 'not-a-date',
        experimentalConfig: {
          params: { ...DEFAULT_PARAMETERS, heartRate: 9999, unknownKey: 7 },
          fidelity: 'coupled',
          scenarioId: 'exercise',
        },
        waveforms: { cycleFraction: [0, 1], pLv: 'broken' },
        deltas: [{ metric: 'map', label: 'MAP', unit: 'mmHg' }],
        equations: ['cardiac-output', null],
        model: '',
      }),
    );
    expect(entry).not.toBeNull();
    expect(entry?.experimentalConfig.params.heartRate).toBe(PARAMETER_DEFS.heartRate.max);
    expect(entry?.experimentalConfig.params).not.toHaveProperty('unknownKey');
    expect(entry?.waveforms).toBeUndefined();
    expect(entry?.deltas).toEqual([]);
    expect(entry?.tags).toEqual(['Cardiac']);
    expect(entry?.equations).toEqual(['cardiac-output']);
    expect(entry?.model.length).toBeGreaterThan(0);
    expect(Number.isFinite(Date.parse(entry?.createdAt ?? ''))).toBe(true);
  });

  it('rejects entries with missing core metrics or a bad configuration', () => {
    const snapshot = makeSnapshot();
    expect(
      sanitizeNotebookEntry(
        makeEntry({ result: { ...snapshot, cardiac: { ...snapshot.cardiac, map: undefined } } }),
      ),
    ).toBeNull();
    expect(
      sanitizeNotebookEntry(
        makeEntry({ experimentalConfig: { params: DEFAULT_PARAMETERS, fidelity: 'invalid' } }),
      ),
    ).toBeNull();
    expect(sanitizeNotebookEntry(makeEntry({ result: null }))).toBeNull();
  });
});
