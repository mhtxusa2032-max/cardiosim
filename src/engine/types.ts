export type ModelFidelity = 'lumped' | 'coupled';

export type ChamberKey = 'ra' | 'rv' | 'la' | 'lv';
export type VascularKey = 'sa' | 'sv' | 'pa' | 'pv';
export type CompartmentKey = ChamberKey | VascularKey;
export type ValveKey = 'tricuspid' | 'pulmonary' | 'mitral' | 'aortic';
export type VesselKey = keyof NetworkFlows;

export type CardiacPhase =
  | 'atrial-systole'
  | 'isovolumetric-contraction'
  | 'ventricular-ejection'
  | 'isovolumetric-relaxation'
  | 'ventricular-filling';

export type ValveState = 'open' | 'closed' | 'regurgitant';

export interface CardiovascularParameters {
  // Cardiac & autonomic inputs
  heartRate: number;
  contractility: number;
  sympatheticTone: number;
  parasympatheticTone: number;
  baroreflexEnabled: boolean;
  baroreflexGain: number;
  baroreflexSetpoint: number;

  // Vascular & volume inputs
  systemicResistance: number;
  pulmonaryResistance: number;
  arterialCompliance: number;
  venousTone: number;
  bloodVolume: number;
  bloodViscosity: number;
  arteriolarRadiusFactor: number;
  ventricularCompliance: number;
  valveRegurgitation: number;
  aorticStenosis: number;

  // Oxygen transport inputs
  hemoglobin: number;
  paO2: number;
  oxygenConsumption: number;
  temperature: number;
  ph: number;
  paCO2: number;
  dpg: number;

  // ECG signal inputs (display model, synchronized to simulation clock)
  ecgAmplitude: number;
  ecgNoise: number;
  prInterval: number;
  qtInterval: number;
}

export type ParameterKey = keyof CardiovascularParameters;

export interface ParameterDefinition {
  key: ParameterKey;
  label: string;
  shortLabel: string;
  group: 'Cardiac' | 'Vascular' | 'Volume & blood' | 'Oxygen' | 'Autonomic' | 'ECG';
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number | boolean;
  description: string;
  digits?: number;
}

export interface NetworkFlows {
  tricuspid: number;
  pulmonary: number;
  mitral: number;
  aortic: number;
  systemic: number;
  venousReturn: number;
  pulmonaryCirculation: number;
  pulmonaryVenousReturn: number;
}

export interface ValveSnapshot {
  state: ValveState;
  flow: number;
  gradient: number;
  opening: number;
  resistance: number;
}

export interface OxygenOutputs {
  saO2: number;
  svO2: number;
  paO2: number;
  pvO2: number;
  p50: number;
  calciumBoundO2: number;
  dissolvedO2: number;
  caO2: number;
  cvO2: number;
  do2: number;
  vo2: number;
  oer: number;
  oxygenExtraction: number;
  mixedVenousSaturation: number;
}

export interface EcgSnapshot {
  value: number;
  p: number;
  q: number;
  r: number;
  s: number;
  t: number;
  noise: number;
  beatPhase: number;
  beatTime: number;
  period: number;
  qrsTime: number;
  pTime: number;
  tTime: number;
  noiseValue: number;
}

export type ConductionKey =
  | 'saNode'
  | 'atria'
  | 'avNode'
  | 'his'
  | 'bundleBranches'
  | 'purkinje'
  | 'ventricles';

export type ConductionActivation = Record<ConductionKey, number>;

export interface AutonomicState {
  effectiveSympathetic: number;
  effectiveParasympathetic: number;
  baroreflexSignal: number;
  baroreflexError: number;
  baroreflexActive: boolean;
  heartRateFactor: number;
  contractilityFactor: number;
  resistanceFactor: number;
  pulmonaryResistanceFactor: number;
  venousToneEffective: number;
}

export interface EffectiveState {
  heartRate: number;
  contractility: number;
  systemicResistance: number;
  pulmonaryResistance: number;
  venousTone: number;
  arterialCompliance: number;
  lvElastanceMax: number;
  lvElastanceMin: number;
  rvElastanceMax: number;
  rvElastanceMin: number;
}

export interface BeatMetrics {
  heartRate: number;
  edv: number;
  esv: number;
  strokeVolume: number;
  cardiacOutput: number;
  ejectionFraction: number;
  endDiastolicPressure: number;
  endSystolicPressure: number;
  sbp: number;
  dbp: number;
  map: number;
  pulsePressure: number;
  cvp: number;
  meanPulmonaryArteryPressure: number;
  meanPulmonaryVeinPressure: number;
  meanAorticFlow: number;
  meanPulmonaryFlow: number;
  forwardAorticFlow: number;
  forwardPulmonaryFlow: number;
  strokeWork: number;
  beatDuration: number;
  preloadRecruitableStrokeWork: number;
}

export interface DerivedMetrics {
  cardiacOutput: number;
  strokeVolume: number;
  ejectionFraction: number;
  strokeWork: number;
  meanArterialPressure: number;
  mapApproximation: number;
  pulsePressure: number;
  svr: number;
  svrCalculated: number;
  pvr: number;
  pvrCalculated: number;
  cardiacPower: number;
  ratePressureProduct: number;
  meanAorticFlow: number;
  meanPulmonaryFlow: number;
  flowBalanceError: number;
  volumeConservationError: number;
  coSvrProduct: number;
  windkesselInflow: number;
  windkesselOutflow: number;
}

export interface VesselReading {
  id: string;
  label: string;
  type: string;
  circulation: 'systemic' | 'pulmonary';
  pressureIn: number;
  pressureOut: number;
  pressure: number;
  flow: number;
  resistance: number;
  resistanceDyn: number;
  radiusMm: number;
  baselineRadiusMm: number;
  compliance: number;
  radiusEditable: boolean;
}

export interface ModelWarning {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
}

export interface HealthStatus {
  status: 'stable' | 'caution' | 'error';
  issues: string[];
  conservationError: number;
  totalVolume: number;
  rejectedSteps: number;
  stepCount: number;
  integrationStep: number;
  sampleInterval: number;
  solver: string;
}

export interface SimulationSnapshot {
  time: number;
  beatIndex: number;
  cyclePhase: number;
  phase: CardiacPhase;
  phaseLabel: string;
  fidelity: ModelFidelity;
  pressures: Record<CompartmentKey, number>;
  volumes: Record<CompartmentKey, number>;
  elastances: Record<ChamberKey, number>;
  activations: Record<ChamberKey, number>;
  flows: NetworkFlows;
  valves: Record<ValveKey, ValveSnapshot>;
  cardiac: BeatMetrics;
  derived: DerivedMetrics;
  oxygen: OxygenOutputs;
  ecg: EcgSnapshot;
  conduction: ConductionActivation;
  autonomic: AutonomicState;
  effective: EffectiveState;
  vessels: VesselReading[];
  health: HealthStatus;
  warnings: ModelWarning[];
  parameters: CardiovascularParameters;
}

export interface HistorySample {
  t: number;
  hr: number;
  co: number;
  sv: number;
  sbp: number;
  dbp: number;
  map: number;
  pLv: number;
  pAorta: number;
  pLa: number;
  pRa: number;
  pPa: number;
  pPv: number;
  pRv: number;
  vLv: number;
  vRv: number;
  vLa: number;
  vRa: number;
  vSa: number;
  vSv: number;
  vPa: number;
  vPv: number;
  flowAortic: number;
  flowMitral: number;
  flowSystemic: number;
  flowPulmonary: number;
  flowVenousReturn: number;
  ecg: number;
  saO2: number;
  do2: number;
  phase: CardiacPhase;
  edv: number;
  esv: number;
  edp: number;
  esp: number;
  strokeWork: number;
}

export interface CycleWaveforms {
  time: number[];
  cycleFraction: number[];
  duration: number;
  pLv: number[];
  pAorta: number[];
  pLa: number[];
  pRa: number[];
  pRv: number[];
  pPa: number[];
  vLv: number[];
  vRv: number[];
  flowAortic: number[];
  flowMitral: number[];
  ecg: number[];
  phases: CardiacPhase[];
}

export interface EngineConfig {
  fidelity: ModelFidelity;
  integrationStep?: number;
  warmupSeconds?: number;
}
