import type {
  AutonomicState,
  BeatMetrics,
  CardiacPhase,
  CardiovascularParameters,
  ChamberKey,
  CompartmentKey,
  ConductionActivation,
  DerivedMetrics,
  EcgSnapshot,
  EffectiveState,
  EngineConfig,
  HistorySample,
  ModelFidelity,
  ModelWarning,
  NetworkFlows,
  ParameterKey,
  SimulationSnapshot,
  ValveKey,
  ValveSnapshot,
} from './types';
import {
  DEFAULT_PARAMETERS,
  normalizeParameters,
} from './parameters';
import {
  cardiacOutput,
  clamp,
  computeOxygen,
  ejectionFraction,
  hillSaturation,
  mapFromResistance,
  MMHG_ML_TO_JOULES,
  oxygenP50,
  poiseuilleRadiusScale,
  pvrFromPressureFlow,
  SAMPLE_INTERVAL,
  strokeVolume,
  svrFromPressureFlow,
  toDyn,
} from './math';
import { computeAutonomic } from './autonomic/autonomic';
import {
  chamberPressure,
  computeCardiacTiming,
  computeElastances,
  elastanceBounds,
  type CardiacTiming,
} from './cardiac/elastance';
import {
  computeValveFlow,
  toValveSnapshot,
  VALVE_BASE_RESISTANCE,
  type ValveFlowResult,
} from './valves/valves';
import {
  buildVesselReadings,
  VESSEL_MODEL_CONSTANTS,
} from './vascular/vessels';
import { computeConduction, computeEcg } from './electrical/ecg';
import {
  buildModelWarnings,
  COMPARTMENT_KEYS,
  validateFlows,
  validateNumericalState,
} from './validation';
import { HistoryBuffer } from './history';

const HEART_UNSTRESSED: Record<ChamberKey, number> = {
  ra: 25,
  la: 27,
  rv: 10,
  lv: 12,
};

const VASCULAR_UNSTRESSED = {
  sa: 620,
  sv: 2680,
  pa: 95,
  pv: 352,
};

const INITIAL_VOLUME_FRACTIONS: Record<CompartmentKey, number> = {
  ra: 0.014,
  rv: 0.022,
  la: 0.015,
  lv: 0.022,
  sa: 0.16,
  sv: 0.665,
  pa: 0.03,
  pv: 0.072,
};

const STATE_INDEX: Record<CompartmentKey, number> = {
  ra: 0,
  rv: 1,
  la: 2,
  lv: 3,
  sa: 4,
  sv: 5,
  pa: 6,
  pv: 7,
};

const BARO_INDEX = 8;
const STATE_SIZE = 9;

export const PHASE_LABELS: Record<CardiacPhase, string> = {
  'atrial-systole': 'Atrial systole',
  'isovolumetric-contraction': 'Isovolumetric contraction',
  'ventricular-ejection': 'Ventricular ejection',
  'isovolumetric-relaxation': 'Isovolumetric relaxation',
  'ventricular-filling': 'Ventricular filling',
};

export const PHASE_DESCRIPTIONS: Record<CardiacPhase, string> = {
  'atrial-systole':
    'The atria contract and add a final volume to the ventricles (the atrial kick).',
  'isovolumetric-contraction':
    'Ventricular pressure rises while the atrioventricular and semilunar valves are closed.',
  'ventricular-ejection':
    'Ventricular pressure exceeds arterial pressure, the semilunar valves open, and blood leaves the ventricles.',
  'isovolumetric-relaxation':
    'The ventricles relax with both valve sets closed; pressure falls sharply at nearly constant volume.',
  'ventricular-filling':
    'Atrioventricular valves are open and venous return fills the relaxing ventricles.',
};

interface Evaluation {
  timing: CardiacTiming;
  autonomic: AutonomicState;
  effective: EffectiveState;
  elastances: Record<ChamberKey, number>;
  activations: Record<ChamberKey, number>;
  pressures: Record<CompartmentKey, number>;
  volumes: Record<CompartmentKey, number>;
  valveResults: Record<ValveKey, ValveFlowResult>;
  flows: NetworkFlows;
  derivatives: number[];
  v0Sv: number;
  rVr: number;
  rPvr: number;
}

interface BeatTracker {
  duration: number;
  psaIntegral: number;
  praIntegral: number;
  ppaIntegral: number;
  ppvIntegral: number;
  qAoIntegral: number;
  forwardAoIntegral: number;
  qPulmIntegral: number;
  forwardPulmIntegral: number;
  work: number;
  edv: number;
  esv: number;
  edp: number;
  esp: number;
  sbp: number;
  dbp: number;
}

export class CardiovascularEngine {
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  integrationStep: number;
  private readonly stepsPerSample: number;
  private readonly warmupSeconds: number;

  private volumes: Record<CompartmentKey, number>;
  private baroreflexSignal: number;
  private totalVolume: number;
  private cycleElapsed = 0;
  private time = 0;
  private beatIndex = 0;
  private pendingTime = 0;
  private sampleCount = 0;
  private stepCount = 0;
  private rejectedSteps = 0;
  private lastIssues: string[] = [];
  private lastBeat: BeatMetrics;
  private tracker: BeatTracker;

  readonly history = new HistoryBuffer(2500);

  constructor(
    parameters: Partial<CardiovascularParameters> = {},
    config: EngineConfig = { fidelity: 'coupled' },
  ) {
    this.params = normalizeParameters({ ...DEFAULT_PARAMETERS, ...parameters });
    this.fidelity = config.fidelity;
    const requestedStep = config.integrationStep ?? 0.002;
    const allowed = [0.001, 0.002, 0.004];
    const chosen = allowed.reduce((best, step) =>
      Math.abs(step - requestedStep) < Math.abs(best - requestedStep) ? step : best,
    );
    this.integrationStep = chosen;
    this.stepsPerSample = Math.max(1, Math.round(SAMPLE_INTERVAL / chosen));
    this.warmupSeconds = config.warmupSeconds ?? 10;
    this.volumes = this.initialVolumes(this.params.bloodVolume);
    this.totalVolume = this.params.bloodVolume;
    this.baroreflexSignal = this.params.baroreflexSetpoint;
    this.lastBeat = this.emptyBeat();
    this.tracker = this.createTracker(this.volumes, this.currentPressuresFor(this.volumes, this.baroreflexSignal));
    this.warmUp();
  }

  private initialVolumes(bloodVolume: number): Record<CompartmentKey, number> {
    const volumes = {} as Record<CompartmentKey, number>;
    for (const key of COMPARTMENT_KEYS) {
      volumes[key] = INITIAL_VOLUME_FRACTIONS[key] * bloodVolume;
    }
    return volumes;
  }

  private emptyBeat(): BeatMetrics {
    return {
      heartRate: this.params.heartRate,
      edv: 120,
      esv: 50,
      strokeVolume: 70,
      cardiacOutput: 5,
      ejectionFraction: 58,
      endDiastolicPressure: 8,
      endSystolicPressure: 100,
      sbp: 120,
      dbp: 80,
      map: 93,
      pulsePressure: 40,
      cvp: 4,
      meanPulmonaryArteryPressure: 15,
      meanPulmonaryVeinPressure: 8,
      meanAorticFlow: 83,
      meanPulmonaryFlow: 83,
      forwardAorticFlow: 83,
      forwardPulmonaryFlow: 83,
      strokeWork: 0.9,
      beatDuration: 0.833,
      preloadRecruitableStrokeWork: 0,
    };
  }

  private createTracker(
    volumes: Record<CompartmentKey, number>,
    pressures: Record<CompartmentKey, number>,
  ): BeatTracker {
    const lv = volumes.lv;
    return {
      duration: 0,
      psaIntegral: 0,
      praIntegral: 0,
      ppaIntegral: 0,
      ppvIntegral: 0,
      qAoIntegral: 0,
      forwardAoIntegral: 0,
      qPulmIntegral: 0,
      forwardPulmIntegral: 0,
      work: 0,
      edv: lv,
      esv: lv,
      edp: pressures.lv,
      esp: pressures.lv,
      sbp: pressures.sa,
      dbp: pressures.sa,
    };
  }

  private buildEffective(
    params: CardiovascularParameters,
    autonomic: AutonomicState,
  ): EffectiveState {
    const bounds = elastanceBounds(
      params,
      clamp(params.contractility * autonomic.contractilityFactor, 0.2, 3.2),
    );
    const radiusScale = poiseuilleRadiusScale(Math.max(0.3, params.arteriolarRadiusFactor));
    const svr =
      params.systemicResistance *
      params.bloodViscosity *
      radiusScale *
      autonomic.resistanceFactor;
    const pvr =
      params.pulmonaryResistance *
      (0.65 + 0.35 * params.bloodViscosity) *
      autonomic.pulmonaryResistanceFactor;
    return {
      heartRate: clamp(params.heartRate * autonomic.heartRateFactor, 30, 210),
      contractility: clamp(params.contractility * autonomic.contractilityFactor, 0.2, 3.2),
      systemicResistance: clamp(svr, 0.12, 9),
      pulmonaryResistance: clamp(pvr, 0.012, 2.5),
      venousTone: autonomic.venousToneEffective,
      arterialCompliance: Math.max(0.25, params.arterialCompliance),
      ...bounds,
    };
  }

  private currentPressuresFor(
    volumes: Record<CompartmentKey, number>,
    baroSignal: number,
  ): Record<CompartmentKey, number> {
    const autonomic = computeAutonomic(this.params, this.fidelity, baroSignal);
    const effective = this.buildEffective(this.params, autonomic);
    const timing = computeCardiacTiming(
      this.cycleElapsed,
      effective.heartRate,
      this.params.prInterval,
      this.params.qtInterval,
    );
    const elastances = computeElastances(this.params, this.fidelity, timing, effective);
    const v0Sv = this.unstressedVenousVolume(effective.venousTone);
    return {
      ra: chamberPressure(elastances.ra, volumes.ra, HEART_UNSTRESSED.ra),
      rv: chamberPressure(elastances.rv, volumes.rv, HEART_UNSTRESSED.rv),
      la: chamberPressure(elastances.la, volumes.la, HEART_UNSTRESSED.la),
      lv: chamberPressure(elastances.lv, volumes.lv, HEART_UNSTRESSED.lv),
      sa: Math.max(0, (volumes.sa - VASCULAR_UNSTRESSED.sa) / effective.arterialCompliance),
      sv: Math.max(0, (volumes.sv - v0Sv) / VESSEL_MODEL_CONSTANTS.cSv),
      pa: Math.max(0, (volumes.pa - VASCULAR_UNSTRESSED.pa) / VESSEL_MODEL_CONSTANTS.cPa),
      pv: Math.max(0, (volumes.pv - VASCULAR_UNSTRESSED.pv) / VESSEL_MODEL_CONSTANTS.cPv),
    };
  }

  private unstressedVenousVolume(venousTone: number): number {
    return VASCULAR_UNSTRESSED.sv - (venousTone - 0.25) * 240;
  }

  private evaluate(vec: number[], cycleOffset = 0): Evaluation {
    const volumes = {} as Record<CompartmentKey, number>;
    for (const key of COMPARTMENT_KEYS) volumes[key] = vec[STATE_INDEX[key]];
    const baro = vec[BARO_INDEX];
    const params = this.params;

    const autonomic = computeAutonomic(params, this.fidelity, baro);
    const effective = this.buildEffective(params, autonomic);
    const timing = computeCardiacTiming(
      this.cycleElapsed + cycleOffset,
      effective.heartRate,
      params.prInterval,
      params.qtInterval,
    );
    const elastanceSet = computeElastances(params, this.fidelity, timing, effective);
    const elastances: Record<ChamberKey, number> = {
      ra: elastanceSet.ra,
      rv: elastanceSet.rv,
      la: elastanceSet.la,
      lv: elastanceSet.lv,
    };
    const activations: Record<ChamberKey, number> = elastanceSet.activation;

    const v0Sv = this.unstressedVenousVolume(effective.venousTone);
    const pressures: Record<CompartmentKey, number> = {
      ra: chamberPressure(elastances.ra, volumes.ra, HEART_UNSTRESSED.ra),
      rv: chamberPressure(elastances.rv, volumes.rv, HEART_UNSTRESSED.rv),
      la: chamberPressure(elastances.la, volumes.la, HEART_UNSTRESSED.la),
      lv: chamberPressure(elastances.lv, volumes.lv, HEART_UNSTRESSED.lv),
      sa: Math.max(0, (volumes.sa - VASCULAR_UNSTRESSED.sa) / effective.arterialCompliance),
      sv: Math.max(0, (volumes.sv - v0Sv) / VESSEL_MODEL_CONSTANTS.cSv),
      pa: Math.max(0, (volumes.pa - VASCULAR_UNSTRESSED.pa) / VESSEL_MODEL_CONSTANTS.cPa),
      pv: Math.max(0, (volumes.pv - VASCULAR_UNSTRESSED.pv) / VESSEL_MODEL_CONSTANTS.cPv),
    };

    const regurg = this.fidelity === 'coupled' ? params.valveRegurgitation : 0;
    const valveResults: Record<ValveKey, ValveFlowResult> = {
      tricuspid: computeValveFlow('tricuspid', pressures.ra, pressures.rv, 0, regurg),
      pulmonary: computeValveFlow('pulmonary', pressures.rv, pressures.pa, 0, regurg),
      mitral: computeValveFlow('mitral', pressures.la, pressures.lv, 0, regurg),
      aortic: computeValveFlow(
        'aortic',
        pressures.lv,
        pressures.sa,
        params.aorticStenosis,
        regurg,
      ),
    };

    const rVr = VESSEL_MODEL_CONSTANTS.rVenousReturn * (0.75 + 0.25 * params.bloodViscosity);
    const rPvr =
      VESSEL_MODEL_CONSTANTS.rPulmonaryVenousReturn * (0.75 + 0.25 * params.bloodViscosity);

    const flows: NetworkFlows = {
      tricuspid: valveResults.tricuspid.flow,
      pulmonary: valveResults.pulmonary.flow,
      mitral: valveResults.mitral.flow,
      aortic: valveResults.aortic.flow,
      systemic: (pressures.sa - pressures.sv) / effective.systemicResistance,
      venousReturn: (pressures.sv - pressures.ra) / rVr,
      pulmonaryCirculation: (pressures.pa - pressures.pv) / effective.pulmonaryResistance,
      pulmonaryVenousReturn: (pressures.pv - pressures.la) / rPvr,
    };

    const derivatives = new Array<number>(STATE_SIZE).fill(0);
    derivatives[STATE_INDEX.ra] = flows.venousReturn - flows.tricuspid;
    derivatives[STATE_INDEX.rv] = flows.tricuspid - flows.pulmonary;
    derivatives[STATE_INDEX.la] = flows.pulmonaryVenousReturn - flows.mitral;
    derivatives[STATE_INDEX.lv] = flows.mitral - flows.aortic;
    derivatives[STATE_INDEX.sa] = flows.aortic - flows.systemic;
    derivatives[STATE_INDEX.sv] = flows.systemic - flows.venousReturn;
    derivatives[STATE_INDEX.pa] = flows.pulmonary - flows.pulmonaryCirculation;
    derivatives[STATE_INDEX.pv] = flows.pulmonaryCirculation - flows.pulmonaryVenousReturn;
    derivatives[BARO_INDEX] = (pressures.sa - baro) / 2.5;

    return {
      timing,
      autonomic,
      effective,
      elastances,
      activations,
      pressures,
      volumes,
      valveResults,
      flows,
      derivatives,
      v0Sv,
      rVr,
      rPvr,
    };
  }

  private stateVector(): number[] {
    return [
      this.volumes.ra,
      this.volumes.rv,
      this.volumes.la,
      this.volumes.lv,
      this.volumes.sa,
      this.volumes.sv,
      this.volumes.pa,
      this.volumes.pv,
      this.baroreflexSignal,
    ];
  }

  private integrateStep(dt: number, allowRetry = true): Evaluation | null {
    const y0 = this.stateVector();
    const k1 = this.evaluate(y0, 0).derivatives;

    const y2 = new Array<number>(STATE_SIZE);
    const y3 = new Array<number>(STATE_SIZE);
    const y4 = new Array<number>(STATE_SIZE);
    for (let i = 0; i < STATE_SIZE; i++) y2[i] = y0[i] + 0.5 * dt * k1[i];
    const k2 = this.evaluate(y2, dt / 2).derivatives;
    for (let i = 0; i < STATE_SIZE; i++) y3[i] = y0[i] + 0.5 * dt * k2[i];
    const k3 = this.evaluate(y3, dt / 2).derivatives;
    for (let i = 0; i < STATE_SIZE; i++) y4[i] = y0[i] + dt * k3[i];
    const k4 = this.evaluate(y4, dt).derivatives;

    const yNew = new Array<number>(STATE_SIZE);
    for (let i = 0; i < STATE_SIZE; i++) {
      yNew[i] = y0[i] + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    }

    const pre = this.evaluate(y0, 0);
    const post = this.evaluate(yNew, dt);
    const validation = validateNumericalState(
      post.volumes,
      post.pressures,
      this.totalVolume,
      yNew[BARO_INDEX],
    );
    const flowIssues = validateFlows(post.flows, {
      tricuspid: post.valveResults.tricuspid.gradient,
      pulmonary: post.valveResults.pulmonary.gradient,
      mitral: post.valveResults.mitral.gradient,
      aortic: post.valveResults.aortic.gradient,
    });
    const issues = [...validation.issues, ...flowIssues];

    if (!validation.valid || issues.length > 0) {
      if (allowRetry && dt > 0.0006) {
        const half = dt / 2;
        const a = this.integrateStep(half, false);
        const b = this.integrateStep(half, false);
        if (a && b) return b;
      }
      this.rejectedSteps++;
      this.lastIssues = issues;
      return null;
    }

    this.commitStep(yNew, pre, post, dt);
    this.stepCount++;
    return post;
  }

  private commitStep(
    yNew: number[],
    pre: Evaluation,
    post: Evaluation,
    dt: number,
  ): void {
    // Integrate beat-level quantities using trapezoidal averages.
    const tr = this.tracker;
    const avg = (a: number, b: number) => 0.5 * (a + b);
    tr.duration += dt;
    tr.psaIntegral += avg(pre.pressures.sa, post.pressures.sa) * dt;
    tr.praIntegral += avg(pre.pressures.ra, post.pressures.ra) * dt;
    tr.ppaIntegral += avg(pre.pressures.pa, post.pressures.pa) * dt;
    tr.ppvIntegral += avg(pre.pressures.pv, post.pressures.pv) * dt;
    tr.qAoIntegral += avg(pre.flows.aortic, post.flows.aortic) * dt;
    tr.forwardAoIntegral +=
      avg(Math.max(0, pre.flows.aortic), Math.max(0, post.flows.aortic)) * dt;
    tr.qPulmIntegral += avg(pre.flows.pulmonaryCirculation, post.flows.pulmonaryCirculation) * dt;
    tr.forwardPulmIntegral +=
      avg(
        Math.max(0, pre.flows.pulmonaryCirculation),
        Math.max(0, post.flows.pulmonaryCirculation),
      ) * dt;
    tr.work +=
      0.5 *
      (pre.pressures.lv + post.pressures.lv) *
      (post.volumes.lv - pre.volumes.lv) *
      MMHG_ML_TO_JOULES;
    tr.sbp = Math.max(tr.sbp, post.pressures.sa);
    tr.dbp = Math.min(tr.dbp, post.pressures.sa);

    const lv = post.volumes.lv;
    if (lv > tr.edv) {
      tr.edv = lv;
      tr.edp = post.pressures.lv;
    }
    if (lv < tr.esv) {
      tr.esv = lv;
      tr.esp = post.pressures.lv;
    }

    for (const key of COMPARTMENT_KEYS) {
      this.volumes[key] = post.volumes[key];
    }
    this.baroreflexSignal = yNew[BARO_INDEX];
    this.time += dt;
    this.cycleElapsed += dt;

    const period = post.timing.period;
    let guard = 0;
    while (this.cycleElapsed >= period - 1e-9 && guard < 4) {
      this.cycleElapsed = Math.max(0, this.cycleElapsed - period);
      this.finalizeBeat(post);
      this.beatIndex++;
      // Start tracking the new beat from the current post-step state.
      this.tracker = this.createTracker(this.volumes, post.pressures);
      // Avoid carrying the same sample's values into both beats.
      guard++;
      const nextPeriod = post.timing.period;
      if (this.cycleElapsed < nextPeriod - 1e-9) break;
    }
  }

  private finalizeBeat(finalEval: Evaluation): void {
    const tr = this.tracker;
    const duration = Math.max(0.1, tr.duration);
    const hr = 60 / duration;
    const edv = Math.max(1, tr.edv);
    const esv = Math.max(0, Math.min(tr.esv, edv - 1));
    // Net forward volume leaving the left ventricle during this beat. With
    // competent valves this equals EDV − ESV; with regurgitation it is the
    // effective forward stroke volume (the difference is regurgitant volume).
    const sv = Math.max(0, tr.qAoIntegral);
    const co = cardiacOutput(hr, sv);
    const map = tr.psaIntegral / duration;
    const cvp = tr.praIntegral / duration;
    const beat: BeatMetrics = {
      heartRate: hr,
      edv,
      esv,
      strokeVolume: sv,
      cardiacOutput: co,
      ejectionFraction: ejectionFraction(sv, edv),
      endDiastolicPressure: tr.edp,
      endSystolicPressure: tr.esp,
      sbp: tr.sbp,
      dbp: Math.min(tr.dbp, tr.sbp),
      map,
      pulsePressure: Math.max(0, tr.sbp - tr.dbp),
      cvp,
      meanPulmonaryArteryPressure: tr.ppaIntegral / duration,
      meanPulmonaryVeinPressure: tr.ppvIntegral / duration,
      meanAorticFlow: tr.qAoIntegral / duration,
      meanPulmonaryFlow: tr.qPulmIntegral / duration,
      forwardAorticFlow: tr.forwardAoIntegral / duration,
      forwardPulmonaryFlow: tr.forwardPulmIntegral / duration,
      strokeWork: -tr.work,
      beatDuration: duration,
      preloadRecruitableStrokeWork: -tr.work / (edv / 1000),
    };
    if (Number.isFinite(beat.cardiacOutput) && beat.cardiacOutput > 0) {
      this.lastBeat = beat;
    }
    void finalEval;
  }

  private warmUp(): void {
    // Integrate to a periodic state before exposing the live clock.
    this.time = 0;
    this.cycleElapsed = 0;
    this.history.clear();
    const samples = Math.round(this.warmupSeconds / SAMPLE_INTERVAL);
    for (let i = 0; i < samples; i++) {
      for (let s = 0; s < this.stepsPerSample; s++) this.integrateStep(this.integrationStep);
    }
    this.time = 0;
    this.cycleElapsed = ((this.cycleElapsed % (60 / this.currentEffectiveHeartRate())) +
      60 / this.currentEffectiveHeartRate()) %
      (60 / this.currentEffectiveHeartRate());
    this.beatIndex = 0;
    this.pendingTime = 0;
    this.sampleCount = 0;
    this.stepCount = 0;
    this.rejectedSteps = 0;
    this.lastIssues = [];
    this.history.clear();
    const y = this.stateVector();
    const evalNow = this.evaluate(y, 0);
    this.tracker = this.createTracker(this.volumes, evalNow.pressures);
  }

  private currentEffectiveHeartRate(): number {
    const auto = computeAutonomic(this.params, this.fidelity, this.baroreflexSignal);
    return clamp(this.params.heartRate * auto.heartRateFactor, 30, 210);
  }

  /** Change model inputs without resetting the simulation state. */
  setParameters(next: Partial<CardiovascularParameters>): void {
    const previousVolume = this.params.bloodVolume;
    const normalized = normalizeParameters({ ...this.params, ...next });
    const deltaVolume = normalized.bloodVolume - previousVolume;
    if (Math.abs(deltaVolume) > 1e-9) {
      // Volume expansion or loss enters the compliant venous reservoir.
      this.volumes.sv = Math.max(500, this.volumes.sv + deltaVolume);
      this.totalVolume = COMPARTMENT_KEYS.reduce((sum, key) => sum + this.volumes[key], 0);
    }
    this.params = normalized;
  }

  /** Advance the live simulation by simulated seconds. */
  advance(simSeconds: number): number {
    if (!Number.isFinite(simSeconds) || simSeconds <= 0) return 0;
    this.pendingTime += simSeconds;
    let produced = 0;
    while (this.pendingTime + 1e-12 >= SAMPLE_INTERVAL) {
      this.pendingTime -= SAMPLE_INTERVAL;
      let evalNow: Evaluation | null = null;
      for (let s = 0; s < this.stepsPerSample; s++) {
        evalNow = this.integrateStep(this.integrationStep);
      }
      if (!evalNow) evalNow = this.evaluate(this.stateVector(), 0);
      this.recordSample(evalNow);
      this.sampleCount++;
      produced++;
    }
    return produced;
  }

  /** Advance by an exact number of samples (used for reproducible analysis). */
  advanceSamples(count: number): void {
    for (let i = 0; i < count; i++) {
      let evalNow: Evaluation | null = null;
      for (let s = 0; s < this.stepsPerSample; s++) {
        evalNow = this.integrateStep(this.integrationStep);
      }
      if (!evalNow) evalNow = this.evaluate(this.stateVector(), 0);
      this.recordSample(evalNow);
      this.sampleCount++;
    }
  }

  clearHistory(): void {
    this.history.clear();
    this.time = 0;
  }

  /**
   * Advance to the next beat boundary, discard prior history, then capture one
   * complete aligned cardiac cycle. Used by reproducible analysis tools.
   */
  alignAndCaptureCycle(): HistorySample[] {
    const initialBeat = this.beatIndex;
    let guard = 0;
    while (this.beatIndex === initialBeat && guard < 1000) {
      this.advanceSamples(1);
      guard++;
    }
    this.history.clear();
    this.time = 0;
    const startBeat = this.beatIndex;
    guard = 0;
    while (this.beatIndex === startBeat && guard < 1000) {
      this.advanceSamples(1);
      guard++;
    }
    const samples = this.history.toArray();
    // The final sample lies just after the next beat boundary; remove it so the
    // capture covers exactly one cycle.
    return samples.length > 2 ? samples.slice(0, -1) : samples;
  }

  private classifyPhase(evaluation: Evaluation): CardiacPhase {
    const { timing, flows, activations } = evaluation;
    const phase = timing.cyclePhase;
    const avClosed = flows.mitral < 0.75 && flows.tricuspid < 0.75;
    const semilunarOpen = flows.aortic > 0.75 || flows.pulmonary > 0.75;

    if (semilunarOpen) return 'ventricular-ejection';
    if (
      phase >= timing.systolic.start &&
      phase < timing.systolic.peak &&
      avClosed
    ) {
      return 'isovolumetric-contraction';
    }
    if (activations.ra > 0.1 || activations.la > 0.1) {
      return 'atrial-systole';
    }
    if (
      phase >= timing.systolic.peak &&
      phase < timing.systolic.end + 0.05 &&
      avClosed
    ) {
      return 'isovolumetric-relaxation';
    }
    return 'ventricular-filling';
  }

  private derivedFromBeat(
    beat: BeatMetrics,
    effective: EffectiveState,
    evalNow: Evaluation,
  ): DerivedMetrics {
    const co = beat.cardiacOutput;
    const meanFlow = Math.max(
      1e-6,
      0.5 * (Math.abs(beat.meanAorticFlow) + Math.abs(beat.meanPulmonaryFlow)),
    );
    const flowBalanceError =
      Math.abs(beat.meanAorticFlow - beat.meanPulmonaryFlow) / meanFlow;
    const conservation = Math.abs(
      COMPARTMENT_KEYS.reduce((sum, key) => sum + this.volumes[key], 0) - this.totalVolume,
    );
    const mapApprox = mapFromResistance(
      co,
      effective.systemicResistance,
      beat.cvp,
    );
    const svrCalculated = svrFromPressureFlow(beat.map, beat.cvp, co);
    const pvrCalculated = pvrFromPressureFlow(
      beat.meanPulmonaryArteryPressure,
      beat.meanPulmonaryVeinPressure,
      co,
    );
    return {
      cardiacOutput: co,
      strokeVolume: beat.strokeVolume,
      ejectionFraction: beat.ejectionFraction,
      strokeWork: beat.strokeWork,
      meanArterialPressure: beat.map,
      mapApproximation: mapApprox,
      pulsePressure: beat.pulsePressure,
      svr: toDyn(effective.systemicResistance),
      svrCalculated,
      pvr: toDyn(effective.pulmonaryResistance),
      pvrCalculated,
      cardiacPower: (beat.map * co) / 451,
      ratePressureProduct: beat.heartRate * beat.sbp,
      meanAorticFlow: beat.meanAorticFlow,
      meanPulmonaryFlow: beat.meanPulmonaryFlow,
      flowBalanceError,
      volumeConservationError: conservation,
      coSvrProduct: co * effective.systemicResistance * (1000 / 60),
      windkesselInflow: evalNow.flows.aortic,
      windkesselOutflow: evalNow.flows.systemic,
    };
  }

  private buildSnapshotFromEval(evaluation: Evaluation): SimulationSnapshot {
    const beat = this.lastBeat;
    const derived = this.derivedFromBeat(beat, evaluation.effective, evaluation);
    const oxygen = computeOxygen(this.params, beat.cardiacOutput);
    const timing = evaluation.timing;
    const ecg: EcgSnapshot = computeEcg(
      this.params,
      timing,
      this.cycleElapsed,
      this.beatIndex,
    );
    const conduction: ConductionActivation = computeConduction(timing);
    const phase = this.classifyPhase(evaluation);
    const valves = {} as Record<ValveKey, ValveSnapshot>;
    for (const key of ['tricuspid', 'pulmonary', 'mitral', 'aortic'] as ValveKey[]) {
      valves[key] = toValveSnapshot(evaluation.valveResults[key]);
    }
    const vessels = buildVesselReadings(
      evaluation.pressures,
      evaluation.flows,
      this.params,
      evaluation.effective,
    );
    const healthIssues = [...this.lastIssues];
    const conservation = derived.volumeConservationError;
    if (conservation > 0.02) healthIssues.push('Volume conservation drift');
    const health = {
      status: healthIssues.length > 0 || this.rejectedSteps > 0 ? 'caution' : 'stable',
      issues: healthIssues,
      conservationError: conservation,
      totalVolume: COMPARTMENT_KEYS.reduce((sum, key) => sum + this.volumes[key], 0),
      rejectedSteps: this.rejectedSteps,
      stepCount: this.stepCount,
      integrationStep: this.integrationStep,
      sampleInterval: SAMPLE_INTERVAL,
      solver: 'RK4 fixed-step',
    } as const;

    const base = {
      time: this.time,
      beatIndex: this.beatIndex,
      cyclePhase: timing.cyclePhase,
      phase,
      phaseLabel: PHASE_LABELS[phase],
      fidelity: this.fidelity,
      pressures: evaluation.pressures,
      volumes: evaluation.volumes,
      elastances: evaluation.elastances,
      activations: evaluation.activations,
      flows: evaluation.flows,
      valves,
      cardiac: beat,
      derived,
      oxygen,
      ecg,
      conduction,
      autonomic: evaluation.autonomic,
      effective: evaluation.effective,
      vessels,
      health,
      parameters: { ...this.params },
    };
    const warnings: ModelWarning[] = buildModelWarnings(base);
    return { ...base, warnings };
  }

  getSnapshot(): SimulationSnapshot {
    const evaluation = this.evaluate(this.stateVector(), 0);
    return this.buildSnapshotFromEval(evaluation);
  }

  getHistory(): HistorySample[] {
    return this.history.toArray();
  }

  getHistoryWindow(seconds: number): HistorySample[] {
    return this.history.window(seconds);
  }

  private recordSample(evaluation: Evaluation): void {
    const beat = this.lastBeat;
    const oxygen = computeOxygen(this.params, beat.cardiacOutput);
    const phase = this.classifyPhase(evaluation);
    const ecg = computeEcg(this.params, evaluation.timing, this.cycleElapsed, this.beatIndex);
    const sample: HistorySample = {
      t: this.time,
      hr: beat.heartRate,
      co: beat.cardiacOutput,
      sv: beat.strokeVolume,
      sbp: beat.sbp,
      dbp: beat.dbp,
      map: beat.map,
      pLv: evaluation.pressures.lv,
      pAorta: evaluation.pressures.sa,
      pLa: evaluation.pressures.la,
      pRa: evaluation.pressures.ra,
      pPa: evaluation.pressures.pa,
      pPv: evaluation.pressures.pv,
      pRv: evaluation.pressures.rv,
      vLv: evaluation.volumes.lv,
      vRv: evaluation.volumes.rv,
      vLa: evaluation.volumes.la,
      vRa: evaluation.volumes.ra,
      vSa: evaluation.volumes.sa,
      vSv: evaluation.volumes.sv,
      vPa: evaluation.volumes.pa,
      vPv: evaluation.volumes.pv,
      flowAortic: evaluation.flows.aortic,
      flowMitral: evaluation.flows.mitral,
      flowSystemic: evaluation.flows.systemic,
      flowPulmonary: evaluation.flows.pulmonaryCirculation,
      flowVenousReturn: evaluation.flows.venousReturn,
      ecg: ecg.value,
      saO2: oxygen.saO2,
      do2: oxygen.do2,
      phase,
      edv: beat.edv,
      esv: beat.esv,
      edp: beat.endDiastolicPressure,
      esp: beat.endSystolicPressure,
      strokeWork: beat.strokeWork,
    };
    this.history.push(sample);
  }

  /** Direct analysis helpers used by tests and the research tools. */
  getStateVector(): number[] {
    return this.stateVector();
  }

  evaluateCurrent(): Evaluation {
    return this.evaluate(this.stateVector(), 0);
  }

  /** Unstressed volumes for documentation and tests. */
  static get unstressedVolumes() {
    return {
      heart: HEART_UNSTRESSED,
      vascular: VASCULAR_UNSTRESSED,
      constants: VESSEL_MODEL_CONSTANTS,
      valveResistance: VALVE_BASE_RESISTANCE,
    };
  }
}

/** Convenience helper for default baseline simulation. */
export function createBaselineEngine(
  parameters: Partial<CardiovascularParameters> = {},
  fidelity: ModelFidelity = 'coupled',
): CardiovascularEngine {
  return new CardiovascularEngine(parameters, { fidelity });
}

export { hillSaturation, oxygenP50 };
export type { Evaluation };
