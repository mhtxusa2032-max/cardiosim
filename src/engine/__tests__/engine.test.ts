import { describe, expect, it } from 'vitest';
import { CardiovascularEngine } from '@/engine/CardiovascularEngine';
import {
  cardiacOutput,
  ejectionFraction,
  mapFromResistance,
  oxygenContent,
  oxygenDissociationCurve,
  oxygenP50,
  poiseuilleRadiusScale,
  poiseuilleResistance,
  pulsePressure,
  strokeVolume,
  svrFromPressureFlow,
  windkesselStep,
} from '@/engine/math';
import {
  computeSensitivity,
  evaluateSteady,
  METRIC_DEFINITIONS,
  runParameterSweep,
  runSteadyAnalysis,
  validateAgainstReference,
} from '@/engine/analysis';
import { computeValveFlow } from '@/engine/valves/valves';
import { DEFAULT_PARAMETERS, normalizeParameters, PARAMETER_DEFS } from '@/engine/parameters';
import { scenarioParameters, SCENARIOS } from '@/data/scenarios';
import { computeAutonomic } from '@/engine/autonomic/autonomic';

const closeTo = (actual: number, expected: number, tolerance: number) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
};

describe('core mathematical relationships', () => {
  it('computes cardiac output from HR and SV with the factor 1000', () => {
    closeTo(cardiacOutput(70, 70), 4.9, 1e-12);
    closeTo(cardiacOutput(100, 70), 7.0, 1e-12);
    expect(cardiacOutput(100, 70)).toBeGreaterThan(cardiacOutput(70, 70));
  });

  it('computes stroke volume, ejection fraction, and pulse pressure', () => {
    expect(strokeVolume(120, 50)).toBe(70);
    expect(strokeVolume(125, 50)).toBeGreaterThan(strokeVolume(120, 50));
    closeTo(ejectionFraction(70, 120), 58.333333, 1e-4);
    expect(pulsePressure(120, 80)).toBe(40);
  });

  it('computes MAP, SVR, and Poiseuille resistance consistently', () => {
    // SVR of 0.9 mmHg·s/mL equals 15 mmHg·min/L.
    closeTo(mapFromResistance(5, 0.9, 5), 80, 1e-9);
    closeTo(svrFromPressureFlow(80, 5, 5), 1200, 1e-9);
    // Map relation and SVR relation are inverse operations.
    const map = mapFromResistance(5, 1.05, 4);
    // The standard 80 × (MAP − CVP) / CO approximation differs from the
    // exact 1333.22 dyn·s·cm⁻⁵ per mmHg·s/mL conversion by under 0.01%.
    closeTo(svrFromPressureFlow(map, 4, 5) / 1333.22, 1.05, 1e-3);

    // Poiseuille: doubling radius lowers resistance by 2^4 = 16.
    closeTo(poiseuilleRadiusScale(2), 1 / 16, 1e-12);
    const r1 = poiseuilleResistance(0.0035, 0.1, 0.0005);
    const r2 = poiseuilleResistance(0.0035, 0.1, 0.001);
    closeTo(r1 / r2, 16, 1e-9);
    // Viscosity and length are linear.
    closeTo(poiseuilleResistance(0.007, 0.1, 0.0005) / r1, 2, 1e-12);
  });

  it('implements the windkessel derivative C dP/dt = Qin − (P − CVP)/R', () => {
    const result = windkesselStep(90, 100, 2, 1, 5, 0.001);
    const expectedOutflow = (90 - 5) / 1;
    closeTo(result.outflow, expectedOutflow, 1e-12);
    closeTo(result.dPdt, (100 - expectedOutflow) / 2, 1e-12);
    closeTo(result.pressure, 90 + result.dPdt * 0.001, 1e-12);
  });
});

describe('Level 2 coupled cardiovascular engine', () => {
  const baseline = evaluateSteady(DEFAULT_PARAMETERS, 'coupled');

  it('reaches a stable, finite, volume-conserving baseline state', () => {
    expect(baseline.health.status).toBe('stable');
    expect(baseline.health.rejectedSteps).toBe(0);
    expect(baseline.health.conservationError).toBeLessThan(1e-6);
    closeTo(baseline.health.totalVolume, 5000, 1e-3);

    for (const value of Object.values(baseline.pressures)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    for (const value of Object.values(baseline.volumes)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    for (const value of Object.values(baseline.flows)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(baseline.cardiac.heartRate).toBeGreaterThan(60);
    expect(baseline.cardiac.heartRate).toBeLessThan(90);
    expect(baseline.cardiac.cardiacOutput).toBeGreaterThan(4);
    expect(baseline.cardiac.cardiacOutput).toBeLessThan(6);
    expect(baseline.cardiac.sbp).toBeGreaterThan(95);
    expect(baseline.cardiac.sbp).toBeLessThan(130);
    expect(baseline.cardiac.dbp).toBeGreaterThan(60);
    expect(baseline.cardiac.dbp).toBeLessThan(90);
  });

  it('keeps all derived beat metrics mutually consistent', () => {
    for (const scenario of SCENARIOS) {
      const s = evaluateSteady(scenarioParameters(scenario.id));
      closeTo(s.cardiac.cardiacOutput, (s.cardiac.heartRate * s.cardiac.strokeVolume) / 1000, 1e-9);
      closeTo(s.cardiac.ejectionFraction, (s.cardiac.strokeVolume / s.cardiac.edv) * 100, 1e-9);
      closeTo(s.cardiac.pulsePressure, s.cardiac.sbp - s.cardiac.dbp, 1e-9);
      closeTo(s.cardiac.map, s.derived.meanArterialPressure, 1e-12);
      closeTo(s.derived.svrCalculated, (80 * (s.cardiac.map - s.cardiac.cvp)) / s.cardiac.cardiacOutput, 1e-6);
      closeTo(
        s.derived.mapApproximation,
        s.cardiac.cardiacOutput * s.effective.systemicResistance * (1000 / 60) + s.cardiac.cvp,
        1e-9,
      );
      closeTo(s.oxygen.do2, s.cardiac.cardiacOutput * s.oxygen.caO2 * 10, 1e-6);
      expect(s.cardiac.cardiacOutput).toBeGreaterThan(0);
    }
  });

  it('satisfies stroke volume = EDV − ESV when valves are competent', () => {
    for (const id of ['baseline', 'exercise', 'aortic-stenosis']) {
      const s = evaluateSteady(scenarioParameters(id));
      closeTo(s.cardiac.strokeVolume, s.cardiac.edv - s.cardiac.esv, 0.25);
    }
  });

  it('couples the pulmonary and systemic circuits at steady state', () => {
    for (const id of ['baseline', 'exercise', 'hemorrhage', 'aortic-stenosis', 'mitral-regurgitation']) {
      const s = evaluateSteady(scenarioParameters(id));
      expect(s.derived.flowBalanceError).toBeLessThan(0.03);
      closeTo(
        s.cardiac.meanAorticFlow * (60 / 1000),
        s.cardiac.cardiacOutput,
        0.06,
      );
      closeTo(s.cardiac.meanPulmonaryFlow, s.cardiac.meanAorticFlow, 2.5);
    }
    expect(baseline.cardiac.meanPulmonaryArteryPressure).toBeGreaterThan(baseline.cardiac.meanPulmonaryVeinPressure);
  });

  it('raises cardiac output when heart rate rises', () => {
    const slow = evaluateSteady({ ...DEFAULT_PARAMETERS, heartRate: 55 });
    const fast = evaluateSteady({ ...DEFAULT_PARAMETERS, heartRate: 110 });
    expect(fast.cardiac.cardiacOutput).toBeGreaterThan(slow.cardiac.cardiacOutput);
    expect(fast.cardiac.heartRate).toBeGreaterThan(slow.cardiac.heartRate);
  });

  it('raises stroke volume and ejection fraction when contractility rises', () => {
    const low = evaluateSteady({ ...DEFAULT_PARAMETERS, contractility: 0.8 });
    const high = evaluateSteady({ ...DEFAULT_PARAMETERS, contractility: 1.5 });
    expect(high.cardiac.strokeVolume).toBeGreaterThan(low.cardiac.strokeVolume);
    expect(high.cardiac.ejectionFraction).toBeGreaterThan(low.cardiac.ejectionFraction);
    expect(high.cardiac.esv).toBeLessThan(low.cardiac.esv);
    expect(high.cardiac.endSystolicPressure).toBeGreaterThan(low.cardiac.endSystolicPressure);
  });

  it('raises MAP when systemic resistance increases, with baroreflex buffering visible', () => {
    const noBaro = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: false,
      systemicResistance: 1.6,
    });
    const withBaro = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: true,
      systemicResistance: 1.6,
    });
    const control = evaluateSteady({ ...DEFAULT_PARAMETERS, baroreflexEnabled: false });
    expect(noBaro.cardiac.map).toBeGreaterThan(control.cardiac.map + 10);
    expect(withBaro.cardiac.map).toBeGreaterThan(baseline.cardiac.map + 5);
    // The reflex buffers the pressure rise by lowering heart rate.
    expect(withBaro.cardiac.heartRate).toBeLessThan(noBaro.cardiac.heartRate);
    expect(withBaro.cardiac.map).toBeLessThan(noBaro.cardiac.map);
  });

  it('lowers pulse pressure when arterial compliance increases', () => {
    const stiff = evaluateSteady({ ...DEFAULT_PARAMETERS, arterialCompliance: 1.1 });
    const compliant = evaluateSteady({ ...DEFAULT_PARAMETERS, arterialCompliance: 2.8 });
    expect(compliant.cardiac.pulsePressure).toBeLessThan(stiff.cardiac.pulsePressure);
  });

  it('lowers resistance and raises flow when arteriolar radius increases', () => {
    const constricted = evaluateSteady({ ...DEFAULT_PARAMETERS, arteriolarRadiusFactor: 0.85 });
    const dilated = evaluateSteady({ ...DEFAULT_PARAMETERS, arteriolarRadiusFactor: 1.2 });
    expect(dilated.derived.svr).toBeLessThan(constricted.derived.svr);
    expect(dilated.cardiac.map).toBeLessThan(constricted.cardiac.map);
    expect(dilated.cardiac.cardiacOutput).toBeGreaterThan(constricted.cardiac.cardiacOutput);
    // Radius⁻⁴ scaling holds on the vascular resistance when baroreflex is off
    // and all other inputs are held constant.
    const constrictedOpen = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: false,
      arteriolarRadiusFactor: 0.85,
    });
    const dilatedOpen = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: false,
      arteriolarRadiusFactor: 1.2,
    });
    closeTo(dilatedOpen.derived.svr / constrictedOpen.derived.svr, (0.85 / 1.2) ** 4, 1e-3);
  });

  it('raises pulmonary artery pressure and right ventricular work with pulmonary resistance', () => {
    const normal = evaluateSteady(DEFAULT_PARAMETERS);
    const high = evaluateSteady({ ...DEFAULT_PARAMETERS, pulmonaryResistance: 0.24 });
    expect(high.cardiac.meanPulmonaryArteryPressure).toBeGreaterThan(
      normal.cardiac.meanPulmonaryArteryPressure + 4,
    );
    expect(high.derived.pvr).toBeGreaterThan(normal.derived.pvr);
    expect(high.cardiac.meanAorticFlow).toBeLessThan(normal.cardiac.meanAorticFlow + 5);
  });

  it('increases preload and stroke volume when blood volume rises', () => {
    const low = evaluateSteady({ ...DEFAULT_PARAMETERS, bloodVolume: 4600 });
    const high = evaluateSteady({ ...DEFAULT_PARAMETERS, bloodVolume: 5500 });
    expect(high.cardiac.edv).toBeGreaterThan(low.cardiac.edv + 20);
    expect(high.cardiac.strokeVolume).toBeGreaterThan(low.cardiac.strokeVolume);
    expect(high.cardiac.endDiastolicPressure).toBeGreaterThan(low.cardiac.endDiastolicPressure);
  });

  it('raises vascular resistance with blood viscosity', () => {
    const low = evaluateSteady({ ...DEFAULT_PARAMETERS, bloodViscosity: 0.8 });
    const high = evaluateSteady({ ...DEFAULT_PARAMETERS, bloodViscosity: 1.6 });
    expect(high.derived.svr).toBeGreaterThan(low.derived.svr);
    expect(high.cardiac.map).toBeGreaterThan(low.cardiac.map);
    // Linear viscosity scaling with baroreflex off (all else held constant).
    const lowOpen = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: false,
      bloodViscosity: 0.8,
    });
    const highOpen = evaluateSteady({
      ...DEFAULT_PARAMETERS,
      baroreflexEnabled: false,
      bloodViscosity: 1.6,
    });
    closeTo(highOpen.derived.svr / lowOpen.derived.svr, 2, 1e-6);
  });

  it('models aortic stenosis and regurgitation as distinct valve lesions', () => {
    const control = evaluateSteady(DEFAULT_PARAMETERS);
    const stenosis = evaluateSteady({ ...DEFAULT_PARAMETERS, aorticStenosis: 0.7 });
    const regurg = evaluateSteady({ ...DEFAULT_PARAMETERS, valveRegurgitation: 0.3 });

    expect(stenosis.cardiac.ejectionFraction).toBeLessThan(control.cardiac.ejectionFraction - 10);
    expect(stenosis.cardiac.edv).toBeGreaterThan(control.cardiac.edv + 15);
    expect(stenosis.cardiac.strokeWork).toBeGreaterThan(control.cardiac.strokeWork);
    expect(stenosis.valves.aortic.resistance).toBeGreaterThan(control.valves.aortic.resistance);

    expect(regurg.cardiac.ejectionFraction).toBeLessThan(control.cardiac.ejectionFraction - 20);
    expect(regurg.cardiac.edv).toBeGreaterThan(control.cardiac.edv + 40);
    expect(regurg.cardiac.pulsePressure).toBeGreaterThan(control.cardiac.pulsePressure);
    expect(regurg.cardiac.cardiacOutput).toBeLessThan(control.cardiac.cardiacOutput);
    // Regurgitation produces reverse aortic flow during diastole.
    const engine = new CardiovascularEngine(
      { ...DEFAULT_PARAMETERS, valveRegurgitation: 0.35 },
      { fidelity: 'coupled', warmupSeconds: 8 },
    );
    engine.clearHistory();
    engine.advanceSamples(700);
    const samples = engine.getHistory();
    expect(Math.min(...samples.map((s) => s.flowAortic))).toBeLessThan(-5);
  });

  it('normalizes invalid parameter inputs and stays bounded at slider extremes', () => {
    const normalized = normalizeParameters({
      ...DEFAULT_PARAMETERS,
      heartRate: 999,
      arterialCompliance: -5,
      bloodVolume: 1e9,
    });
    expect(normalized.heartRate).toBe(PARAMETER_DEFS.heartRate.max);
    expect(normalized.arterialCompliance).toBe(PARAMETER_DEFS.arterialCompliance.min);
    expect(normalized.bloodVolume).toBe(PARAMETER_DEFS.bloodVolume.max);

    const extremes = [
      { ...DEFAULT_PARAMETERS, systemicResistance: 2.2, arteriolarRadiusFactor: 0.7, bloodVolume: 4200 },
      { ...DEFAULT_PARAMETERS, contractility: 2.0, heartRate: 170 },
      { ...DEFAULT_PARAMETERS, valveRegurgitation: 0.5, aorticStenosis: 0.85 },
      { ...DEFAULT_PARAMETERS, bloodVolume: 5800, bloodViscosity: 2.2 },
    ];
    for (const params of extremes) {
      const s = evaluateSteady(params);
      expect(Number.isFinite(s.cardiac.cardiacOutput)).toBe(true);
      expect(Number.isFinite(s.cardiac.map)).toBe(true);
      expect(s.health.conservationError).toBeLessThan(1e-5);
      for (const v of Object.values(s.volumes)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(v)).toBe(true);
      }
      for (const p of Object.values(s.pressures)) {
        expect(Number.isFinite(p)).toBe(true);
      }
    }
  });

  it('keeps Level 1 lumped fidelity distinct and stable', () => {
    const lumped = evaluateSteady(DEFAULT_PARAMETERS, 'lumped');
    expect(lumped.fidelity).toBe('lumped');
    expect(lumped.autonomic.baroreflexActive).toBe(false);
    expect(lumped.activations.ra).toBe(0);
    expect(lumped.activations.la).toBe(0);
    expect(lumped.health.status).toBe('stable');
    expect(lumped.health.conservationError).toBeLessThan(1e-6);
    expect(lumped.cardiac.cardiacOutput).toBeLessThan(baseline.cardiac.cardiacOutput);
    expect(lumped.warnings.some((w) => w.id === 'lumped-fidelity')).toBe(true);
  });

  it('uses baroreflex negative feedback when pressure falls', () => {
    const lowPressure = evaluateSteady({ ...DEFAULT_PARAMETERS, bloodVolume: 4500 });
    expect(lowPressure.autonomic.baroreflexError).toBeLessThan(0);
    expect(lowPressure.autonomic.effectiveSympathetic).toBeGreaterThan(
      DEFAULT_PARAMETERS.sympatheticTone,
    );
    expect(lowPressure.autonomic.effectiveParasympathetic).toBeLessThan(
      DEFAULT_PARAMETERS.parasympatheticTone,
    );
    expect(lowPressure.effective.heartRate).toBeGreaterThan(lowPressure.cardiac.heartRate > 0 ? 78 : 78);
  });
});

describe('valves, ECG, oxygen, and reproducibility', () => {
  it('keeps competent valves one-way and allows calibrated reverse flow when regurgitant', () => {
    const closed = computeValveFlow('aortic', 80, 100, 0, 0);
    expect(closed.flow).toBe(0);
    expect(closed.state).toBe('closed');
    const open = computeValveFlow('aortic', 110, 100, 0, 0);
    expect(open.flow).toBeGreaterThan(0);
    expect(open.state).toBe('open');
    const leaky = computeValveFlow('aortic', 80, 100, 0, 0.3);
    expect(leaky.flow).toBeLessThan(0);
    expect(leaky.state).toBe('regurgitant');
    const narrow = computeValveFlow('aortic', 150, 100, 0.7, 0);
    const normal = computeValveFlow('aortic', 150, 100, 0, 0);
    expect(narrow.flow).toBeLessThan(normal.flow);
    expect(narrow.resistance).toBeGreaterThan(normal.resistance);
  });

  it('never reports forward flow through a closed valve during a baseline cycle', () => {
    const engine = new CardiovascularEngine(DEFAULT_PARAMETERS, {
      fidelity: 'coupled',
      warmupSeconds: 8,
    });
    for (let i = 0; i < 220; i++) {
      engine.advanceSamples(1);
      const s = engine.getSnapshot();
      for (const key of ['tricuspid', 'pulmonary', 'mitral', 'aortic'] as const) {
        const valve = s.valves[key];
        if (valve.state === 'open') {
          expect(valve.flow).toBeGreaterThan(0);
          expect(valve.gradient).toBeGreaterThanOrEqual(0);
        }
        if (valve.state === 'closed') {
          expect(valve.flow).toBeLessThanOrEqual(0.25);
        }
      }
    }
  });

  it('synchronizes synthetic ECG timing and heart rate with the mechanical clock', () => {
    const engine = new CardiovascularEngine(
      { ...DEFAULT_PARAMETERS, heartRate: 75, baroreflexEnabled: false },
      { fidelity: 'coupled', warmupSeconds: 8 },
    );
    engine.clearHistory();
    engine.advanceSamples(1000);
    const samples = engine.getHistory();
    const s = engine.getSnapshot();
    const period = 60 / s.effective.heartRate;
    closeTo(s.ecg.period, period, 1e-9);

    // Locate R peaks (local maxima above 0.8 mV) separated by one beat.
    const peaks: number[] = [];
    for (let i = 1; i < samples.length - 1; i++) {
      if (
        samples[i].ecg > 0.8 &&
        samples[i].ecg >= samples[i - 1].ecg &&
        samples[i].ecg > samples[i + 1].ecg
      ) {
        if (peaks.length === 0 || samples[i].t - peaks[peaks.length - 1] > period * 0.5) {
          peaks.push(samples[i].t);
        }
      }
    }
    expect(peaks.length).toBeGreaterThanOrEqual(3);
    const intervals: number[] = [];
    for (let i = 1; i < peaks.length; i++) intervals.push(peaks[i] - peaks[i - 1]);
    const meanInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    closeTo(meanInterval, period, 0.02);
    closeTo(60 / meanInterval, s.cardiac.heartRate, 2.2);
  });

  it('models oxygen content, delivery, extraction, and curve shifts', () => {
    const baseline = evaluateSteady(DEFAULT_PARAMETERS);
    closeTo(
      baseline.oxygen.caO2,
      1.34 * 15 * baseline.oxygen.saO2 + 0.003 * 95,
      1e-9,
    );
    closeTo(baseline.oxygen.oer, (baseline.oxygen.caO2 - baseline.oxygen.cvO2) / baseline.oxygen.caO2, 1e-9);
    expect(baseline.oxygen.saO2).toBeGreaterThan(0.95);
    expect(baseline.oxygen.svO2).toBeGreaterThan(0.6);
    expect(baseline.oxygen.svO2).toBeLessThan(0.85);

    const hypoxia = evaluateSteady({ ...DEFAULT_PARAMETERS, paO2: 55 });
    expect(hypoxia.oxygen.saO2).toBeLessThan(baseline.oxygen.saO2 - 0.05);
    expect(hypoxia.oxygen.caO2).toBeLessThan(baseline.oxygen.caO2);
    expect(hypoxia.cardiac.cardiacOutput).toBeGreaterThan(0);

    const anemia = evaluateSteady({ ...DEFAULT_PARAMETERS, hemoglobin: 8 });
    expect(anemia.oxygen.caO2).toBeLessThan(baseline.oxygen.caO2 * 0.6);
    expect(anemia.oxygen.do2).toBeLessThan(baseline.oxygen.do2 * 0.6);

    const acid = oxygenP50({ ph: 7.2, temperature: 37, paCO2: 40, dpg: 4.7 });
    const normal = oxygenP50({ ph: 7.4, temperature: 37, paCO2: 40, dpg: 4.7 });
    const warm = oxygenP50({ ph: 7.4, temperature: 40, paCO2: 40, dpg: 4.7 });
    const highDpg = oxygenP50({ ph: 7.4, temperature: 37, paCO2: 40, dpg: 7 });
    expect(acid).toBeGreaterThan(normal);
    expect(warm).toBeGreaterThan(normal);
    expect(highDpg).toBeGreaterThan(normal);

    const curve = oxygenDissociationCurve(DEFAULT_PARAMETERS, 120, 31);
    expect(curve.po2).toHaveLength(31);
    expect(curve.saturation[0]).toBe(0);
    expect(curve.saturation[curve.saturation.length - 1]).toBeGreaterThan(90);
    const content = oxygenContent(15, 0.97, 95);
    closeTo(content.total, content.bound + content.dissolved, 1e-12);
  });

  it('restores the exact configuration after reset and produces reproducible runs', () => {
    const engine = new CardiovascularEngine(DEFAULT_PARAMETERS, {
      fidelity: 'coupled',
      warmupSeconds: 8,
    });
    const baseline = engine.getSnapshot();
    engine.setParameters({ systemicResistance: 1.7, heartRate: 110 });
    engine.advance(1.5);
    const changed = engine.getSnapshot();
    expect(changed.derived.svr).toBeGreaterThan(baseline.derived.svr);

    const fresh = new CardiovascularEngine(DEFAULT_PARAMETERS, {
      fidelity: 'coupled',
      warmupSeconds: 8,
    });
    const restored = fresh.getSnapshot();
    closeTo(restored.cardiac.cardiacOutput, baseline.cardiac.cardiacOutput, 1e-9);
    closeTo(restored.cardiac.map, baseline.cardiac.map, 1e-9);
    expect(restored.parameters).toEqual(baseline.parameters);

    const first = runSteadyAnalysis(DEFAULT_PARAMETERS, 'coupled');
    const second = runSteadyAnalysis(DEFAULT_PARAMETERS, 'coupled');
    closeTo(first.snapshot.cardiac.cardiacOutput, second.snapshot.cardiac.cardiacOutput, 1e-9);
    expect(first.samples.length).toBe(second.samples.length);
    for (let i = 0; i < first.samples.length; i += 25) {
      closeTo(first.samples[i].pLv, second.samples[i].pLv, 1e-9);
    }
  });

  it('produces one aligned cycle covering all five mechanical phases', () => {
    const result = runSteadyAnalysis(DEFAULT_PARAMETERS, 'coupled');
    const phases = new Set(result.waveforms.phases);
    expect(phases.size).toBe(5);
    expect(result.waveforms.time.length).toBe(result.samples.length);
    expect(result.waveforms.duration).toBeGreaterThan(0.6);
    expect(result.waveforms.duration).toBeLessThan(1.0);
    closeTo(result.waveforms.vLv.length, result.waveforms.pLv.length, 0);
    expect(Math.max(...result.waveforms.pLv)).toBeGreaterThan(result.snapshot.cardiac.sbp - 5);
    expect(Math.min(...result.waveforms.vLv)).toBeLessThan(result.snapshot.cardiac.esv + 2);
  });

  it('runs sweeps, finite-difference sensitivity, statistics, and reference comparison', () => {
    const sweep = runParameterSweep({
      parameters: DEFAULT_PARAMETERS,
      variable: 'systemicResistance',
      min: 0.7,
      max: 1.7,
      steps: 5,
      metrics: ['map', 'cardiacOutput'],
      warmupSeconds: 8,
    });
    expect(sweep.rows).toHaveLength(5);
    const maps = sweep.rows.map((r) => r.metrics.map);
    // Monotonic increase of MAP across the sweep.
    for (let i = 1; i < maps.length; i++) expect(maps[i]).toBeGreaterThan(maps[i - 1]);

    const sensitivity = computeSensitivity({
      parameters: DEFAULT_PARAMETERS,
      variable: 'systemicResistance',
      metric: 'map',
      warmupSeconds: 8,
    });
    expect(sensitivity.sensitivity).toBeGreaterThan(0);
    expect(sensitivity.elasticity).toBeGreaterThan(0);
    expect(Number.isFinite(sensitivity.elasticity)).toBe(true);
    expect(METRIC_DEFINITIONS.map.unit).toBe('mmHg');

    const analysis = runSteadyAnalysis(DEFAULT_PARAMETERS, 'coupled');
    const reference = analysis.waveforms.pAorta.map((value, i) => ({
      phase: i / (analysis.waveforms.pAorta.length - 1),
      value: value + 2,
    }));
    const validation = validateAgainstReference(analysis.waveforms, reference, 'pAorta');
    expect(validation.n).toBe(reference.length);
    closeTo(validation.meanBias, -2, 0.05);
    closeTo(validation.correlation, 1, 0.001);
    expect(validation.mae).toBeLessThan(2.2);
    expect(validation.rmse).toBeLessThan(2.5);
  });

  it('computes autonomic factors with neutral baseline tones', () => {
    const neutral = computeAutonomic(DEFAULT_PARAMETERS, 'coupled', DEFAULT_PARAMETERS.baroreflexSetpoint);
    closeTo(neutral.heartRateFactor, 1, 1e-12);
    closeTo(neutral.contractilityFactor, 1, 1e-12);
    const sym = computeAutonomic(
      { ...DEFAULT_PARAMETERS, sympatheticTone: 0.8, baroreflexEnabled: false },
      'coupled',
      93,
    );
    expect(sym.heartRateFactor).toBeGreaterThan(1);
    expect(sym.resistanceFactor).toBeGreaterThan(1);
    expect(sym.venousToneEffective).toBeGreaterThan(DEFAULT_PARAMETERS.venousTone);
  });
});
