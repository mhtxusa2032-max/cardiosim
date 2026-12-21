import type { HistorySample, SimulationSnapshot } from '@/engine/types';

export type OverviewMetricId = 'hr' | 'co' | 'sv' | 'sbp' | 'dbp' | 'map';

export interface OverviewMetricDef {
  id: OverviewMetricId;
  label: string;
  shortLabel: string;
  unit: string;
  digits: number;
  color: string;
  historyKey: keyof Pick<
    HistorySample,
    'hr' | 'co' | 'sv' | 'sbp' | 'dbp' | 'map'
  >;
  value: (s: SimulationSnapshot) => number;
  description: string;
  equation: string;
  equationId: string;
  detail: string;
}

export const OVERVIEW_METRICS: OverviewMetricDef[] = [
  {
    id: 'hr',
    label: 'Heart rate',
    shortLabel: 'HR',
    unit: 'bpm',
    digits: 0,
    color: '#8FBEF2',
    historyKey: 'hr',
    value: (s) => s.cardiac.heartRate,
    description: 'Beats per minute.',
    equation: 'HR = 60 / T',
    equationId: 'ecg-rate-sync',
    detail:
      'The effective rate after baroreflex and autonomic modulation. It is shared by the ECG, cardiac cycle animation, and all output calculations.',
  },
  {
    id: 'co',
    label: 'Cardiac output',
    shortLabel: 'CO',
    unit: 'L/min',
    digits: 2,
    color: '#43C6A1',
    historyKey: 'co',
    value: (s) => s.cardiac.cardiacOutput,
    description: 'Blood pumped per minute.',
    equation: 'CO = HR × SV / 1000',
    equationId: 'cardiac-output',
    detail:
      'Net forward output of the left ventricle over the last beat, multiplied by the effective heart rate. Oxygen delivery uses this same value.',
  },
  {
    id: 'sv',
    label: 'Stroke volume',
    shortLabel: 'SV',
    unit: 'mL',
    digits: 1,
    color: '#F06469',
    historyKey: 'sv',
    value: (s) => s.cardiac.strokeVolume,
    description: 'Blood pumped per beat.',
    equation: 'SV = EDV − ESV',
    equationId: 'stroke-volume',
    detail:
      'Forward volume ejected in one beat, measured from net aortic flow. With competent valves it equals EDV − ESV; with regurgitation the difference is regurgitant volume.',
  },
  {
    id: 'sbp',
    label: 'Systolic pressure',
    shortLabel: 'SBP',
    unit: 'mmHg',
    digits: 1,
    color: '#F58F93',
    historyKey: 'sbp',
    value: (s) => s.cardiac.sbp,
    description: 'Peak arterial pressure.',
    equation: 'SBP = max P_sa(t)',
    equationId: 'mean-arterial-pressure',
    detail:
      'Highest systemic arterial pressure in the last completed beat. It depends on stroke volume, ejection velocity, arterial compliance, and wave-free afterload in this 0D model.',
  },
  {
    id: 'dbp',
    label: 'Diastolic pressure',
    shortLabel: 'DBP',
    unit: 'mmHg',
    digits: 1,
    color: '#5799E8',
    historyKey: 'dbp',
    value: (s) => s.cardiac.dbp,
    description: 'Minimum arterial pressure.',
    equation: 'DBP = min P_sa(t)',
    equationId: 'mean-arterial-pressure',
    detail:
      'Lowest systemic arterial pressure in the last beat, reached during diastole as the elastic arteries recoil and blood runs off through the peripheral resistance.',
  },
  {
    id: 'map',
    label: 'Mean arterial pressure',
    shortLabel: 'MAP',
    unit: 'mmHg',
    digits: 1,
    color: '#E8B45B',
    historyKey: 'map',
    value: (s) => s.cardiac.map,
    description: 'Time-averaged pressure.',
    equation: 'MAP = (1/T) ∫ P_sa dt',
    equationId: 'mean-arterial-pressure',
    detail:
      'Time average of the systemic arterial pressure waveform over the last beat. The simplified estimate CO × SVR + CVP is shown next to it in Hemodynamics.',
  },
];

export const METRIC_CARD_BY_ID = Object.fromEntries(
  OVERVIEW_METRICS.map((m) => [m.id, m]),
) as Record<OverviewMetricId, OverviewMetricDef>;
