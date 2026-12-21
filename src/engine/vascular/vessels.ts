import type {
  CardiovascularParameters,
  CompartmentKey,
  EffectiveState,
  NetworkFlows,
  VesselReading,
} from '../types';
import { toDyn } from '../math';

export interface VesselModelConstants {
  cSv: number;
  cPa: number;
  cPv: number;
  rVenousReturn: number;
  rPulmonaryVenousReturn: number;
}

export const VESSEL_MODEL_CONSTANTS: VesselModelConstants = {
  cSv: 80,
  cPa: 4,
  cPv: 7,
  rVenousReturn: 0.04,
  rPulmonaryVenousReturn: 0.022,
};

export const SYSTEMIC_FRACTIONS = {
  arteries: 0.11,
  arterioles: 0.57,
  capillaries: 0.23,
  venules: 0.035,
  veins: 0.055,
};

export const PULMONARY_FRACTIONS = {
  arteries: 0.32,
  capillaries: 0.46,
  veins: 0.22,
};

export const VESSEL_REFERENCE = {
  arteryRadiusMm: 3.0,
  arterioleRadiusMm: 0.06,
  capillaryRadiusMm: 0.004,
  venuleRadiusMm: 0.025,
  veinRadiusMm: 2.8,
  venaCavaRadiusMm: 10,
  pulmonaryArteryRadiusMm: 9,
  pulmonaryCapillaryRadiusMm: 0.005,
  pulmonaryVeinRadiusMm: 7,
};

export function buildVesselReadings(
  pressures: Record<CompartmentKey, number>,
  flows: NetworkFlows,
  params: CardiovascularParameters,
  effective: EffectiveState,
): VesselReading[] {
  const rSys = effective.systemicResistance;
  const rPulm = effective.pulmonaryResistance;
  const qSys = flows.systemic;
  const qPulm = flows.pulmonaryCirculation;
  const pSysIn = pressures.sa;
  const pSysOut = pressures.sv;
  const systemicDrop = pSysIn - pSysOut;

  let node = pSysIn;
  const sysNodes: number[] = [];
  for (const f of [
    SYSTEMIC_FRACTIONS.arteries,
    SYSTEMIC_FRACTIONS.arterioles,
    SYSTEMIC_FRACTIONS.capillaries,
    SYSTEMIC_FRACTIONS.venules,
    SYSTEMIC_FRACTIONS.veins,
  ]) {
    const next = node - systemicDrop * f;
    sysNodes.push(next);
    node = next;
  }

  const pPulmIn = pressures.pa;
  const pPulmOut = pressures.pv;
  const pulmDrop = pPulmIn - pPulmOut;
  let pNode = pPulmIn;
  const pulmNodes: number[] = [];
  for (const f of [
    PULMONARY_FRACTIONS.arteries,
    PULMONARY_FRACTIONS.capillaries,
    PULMONARY_FRACTIONS.veins,
  ]) {
    const next = pNode - pulmDrop * f;
    pulmNodes.push(next);
    pNode = next;
  }

  const c = VESSEL_MODEL_CONSTANTS;
  const rVr = c.rVenousReturn * (0.7 + 0.3 * params.bloodViscosity);
  const rPvr = c.rPulmonaryVenousReturn * (0.7 + 0.3 * params.bloodViscosity);

  const make = (
    id: string,
    label: string,
    type: string,
    circulation: 'systemic' | 'pulmonary',
    pIn: number,
    pOut: number,
    flow: number,
    resistanceModel: number,
    radiusMm: number,
    baselineRadiusMm: number,
    compliance: number,
    radiusEditable = false,
  ): VesselReading => ({
    id,
    label,
    type,
    circulation,
    pressureIn: pIn,
    pressureOut: pOut,
    pressure: (pIn + pOut) / 2,
    flow,
    resistance: resistanceModel,
    resistanceDyn: toDyn(Math.max(0, resistanceModel)),
    radiusMm,
    baselineRadiusMm,
    compliance,
    radiusEditable,
  });

  return [
    make(
      'systemic-arteries',
      'Systemic arteries',
      'Elastic arteries',
      'systemic',
      pSysIn,
      sysNodes[0],
      qSys,
      rSys * SYSTEMIC_FRACTIONS.arteries,
      VESSEL_REFERENCE.arteryRadiusMm,
      VESSEL_REFERENCE.arteryRadiusMm,
      params.arterialCompliance * 0.65,
    ),
    make(
      'arterioles',
      'Arterioles',
      'Resistance vessels',
      'systemic',
      sysNodes[0],
      sysNodes[1],
      qSys,
      rSys * SYSTEMIC_FRACTIONS.arterioles,
      VESSEL_REFERENCE.arterioleRadiusMm * params.arteriolarRadiusFactor,
      VESSEL_REFERENCE.arterioleRadiusMm,
      params.arterialCompliance * 0.25,
      true,
    ),
    make(
      'capillaries',
      'Systemic capillaries',
      'Exchange vessels',
      'systemic',
      sysNodes[1],
      sysNodes[2],
      qSys,
      rSys * SYSTEMIC_FRACTIONS.capillaries,
      VESSEL_REFERENCE.capillaryRadiusMm,
      VESSEL_REFERENCE.capillaryRadiusMm,
      0.05,
    ),
    make(
      'venules',
      'Venules',
      'Collection vessels',
      'systemic',
      sysNodes[2],
      sysNodes[3],
      qSys,
      rSys * SYSTEMIC_FRACTIONS.venules,
      VESSEL_REFERENCE.venuleRadiusMm,
      VESSEL_REFERENCE.venuleRadiusMm,
      c.cSv * 0.05,
    ),
    make(
      'systemic-veins',
      'Systemic veins',
      'Capacitance vessels',
      'systemic',
      sysNodes[3],
      pSysOut,
      qSys,
      rSys * SYSTEMIC_FRACTIONS.veins,
      VESSEL_REFERENCE.veinRadiusMm,
      VESSEL_REFERENCE.veinRadiusMm,
      c.cSv * 0.83,
    ),
    make(
      'vena-cava',
      'Vena cava',
      'Venous return',
      'systemic',
      pSysOut,
      pressures.ra,
      flows.venousReturn,
      rVr,
      VESSEL_REFERENCE.venaCavaRadiusMm,
      VESSEL_REFERENCE.venaCavaRadiusMm,
      c.cSv * 0.12,
    ),
    make(
      'pulmonary-arteries',
      'Pulmonary arteries',
      'Elastic arteries',
      'pulmonary',
      pPulmIn,
      pulmNodes[0],
      qPulm,
      rPulm * PULMONARY_FRACTIONS.arteries,
      VESSEL_REFERENCE.pulmonaryArteryRadiusMm,
      VESSEL_REFERENCE.pulmonaryArteryRadiusMm,
      c.cPa * 0.7,
    ),
    make(
      'pulmonary-capillaries',
      'Pulmonary capillaries',
      'Exchange vessels',
      'pulmonary',
      pulmNodes[0],
      pulmNodes[1],
      qPulm,
      rPulm * PULMONARY_FRACTIONS.capillaries,
      VESSEL_REFERENCE.pulmonaryCapillaryRadiusMm,
      VESSEL_REFERENCE.pulmonaryCapillaryRadiusMm,
      0.05,
    ),
    make(
      'pulmonary-veins',
      'Pulmonary veins',
      'Capacitance vessels',
      'pulmonary',
      pulmNodes[1],
      pPulmOut,
      qPulm,
      rPulm * PULMONARY_FRACTIONS.veins,
      VESSEL_REFERENCE.pulmonaryVeinRadiusMm,
      VESSEL_REFERENCE.pulmonaryVeinRadiusMm,
      c.cPv * 0.85,
    ),
    make(
      'pulmonary-venous-return',
      'Pulmonary venous return',
      'Venous return',
      'pulmonary',
      pPulmOut,
      pressures.la,
      flows.pulmonaryVenousReturn,
      rPvr,
      VESSEL_REFERENCE.pulmonaryVeinRadiusMm,
      VESSEL_REFERENCE.pulmonaryVeinRadiusMm,
      c.cPv * 0.15,
    ),
  ];
}
