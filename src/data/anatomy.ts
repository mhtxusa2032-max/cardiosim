import type { SimulationSnapshot } from '@/engine/types';

export type StructureId =
  | 'ra'
  | 'rv'
  | 'la'
  | 'lv'
  | 'tricuspid'
  | 'pulmonary'
  | 'mitral'
  | 'aortic'
  | 'svc'
  | 'ivc'
  | 'pulmonary-arteries'
  | 'pulmonary-veins'
  | 'aorta';

export type StructureCategory = 'chamber' | 'valve' | 'vessel';

export interface AnatomyStructure {
  id: StructureId;
  name: string;
  shortName: string;
  category: StructureCategory;
  circulation: 'pulmonary' | 'systemic' | 'both';
  oxygenation: 'oxygenated' | 'deoxygenated';
  tagline: string;
  description: string;
  function: string;
  anatomy: string;
  color: string;
  /** Approximate 3D anchor in heart-scene units, used for label overlays. */
  anchor: [number, number, number];
}

export const ANATOMY_STRUCTURES: AnatomyStructure[] = [
  {
    id: 'ra',
    name: 'Right atrium',
    shortName: 'RA',
    category: 'chamber',
    circulation: 'systemic',
    oxygenation: 'deoxygenated',
    tagline: 'Venous receiving chamber',
    description:
      'The right atrium receives oxygen-poor blood from the superior and inferior vena cava and moves it into the right ventricle.',
    function:
      'Collects systemic venous return and delivers it across the tricuspid valve. In the coupled model, atrial contraction adds a late-diastolic volume boost.',
    anatomy:
      'A thin-walled chamber forming the right upper border of the heart. The sinoatrial node sits near its junction with the superior vena cava.',
    color: '#5799E8',
    anchor: [-1.25, 1.0, 0.5],
  },
  {
    id: 'rv',
    name: 'Right ventricle',
    shortName: 'RV',
    category: 'chamber',
    circulation: 'pulmonary',
    oxygenation: 'deoxygenated',
    tagline: 'Pulmonary pump',
    description:
      'The right ventricle ejects oxygen-poor blood through the pulmonary valve into the pulmonary arteries and on to the lungs.',
    function:
      'Generates the lower systolic pressure needed for the pulmonary circuit. Its free wall is thinner and more compliant than the left ventricle.',
    anatomy:
      'A crescent-shaped chamber on the anterior surface of the heart. Trabeculae carneae give its inner wall a ridged texture.',
    color: '#4C86CE',
    anchor: [-0.45, -0.55, 0.95],
  },
  {
    id: 'la',
    name: 'Left atrium',
    shortName: 'LA',
    category: 'chamber',
    circulation: 'pulmonary',
    oxygenation: 'oxygenated',
    tagline: 'Oxygenated receiving chamber',
    description:
      'The left atrium receives oxygen-rich blood from the pulmonary veins and delivers it to the left ventricle through the mitral valve.',
    function:
      'Acts as a reservoir, conduit, and contractile booster. Atrial contraction completes ventricular filling just before systole.',
    anatomy:
      'The most posterior chamber of the heart. It forms most of the base and lies immediately in front of the esophagus.',
    color: '#E87579',
    anchor: [0.95, 0.95, -0.35],
  },
  {
    id: 'lv',
    name: 'Left ventricle',
    shortName: 'LV',
    category: 'chamber',
    circulation: 'systemic',
    oxygenation: 'oxygenated',
    tagline: 'Systemic pressure pump',
    description:
      'The left ventricle is the main systemic pump. It ejects oxygen-rich blood through the aortic valve into the aorta.',
    function:
      'Generates high systolic pressure to overcome systemic vascular resistance. Its output is the cardiac output shown across CardioSim.',
    anatomy:
      'The thickest chamber, forming the cardiac apex. Its ellipsoidal shape and spiral muscle fibers produce a twisting contraction.',
    color: '#E2555C',
    anchor: [0.8, -0.8, 0.7],
  },
  {
    id: 'tricuspid',
    name: 'Tricuspid valve',
    shortName: 'TV',
    category: 'valve',
    circulation: 'systemic',
    oxygenation: 'deoxygenated',
    tagline: 'Right atrioventricular valve',
    description:
      'The tricuspid valve guards the opening between the right atrium and right ventricle.',
    function:
      'Opens when right atrial pressure exceeds right ventricular pressure (diastole) and closes when ventricular pressure rises (systole), preventing backflow.',
    anatomy:
      'Has three leaflets — anterior, posterior, and septal — anchored by chordae tendineae to papillary muscles.',
    color: '#8FBEF2',
    anchor: [-0.92, 0.32, 0.68],
  },
  {
    id: 'pulmonary',
    name: 'Pulmonary valve',
    shortName: 'PV',
    category: 'valve',
    circulation: 'pulmonary',
    oxygenation: 'deoxygenated',
    tagline: 'Right semilunar valve',
    description:
      'The pulmonary valve separates the right ventricle from the pulmonary trunk.',
    function:
      'Opens during right ventricular ejection and closes when pulmonary artery pressure exceeds right ventricular pressure, preventing diastolic backflow.',
    anatomy:
      'Three pocket-like semilunar cusps (anterior, left, and right) that fill with blood to seal the orifice.',
    color: '#6FA4E4',
    anchor: [-0.3, 0.62, 0.6],
  },
  {
    id: 'mitral',
    name: 'Mitral valve',
    shortName: 'MV',
    category: 'valve',
    circulation: 'pulmonary',
    oxygenation: 'oxygenated',
    tagline: 'Left atrioventricular valve',
    description:
      'The mitral valve guards the opening between the left atrium and left ventricle.',
    function:
      'Opens during left ventricular filling and closes during systole. It is the main site modeled by the regurgitation input.',
    anatomy:
      'Has two leaflets — anterior and posterior — supported by a fibrous annulus and chordae tendineae.',
    color: '#F5A0A3',
    anchor: [0.68, 0.25, 0.45],
  },
  {
    id: 'aortic',
    name: 'Aortic valve',
    shortName: 'AV',
    category: 'valve',
    circulation: 'systemic',
    oxygenation: 'oxygenated',
    tagline: 'Left semilunar valve',
    description:
      'The aortic valve separates the left ventricle from the aorta.',
    function:
      'Opens when left ventricular pressure exceeds aortic pressure. Forward obstruction is modeled by the aortic stenosis input.',
    anatomy:
      'Three semilunar cusps sit at the aortic root. The coronary arteries arise from the sinuses just above it.',
    color: '#FF8A8F',
    anchor: [0.35, 0.42, 0.55],
  },
  {
    id: 'svc',
    name: 'Superior vena cava',
    shortName: 'SVC',
    category: 'vessel',
    circulation: 'systemic',
    oxygenation: 'deoxygenated',
    tagline: 'Upper-body venous return',
    description:
      'The superior vena cava drains oxygen-poor blood from the head, neck, upper limbs, and chest into the right atrium.',
    function:
      'Carries roughly one third of systemic venous return in this simplified model; flow scales with the engine’s venous-return flow.',
    anatomy:
      'A large valve-less vein formed by the union of the brachiocephalic veins, entering the upper right atrium.',
    color: '#4F8CD6',
    anchor: [-1.15, 1.85, 0.15],
  },
  {
    id: 'ivc',
    name: 'Inferior vena cava',
    shortName: 'IVC',
    category: 'vessel',
    circulation: 'systemic',
    oxygenation: 'deoxygenated',
    tagline: 'Lower-body venous return',
    description:
      'The inferior vena cava returns oxygen-poor blood from the abdomen, pelvis, and lower limbs to the right atrium.',
    function:
      'Carries roughly two thirds of systemic venous return in this simplified model; flow scales with the engine’s venous-return flow.',
    anatomy:
      'The largest vein in the body, running along the posterior abdominal wall and passing through the diaphragm.',
    color: '#4F8CD6',
    anchor: [-1.05, -1.55, -0.25],
  },
  {
    id: 'pulmonary-arteries',
    name: 'Pulmonary arteries',
    shortName: 'PA',
    category: 'vessel',
    circulation: 'pulmonary',
    oxygenation: 'deoxygenated',
    tagline: 'Blood to the lungs',
    description:
      'The pulmonary trunk divides into right and left pulmonary arteries that carry oxygen-poor blood to the lungs.',
    function:
      'Receives the full right ventricular output. Pressure here is lower than systemic arterial pressure.',
    anatomy:
      'The pulmonary trunk leaves the right ventricle anterior to the aorta and divides below the aortic arch.',
    color: '#5799E8',
    anchor: [-0.55, 1.45, 0.1],
  },
  {
    id: 'pulmonary-veins',
    name: 'Pulmonary veins',
    shortName: 'PVn',
    category: 'vessel',
    circulation: 'pulmonary',
    oxygenation: 'oxygenated',
    tagline: 'Oxygenated return to the heart',
    description:
      'Four pulmonary veins return oxygen-rich blood from the lungs to the left atrium.',
    function:
      'Completes the pulmonary circuit. Flow equals pulmonary capillary flow at steady state.',
    anatomy:
      'Two right and two left pulmonary veins enter the posterior wall of the left atrium; they carry the only veins in the body with oxygen-rich blood.',
    color: '#F06469',
    anchor: [1.45, 1.15, -0.45],
  },
  {
    id: 'aorta',
    name: 'Aorta',
    shortName: 'Ao',
    category: 'vessel',
    circulation: 'systemic',
    oxygenation: 'oxygenated',
    tagline: 'Main systemic artery',
    description:
      'The aorta receives oxygen-rich blood from the left ventricle and distributes it to the systemic circulation.',
    function:
      'Its elastic wall stores part of the stroke volume during systole (the Windkessel effect) and recoils during diastole to maintain flow.',
    anatomy:
      'Ascending aorta → aortic arch → descending thoracic and abdominal aorta. The arch gives rise to the brachiocephalic, left common carotid, and left subclavian arteries.',
    color: '#F06469',
    anchor: [0.4, 1.55, 0.0],
  },
];

export const STRUCTURE_BY_ID: Record<StructureId, AnatomyStructure> = Object.fromEntries(
  ANATOMY_STRUCTURES.map((s) => [s.id, s]),
) as Record<StructureId, AnatomyStructure>;

export interface StructureReading {
  id: StructureId;
  headline: string;
  headlineUnit: string;
  rows: { label: string; value: string; unit: string }[];
  note: string;
}

const fmt = (v: number, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits) : '—');
const pct = (v: number, digits = 0) => `${(v * 100).toFixed(digits)}%`;

export function getStructureReading(
  id: StructureId,
  snapshot: SimulationSnapshot,
): StructureReading {
  const { pressures, volumes, flows, valves, elastances, activations } = snapshot;
  switch (id) {
    case 'ra':
      return {
        id,
        headline: fmt(pressures.ra, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Volume', value: fmt(volumes.ra, 1), unit: 'mL' },
          { label: 'Elastance', value: fmt(elastances.ra, 3), unit: 'mmHg/mL' },
          {
            label: 'Contraction',
            value: activations.ra > 0.15 ? 'Active' : 'Relaxed',
            unit: '',
          },
          { label: 'Inflow (venous return)', value: fmt(flows.venousReturn, 0), unit: 'mL/s' },
          { label: 'Outflow (tricuspid)', value: fmt(flows.tricuspid, 0), unit: 'mL/s' },
          { label: 'Tricuspid valve', value: valves.tricuspid.state, unit: '' },
        ],
        note:
          'Pressure is instantaneous within the current cycle. Mean CVP for the last beat is shown in the haemodynamics panels.',
      };
    case 'rv':
      return {
        id,
        headline: fmt(pressures.rv, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Volume', value: fmt(volumes.rv, 1), unit: 'mL' },
          { label: 'Elastance', value: fmt(elastances.rv, 3), unit: 'mmHg/mL' },
          {
            label: 'Contraction',
            value: activations.rv > 0.15 ? 'Active' : 'Relaxed',
            unit: '',
          },
          { label: 'Inflow (tricuspid)', value: fmt(flows.tricuspid, 0), unit: 'mL/s' },
          { label: 'Outflow (pulmonary)', value: fmt(flows.pulmonary, 0), unit: 'mL/s' },
          { label: 'Peak pressure (last beat)', value: fmt(snapshot.cardiac.meanPulmonaryArteryPressure + 8, 1), unit: 'mmHg' },
        ],
        note:
          'The right ventricle pumps the same average flow as the left ventricle at steady state against a much lower resistance.',
      };
    case 'la':
      return {
        id,
        headline: fmt(pressures.la, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Volume', value: fmt(volumes.la, 1), unit: 'mL' },
          { label: 'Elastance', value: fmt(elastances.la, 3), unit: 'mmHg/mL' },
          {
            label: 'Contraction',
            value: activations.la > 0.15 ? 'Active' : 'Relaxed',
            unit: '',
          },
          { label: 'Inflow (pulmonary veins)', value: fmt(flows.pulmonaryVenousReturn, 0), unit: 'mL/s' },
          { label: 'Outflow (mitral)', value: fmt(flows.mitral, 0), unit: 'mL/s' },
          { label: 'Mean pressure (last beat)', value: fmt(snapshot.cardiac.meanPulmonaryVeinPressure, 1), unit: 'mmHg' },
        ],
        note:
          'The left atrium is a low-pressure reservoir. Its active contraction contributes the final part of ventricular filling.',
      };
    case 'lv':
      return {
        id,
        headline: fmt(pressures.lv, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Volume', value: fmt(volumes.lv, 1), unit: 'mL' },
          { label: 'Elastance', value: fmt(elastances.lv, 3), unit: 'mmHg/mL' },
          {
            label: 'Contraction',
            value: activations.lv > 0.15 ? 'Active' : 'Relaxed',
            unit: '',
          },
          { label: 'Inflow (mitral)', value: fmt(flows.mitral, 0), unit: 'mL/s' },
          { label: 'Outflow (aortic)', value: fmt(flows.aortic, 0), unit: 'mL/s' },
          { label: 'Aortic valve', value: valves.aortic.state, unit: '' },
        ],
        note:
          'LV pressure, volume, and elastance drive the pressure–volume loop. Instantaneous values are shown; beat summaries use the last complete cycle.',
      };
    case 'tricuspid': {
      const v = valves.tricuspid;
      return {
        id,
        headline: v.state === 'open' ? 'Open' : v.state === 'regurgitant' ? 'Regurgitant' : 'Closed',
        headlineUnit: '',
        rows: [
          { label: 'Flow (RA → RV)', value: fmt(v.flow, 0), unit: 'mL/s' },
          { label: 'Pressure gradient', value: fmt(v.gradient, 1), unit: 'mmHg' },
          { label: 'Opening fraction', value: pct(v.opening), unit: '' },
          { label: 'Forward resistance', value: fmt(v.resistance, 3), unit: 'mmHg·s/mL' },
        ],
        note:
          'The valve opens when right atrial pressure exceeds right ventricular pressure. Regurgitation adds reverse leak down an adverse gradient.',
      };
    }
    case 'pulmonary': {
      const v = valves.pulmonary;
      return {
        id,
        headline: v.state === 'open' ? 'Open' : v.state === 'regurgitant' ? 'Regurgitant' : 'Closed',
        headlineUnit: '',
        rows: [
          { label: 'Flow (RV → PA)', value: fmt(v.flow, 0), unit: 'mL/s' },
          { label: 'Pressure gradient', value: fmt(v.gradient, 1), unit: 'mmHg' },
          { label: 'Opening fraction', value: pct(v.opening), unit: '' },
          { label: 'Forward resistance', value: fmt(v.resistance, 3), unit: 'mmHg·s/mL' },
        ],
        note:
          'The pulmonary valve opens during right ventricular ejection and closes as right ventricular pressure falls below pulmonary artery pressure.',
      };
    }
    case 'mitral': {
      const v = valves.mitral;
      return {
        id,
        headline: v.state === 'open' ? 'Open' : v.state === 'regurgitant' ? 'Regurgitant' : 'Closed',
        headlineUnit: '',
        rows: [
          { label: 'Flow (LA → LV)', value: fmt(v.flow, 0), unit: 'mL/s' },
          { label: 'Pressure gradient', value: fmt(v.gradient, 1), unit: 'mmHg' },
          { label: 'Opening fraction', value: pct(v.opening), unit: '' },
          { label: 'Forward resistance', value: fmt(v.resistance, 3), unit: 'mmHg·s/mL' },
        ],
        note:
          'Mitral inflow fills the left ventricle during diastole. With regurgitation, a negative gradient drives reverse flow into the left atrium.',
      };
    }
    case 'aortic': {
      const v = valves.aortic;
      return {
        id,
        headline: v.state === 'open' ? 'Open' : v.state === 'regurgitant' ? 'Regurgitant' : 'Closed',
        headlineUnit: '',
        rows: [
          { label: 'Flow (LV → aorta)', value: fmt(v.flow, 0), unit: 'mL/s' },
          { label: 'Pressure gradient', value: fmt(v.gradient, 1), unit: 'mmHg' },
          { label: 'Opening fraction', value: pct(v.opening), unit: '' },
          { label: 'Forward resistance', value: fmt(v.resistance, 3), unit: 'mmHg·s/mL' },
          { label: 'Stenosis severity', value: fmt(snapshot.parameters.aorticStenosis, 2), unit: '' },
        ],
        note:
          'Aortic stenosis raises forward resistance as (1 − severity)³. This increases left ventricular afterload and systolic work.',
      };
    }
    case 'svc': {
      const q = flows.venousReturn * 0.33;
      return {
        id,
        headline: fmt((pressures.sv + pressures.ra) / 2, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Representative pressure', value: fmt((pressures.sv + pressures.ra) / 2, 1), unit: 'mmHg' },
          { label: 'Model flow (≈ 33% of venous return)', value: fmt(q, 0), unit: 'mL/s' },
          { label: 'Oxygen saturation', value: pct(snapshot.oxygen.svO2), unit: '' },
          { label: 'Return compartment', value: 'Venous return', unit: '' },
        ],
        note:
          'The model lumps the venae cavae into one venous-return pathway. The SVC/IVC flow split is an illustrative display approximation of that pathway.',
      };
    }
    case 'ivc': {
      const q = flows.venousReturn * 0.67;
      return {
        id,
        headline: fmt((pressures.sv + pressures.ra) / 2, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Representative pressure', value: fmt((pressures.sv + pressures.ra) / 2, 1), unit: 'mmHg' },
          { label: 'Model flow (≈ 67% of venous return)', value: fmt(q, 0), unit: 'mL/s' },
          { label: 'Oxygen saturation', value: pct(snapshot.oxygen.svO2), unit: '' },
          { label: 'Return compartment', value: 'Venous return', unit: '' },
        ],
        note:
          'The model lumps the venae cavae into one venous-return pathway. The SVC/IVC flow split is an illustrative display approximation of that pathway.',
      };
    }
    case 'pulmonary-arteries': {
      const vessel = snapshot.vessels.find((v) => v.id === 'pulmonary-arteries');
      return {
        id,
        headline: fmt(pressures.pa, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Instantaneous pressure', value: fmt(pressures.pa, 1), unit: 'mmHg' },
          { label: 'Mean pressure (last beat)', value: fmt(snapshot.cardiac.meanPulmonaryArteryPressure, 1), unit: 'mmHg' },
          { label: 'Flow (pulmonary circuit)', value: fmt(flows.pulmonaryCirculation, 0), unit: 'mL/s' },
          { label: 'Segment resistance', value: fmt(vessel?.resistanceDyn ?? 0, 0), unit: 'dyn·s·cm⁻⁵' },
        ],
        note:
          'Pulmonary artery pressure is pulsatile and much lower than aortic pressure. Flow equals left ventricular output at steady state.',
      };
    }
    case 'pulmonary-veins': {
      const vessel = snapshot.vessels.find((v) => v.id === 'pulmonary-veins');
      return {
        id,
        headline: fmt(pressures.pv, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Instantaneous pressure', value: fmt(pressures.pv, 1), unit: 'mmHg' },
          { label: 'Mean pressure (last beat)', value: fmt(snapshot.cardiac.meanPulmonaryVeinPressure, 1), unit: 'mmHg' },
          { label: 'Outflow to left atrium', value: fmt(flows.pulmonaryVenousReturn, 0), unit: 'mL/s' },
          { label: 'Compliance', value: fmt(vessel?.compliance ?? 0, 1), unit: 'mL/mmHg' },
        ],
        note:
          'Pulmonary veins return oxygen-rich blood to the left atrium. Their pressure is set by the pulmonary venous compliance compartment.',
      };
    }
    case 'aorta': {
      const vessel = snapshot.vessels.find((v) => v.id === 'systemic-arteries');
      return {
        id,
        headline: fmt(pressures.sa, 1),
        headlineUnit: 'mmHg',
        rows: [
          { label: 'Instantaneous pressure', value: fmt(pressures.sa, 1), unit: 'mmHg' },
          { label: 'Last-beat pressure', value: `${fmt(snapshot.cardiac.sbp, 0)}/${fmt(snapshot.cardiac.dbp, 0)}`, unit: 'mmHg' },
          { label: 'Aortic valve flow', value: fmt(flows.aortic, 0), unit: 'mL/s' },
          { label: 'Arterial compliance', value: fmt(snapshot.effective.arterialCompliance, 2), unit: 'mL/mmHg' },
          { label: 'Oxygen saturation', value: pct(snapshot.oxygen.saO2, 1), unit: '' },
          { label: 'Proximal segment resistance', value: fmt(vessel?.resistanceDyn ?? 0, 0), unit: 'dyn·s·cm⁻⁵' },
        ],
        note:
          'The aorta and large arteries form the compliant Windkessel chamber in the model. Their stored volume converts pulsatile ejection into continuous peripheral flow.',
      };
    }
  }
}

export const CATEGORY_LABELS: Record<StructureCategory, string> = {
  chamber: 'Chambers',
  valve: 'Valves',
  vessel: 'Great vessels',
};
