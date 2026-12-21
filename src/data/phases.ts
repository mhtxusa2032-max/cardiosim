import type { CardiacPhase } from '@/engine/types';

export interface PhaseInfo {
  id: CardiacPhase;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
  mechanicalEvent: string;
  valves: string;
}

export const PHASES: PhaseInfo[] = [
  {
    id: 'atrial-systole',
    label: 'Atrial systole',
    shortLabel: 'Atrial systole',
    color: '#E8B45B',
    description:
      'The atria contract and add a final volume to the ventricles. This “atrial kick” completes ventricular filling.',
    mechanicalEvent: 'Atria contract; AV valves remain open; semilunar valves stay closed.',
    valves: 'Tricuspid and mitral open · Pulmonary and aortic closed',
  },
  {
    id: 'isovolumetric-contraction',
    label: 'Isovolumetric contraction',
    shortLabel: 'Isovolumetric contraction',
    color: '#D95D63',
    description:
      'Ventricular pressure rises steeply while ventricular volume is nearly constant because all four valves are closed.',
    mechanicalEvent: 'Ventricles contract; AV valves close; semilunar valves have not opened yet.',
    valves: 'All four valves closed',
  },
  {
    id: 'ventricular-ejection',
    label: 'Ventricular ejection',
    shortLabel: 'Ejection',
    color: '#F06469',
    description:
      'Ventricular pressure exceeds arterial pressure, the semilunar valves open, and blood is ejected into the aorta and pulmonary arteries.',
    mechanicalEvent: 'Ventricles eject; pulmonary and aortic valves open; AV valves stay closed.',
    valves: 'Pulmonary and aortic open · Tricuspid and mitral closed',
  },
  {
    id: 'isovolumetric-relaxation',
    label: 'Isovolumetric relaxation',
    shortLabel: 'Isovolumetric relaxation',
    color: '#9A8BE8',
    description:
      'The ventricles relax with all valves closed. Pressure falls sharply while volume stays near the end-systolic volume.',
    mechanicalEvent: 'Ventricles relax; semilunar valves close; AV valves have not opened yet.',
    valves: 'All four valves closed',
  },
  {
    id: 'ventricular-filling',
    label: 'Ventricular filling',
    shortLabel: 'Filling',
    color: '#5799E8',
    description:
      'Atrioventricular valves are open and venous return fills the relaxing ventricles. Most filling is passive before atrial systole.',
    mechanicalEvent: 'Ventricles fill passively; tricuspid and mitral valves open; semilunar valves closed.',
    valves: 'Tricuspid and mitral open · Pulmonary and aortic closed',
  },
];

export const PHASE_BY_ID: Record<CardiacPhase, PhaseInfo> = Object.fromEntries(
  PHASES.map((p) => [p.id, p]),
) as Record<CardiacPhase, PhaseInfo>;
