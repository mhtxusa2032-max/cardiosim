import type {
  CardiovascularParameters,
  ParameterDefinition,
  ParameterKey,
} from './types';

/**
 * Baseline configuration for a resting adult. These values are educational
 * model inputs, not a clinical reference configuration.
 */
export const DEFAULT_PARAMETERS: CardiovascularParameters = {
  heartRate: 72,
  contractility: 1.0,
  sympatheticTone: 0.25,
  parasympatheticTone: 0.25,
  baroreflexEnabled: true,
  baroreflexGain: 0.8,
  baroreflexSetpoint: 93,
  systemicResistance: 1.05,
  pulmonaryResistance: 0.085,
  arterialCompliance: 1.8,
  venousTone: 0.25,
  bloodVolume: 5000,
  bloodViscosity: 1.0,
  arteriolarRadiusFactor: 1.0,
  ventricularCompliance: 1.0,
  valveRegurgitation: 0,
  aorticStenosis: 0,
  hemoglobin: 15,
  paO2: 95,
  oxygenConsumption: 250,
  temperature: 37,
  ph: 7.4,
  paCO2: 40,
  dpg: 4.7,
  ecgAmplitude: 1.0,
  ecgNoise: 0.025,
  prInterval: 0.16,
  qtInterval: 0.38,
};

export const PARAMETER_DEFS: Record<ParameterKey, ParameterDefinition> = {
  heartRate: {
    key: 'heartRate',
    label: 'Intrinsic heart rate',
    shortLabel: 'HR',
    group: 'Cardiac',
    unit: 'bpm',
    min: 40,
    max: 170,
    step: 1,
    defaultValue: 72,
    description:
      'Sinoatrial node firing rate before autonomic modulation. Effective heart rate also depends on sympathetic and parasympathetic tone.',
    digits: 0,
  },
  contractility: {
    key: 'contractility',
    label: 'Contractility',
    shortLabel: 'Inotropy',
    group: 'Cardiac',
    unit: '× baseline',
    min: 0.4,
    max: 2.0,
    step: 0.01,
    defaultValue: 1.0,
    description:
      'Scales peak ventricular elastance (E_max). Higher values produce stronger contraction at the same filling volume.',
    digits: 2,
  },
  systemicResistance: {
    key: 'systemicResistance',
    label: 'Systemic resistance',
    shortLabel: 'SVR input',
    group: 'Vascular',
    unit: 'mmHg·s/mL',
    min: 0.45,
    max: 2.2,
    step: 0.01,
    defaultValue: 1.05,
    description:
      'Baseline resistance of the systemic vascular bed. Effective resistance also includes blood viscosity, arteriolar radius, and sympathetic tone.',
    digits: 2,
  },
  pulmonaryResistance: {
    key: 'pulmonaryResistance',
    label: 'Pulmonary resistance',
    shortLabel: 'PVR input',
    group: 'Vascular',
    unit: 'mmHg·s/mL',
    min: 0.035,
    max: 0.34,
    step: 0.005,
    defaultValue: 0.085,
    description:
      'Resistance of the pulmonary vascular bed between the pulmonary artery and pulmonary veins.',
    digits: 3,
  },
  arterialCompliance: {
    key: 'arterialCompliance',
    label: 'Arterial compliance',
    shortLabel: 'C_art',
    group: 'Vascular',
    unit: 'mL/mmHg',
    min: 0.6,
    max: 3.4,
    step: 0.02,
    defaultValue: 1.8,
    description:
      'Storage capacity of the systemic arteries. Higher compliance buffers each stroke volume, lowering pulse pressure.',
    digits: 2,
  },
  venousTone: {
    key: 'venousTone',
    label: 'Venous tone',
    shortLabel: 'Venous tone',
    group: 'Volume & blood',
    unit: 'index (0–1)',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.25,
    description:
      'Constriction of the venous reservoir. Higher tone reduces unstressed venous volume and increases venous return.',
    digits: 2,
  },
  bloodVolume: {
    key: 'bloodVolume',
    label: 'Circulating blood volume',
    shortLabel: 'Blood volume',
    group: 'Volume & blood',
    unit: 'mL',
    min: 4200,
    max: 5800,
    step: 25,
    defaultValue: 5000,
    description:
      'Total blood volume distributed across the heart and vascular compartments. Volume is conserved by the solver.',
    digits: 0,
  },
  bloodViscosity: {
    key: 'bloodViscosity',
    label: 'Blood viscosity',
    shortLabel: 'Viscosity',
    group: 'Volume & blood',
    unit: '× baseline',
    min: 0.65,
    max: 2.2,
    step: 0.01,
    defaultValue: 1.0,
    description:
      'Relative viscosity (η/η₀). Resistance scales in proportion to viscosity at a fixed vessel radius.',
    digits: 2,
  },
  arteriolarRadiusFactor: {
    key: 'arteriolarRadiusFactor',
    label: 'Arteriolar radius',
    shortLabel: 'Radius',
    group: 'Vascular',
    unit: '× baseline',
    min: 0.7,
    max: 1.35,
    step: 0.005,
    defaultValue: 1.0,
    description:
      'Relative radius of the resistance arterioles. By Poiseuille’s law, resistance scales with radius⁻⁴.',
    digits: 3,
  },
  ventricularCompliance: {
    key: 'ventricularCompliance',
    label: 'Ventricular compliance',
    shortLabel: 'Compliance',
    group: 'Cardiac',
    unit: '× baseline',
    min: 0.45,
    max: 2.0,
    step: 0.01,
    defaultValue: 1.0,
    description:
      'Diastolic compliance of the ventricles. Higher values lower passive stiffness and allow greater filling at a given pressure.',
    digits: 2,
  },
  valveRegurgitation: {
    key: 'valveRegurgitation',
    label: 'Valve regurgitation',
    shortLabel: 'Regurgitation',
    group: 'Cardiac',
    unit: 'fraction',
    min: 0,
    max: 0.5,
    step: 0.01,
    defaultValue: 0,
    description:
      'Leak across all four valves. Zero gives competent one-way valves; higher values allow reverse flow down an adverse pressure gradient.',
    digits: 2,
  },
  aorticStenosis: {
    key: 'aorticStenosis',
    label: 'Aortic valve obstruction',
    shortLabel: 'Stenosis',
    group: 'Cardiac',
    unit: 'severity (0–1)',
    min: 0,
    max: 0.85,
    step: 0.01,
    defaultValue: 0,
    description:
      'Narrowing of the aortic valve. Forward resistance rises as 1 / (1 − severity)³, increasing ventricular afterload.',
    digits: 2,
  },
  hemoglobin: {
    key: 'hemoglobin',
    label: 'Hemoglobin',
    shortLabel: 'Hb',
    group: 'Oxygen',
    unit: 'g/dL',
    min: 4,
    max: 20,
    step: 0.1,
    defaultValue: 15,
    description:
      'Hemoglobin concentration used to calculate oxygen content. Each gram binds up to 1.34 mL O₂.',
    digits: 1,
  },
  paO2: {
    key: 'paO2',
    label: 'Arterial oxygen tension',
    shortLabel: 'PaO₂',
    group: 'Oxygen',
    unit: 'mmHg',
    min: 30,
    max: 600,
    step: 1,
    defaultValue: 95,
    description:
      'Partial pressure of oxygen in arterial plasma. Arterial saturation is derived from PaO₂ using the shifted Hill equation.',
    digits: 0,
  },
  oxygenConsumption: {
    key: 'oxygenConsumption',
    label: 'Oxygen consumption',
    shortLabel: 'VO₂',
    group: 'Oxygen',
    unit: 'mL/min',
    min: 100,
    max: 2500,
    step: 10,
    defaultValue: 250,
    description:
      'Systemic oxygen uptake used with the Fick principle to derive mixed venous oxygen content.',
    digits: 0,
  },
  temperature: {
    key: 'temperature',
    label: 'Body temperature',
    shortLabel: 'Temp',
    group: 'Oxygen',
    unit: '°C',
    min: 30,
    max: 42,
    step: 0.1,
    defaultValue: 37,
    description:
      'Temperature shifts the oxygen–hemoglobin dissociation curve. Higher temperature raises P₅₀ (right shift).',
    digits: 1,
  },
  ph: {
    key: 'ph',
    label: 'Arterial pH',
    shortLabel: 'pH',
    group: 'Oxygen',
    unit: 'pH units',
    min: 6.9,
    max: 7.7,
    step: 0.01,
    defaultValue: 7.4,
    description:
      'Acidosis (lower pH) shifts the dissociation curve right (Bohr effect), raising P₅₀.',
    digits: 2,
  },
  paCO2: {
    key: 'paCO2',
    label: 'Arterial CO₂',
    shortLabel: 'PaCO₂',
    group: 'Oxygen',
    unit: 'mmHg',
    min: 20,
    max: 80,
    step: 1,
    defaultValue: 40,
    description:
      'Carbon dioxide tension. Higher CO₂ slightly raises P₅₀ and contributes to the Bohr effect.',
    digits: 0,
  },
  dpg: {
    key: 'dpg',
    label: '2,3-BPG',
    shortLabel: '2,3-BPG',
    group: 'Oxygen',
    unit: 'mmol/L',
    min: 2,
    max: 9,
    step: 0.1,
    defaultValue: 4.7,
    description:
      '2,3-bisphosphoglycerate stabilizes deoxyhemoglobin. Higher concentrations shift the curve right.',
    digits: 1,
  },
  sympatheticTone: {
    key: 'sympatheticTone',
    label: 'Sympathetic tone',
    shortLabel: 'Sympathetic',
    group: 'Autonomic',
    unit: 'drive (0–1)',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.25,
    description:
      'Central sympathetic drive. It raises heart rate, contractility, vascular resistance, and venous tone.',
    digits: 2,
  },
  parasympatheticTone: {
    key: 'parasympatheticTone',
    label: 'Parasympathetic tone',
    shortLabel: 'Parasympathetic',
    group: 'Autonomic',
    unit: 'drive (0–1)',
    min: 0,
    max: 1,
    step: 0.01,
    defaultValue: 0.25,
    description:
      'Vagal drive. It slows the sinoatrial node; at higher values it also blunts atrioventricular conduction timing.',
    digits: 2,
  },
  baroreflexEnabled: {
    key: 'baroreflexEnabled',
    label: 'Baroreflex feedback',
    shortLabel: 'Baroreflex',
    group: 'Autonomic',
    unit: '',
    min: 0,
    max: 1,
    step: 1,
    defaultValue: true,
    description:
      'Closed-loop negative feedback: a rise in arterial pressure lowers sympathetic drive and raises parasympathetic drive.',
  },
  baroreflexGain: {
    key: 'baroreflexGain',
    label: 'Baroreflex gain',
    shortLabel: 'Gain',
    group: 'Autonomic',
    unit: '× nominal',
    min: 0.1,
    max: 2.0,
    step: 0.05,
    defaultValue: 0.8,
    description:
      'Strength of the baroreceptor reflex response to the relative error in filtered arterial pressure.',
    digits: 2,
  },
  baroreflexSetpoint: {
    key: 'baroreflexSetpoint',
    label: 'Baroreflex setpoint',
    shortLabel: 'Setpoint',
    group: 'Autonomic',
    unit: 'mmHg',
    min: 70,
    max: 115,
    step: 1,
    defaultValue: 93,
    description:
      'Arterial pressure that the baroreflex treats as its target. Error is (filtered MAP − setpoint) / setpoint.',
    digits: 0,
  },
  ecgAmplitude: {
    key: 'ecgAmplitude',
    label: 'ECG amplitude',
    shortLabel: 'ECG gain',
    group: 'ECG',
    unit: 'mV / nominal mV',
    min: 0.4,
    max: 2,
    step: 0.05,
    defaultValue: 1.0,
    description: 'Scales the synthetic P, QRS, and T waves of the educational ECG generator.',
    digits: 2,
  },
  ecgNoise: {
    key: 'ecgNoise',
    label: 'ECG signal noise',
    shortLabel: 'Noise',
    group: 'ECG',
    unit: 'mV',
    min: 0,
    max: 0.12,
    step: 0.005,
    defaultValue: 0.025,
    description:
      'Amplitude of deterministic synthetic baseline noise. Set to zero for a clean waveform.',
    digits: 3,
  },
  prInterval: {
    key: 'prInterval',
    label: 'PR interval',
    shortLabel: 'PR',
    group: 'ECG',
    unit: 's',
    min: 0.1,
    max: 0.26,
    step: 0.005,
    defaultValue: 0.16,
    description:
      'Time from atrial depolarization (P wave) to ventricular depolarization (QRS). Shortens slightly with heart rate.',
    digits: 3,
  },
  qtInterval: {
    key: 'qtInterval',
    label: 'QT interval',
    shortLabel: 'QT',
    group: 'ECG',
    unit: 's',
    min: 0.28,
    max: 0.48,
    step: 0.005,
    defaultValue: 0.38,
    description:
      'Time from QRS onset to the end of the T wave. It sets the timing of ventricular repolarization.',
    digits: 3,
  },
};

export const PARAMETER_KEYS = Object.keys(PARAMETER_DEFS) as ParameterKey[];

export const SIMULATION_PARAMETER_KEYS: ParameterKey[] = [
  'heartRate',
  'contractility',
  'systemicResistance',
  'pulmonaryResistance',
  'arterialCompliance',
  'venousTone',
  'bloodVolume',
  'bloodViscosity',
  'arteriolarRadiusFactor',
  'ventricularCompliance',
  'valveRegurgitation',
  'aorticStenosis',
  'hemoglobin',
  'paO2',
  'oxygenConsumption',
  'temperature',
  'ph',
  'paCO2',
  'dpg',
  'sympatheticTone',
  'parasympatheticTone',
  'baroreflexEnabled',
  'baroreflexGain',
  'baroreflexSetpoint',
];

export function cloneParameters(
  parameters: CardiovascularParameters = DEFAULT_PARAMETERS,
): CardiovascularParameters {
  return { ...parameters };
}

export function numericParameters(parameters: CardiovascularParameters): ParameterKey[] {
  return PARAMETER_KEYS.filter((key) => typeof parameters[key] === 'number');
}

export function clampParameter(
  key: ParameterKey,
  value: number | boolean,
): number | boolean {
  const def = PARAMETER_DEFS[key];
  if (typeof value === 'boolean') return value;
  if (!Number.isFinite(value)) return def.defaultValue;
  return Math.min(def.max, Math.max(def.min, value));
}

export function normalizeParameters(
  parameters: CardiovascularParameters,
): CardiovascularParameters {
  const result = { ...DEFAULT_PARAMETERS };
  for (const key of PARAMETER_KEYS) {
    const value = parameters[key];
    if (key === 'baroreflexEnabled') {
      result.baroreflexEnabled = Boolean(value);
    } else if (typeof value === 'number') {
      (result[key] as number) = clampParameter(key, value) as number;
    }
  }
  return result;
}
