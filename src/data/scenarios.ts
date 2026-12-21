import type { CardiovascularParameters } from '@/engine/types';
import { DEFAULT_PARAMETERS } from '@/engine/parameters';

export interface Scenario {
  id: string;
  name: string;
  shortName: string;
  description: string;
  changes: Partial<CardiovascularParameters>;
  controlledVariables?: string[];
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'baseline',
    name: 'Resting baseline',
    shortName: 'Baseline',
    description:
      'Resting adult inputs with coupled four-chamber mechanics and baroreflex feedback enabled.',
    changes: {},
  },
  {
    id: 'exercise',
    name: 'Dynamic exercise',
    shortName: 'Exercise',
    description:
      'Higher intrinsic rate, stronger contractility, sympathetic activation, reduced systemic resistance, and increased oxygen demand.',
    changes: {
      heartRate: 100,
      contractility: 1.3,
      sympatheticTone: 0.65,
      parasympatheticTone: 0.08,
      systemicResistance: 0.62,
      venousTone: 0.56,
      oxygenConsumption: 800,
    },
  },
  {
    id: 'hemorrhage',
    name: 'Acute volume loss',
    shortName: 'Volume loss',
    description:
      'Circulating volume falls by 500 mL. Baroreflex feedback raises sympathetic tone to defend arterial pressure.',
    changes: {
      bloodVolume: 4500,
    },
  },
  {
    id: 'aortic-stenosis',
    name: 'Aortic stenosis',
    shortName: 'Aortic stenosis',
    description:
      'Moderate-severe aortic valve narrowing increases forward resistance and left ventricular afterload.',
    changes: {
      aorticStenosis: 0.65,
    },
  },
  {
    id: 'mitral-regurgitation',
    name: 'Valve regurgitation',
    shortName: 'Regurgitation',
    description:
      'A leaky valve model adds reverse flow down adverse pressure gradients and produces volume overload.',
    changes: {
      valveRegurgitation: 0.25,
    },
  },
  {
    id: 'anemia',
    name: 'Anemia (low hemoglobin)',
    shortName: 'Anemia',
    description:
      'Hemoglobin falls to 9 g/dL. Oxygen-carrying capacity decreases while mechanics are unchanged at baseline.',
    changes: {
      hemoglobin: 9,
    },
  },
  {
    id: 'altitude',
    name: 'High-altitude hypoxia',
    shortName: 'Hypoxia',
    description:
      'Arterial oxygen tension falls to 55 mmHg; saturation and content are derived from the shifted dissociation curve.',
    changes: {
      paO2: 55,
    },
  },
];

export function getScenario(id: string): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

export function scenarioParameters(scenarioId: string): CardiovascularParameters {
  const scenario = getScenario(scenarioId);
  return { ...DEFAULT_PARAMETERS, ...scenario.changes };
}
