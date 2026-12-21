import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type RenderQuality = 'high' | 'medium' | 'low';
export type EcgSweepSpeed = 25 | 50;

export interface SettingsState {
  reducedMotion: boolean;
  highContrast: boolean;
  graphTextScale: number;
  renderQuality: RenderQuality;
  defaultSpeed: number;
  integrationStep: number;
  graphWindowSeconds: number;
  ecgSweepSpeed: EcgSweepSpeed;
  defaultShowLabels: boolean;
  defaultShowParticles: boolean;
  update: (patch: Partial<Omit<SettingsState, 'update' | 'reset'>>) => void;
  reset: () => void;
}

const DEFAULTS = {
  reducedMotion: false,
  highContrast: false,
  graphTextScale: 1,
  renderQuality: 'high' as RenderQuality,
  defaultSpeed: 1,
  integrationStep: 0.002,
  graphWindowSeconds: 8,
  ecgSweepSpeed: 50 as EcgSweepSpeed,
  defaultShowLabels: true,
  defaultShowParticles: true,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      update: (patch) => set(patch),
      reset: () => set({ ...DEFAULTS }),
    }),
    {
      name: 'cardiosim-settings-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        reducedMotion: state.reducedMotion,
        highContrast: state.highContrast,
        graphTextScale: state.graphTextScale,
        renderQuality: state.renderQuality,
        defaultSpeed: state.defaultSpeed,
        integrationStep: state.integrationStep,
        graphWindowSeconds: state.graphWindowSeconds,
        ecgSweepSpeed: state.ecgSweepSpeed,
        defaultShowLabels: state.defaultShowLabels,
        defaultShowParticles: state.defaultShowParticles,
      }),
    },
  ),
);

export function applySettingsToDocument(settings: SettingsState): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.reducedMotion = String(settings.reducedMotion);
  document.documentElement.dataset.contrast = settings.highContrast ? 'high' : 'normal';
  document.documentElement.dataset.graphTextScale = String(settings.graphTextScale);
  document.documentElement.dataset.renderQuality = settings.renderQuality;
}

export const GRAPH_TEXT_SCALE_OPTIONS = [
  { value: 0.9, label: 'Compact (0.9×)' },
  { value: 1, label: 'Standard (1.0×)' },
  { value: 1.15, label: 'Large (1.15×)' },
];
