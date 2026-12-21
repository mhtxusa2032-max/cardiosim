import { create } from 'zustand';
import type {
  CardiacPhase,
  CardiovascularParameters,
  ModelFidelity,
  SimulationSnapshot,
} from '@/engine/types';
import { DEFAULT_PARAMETERS, normalizeParameters } from '@/engine/parameters';
import { evaluateSteady } from '@/engine/analysis';
import { CardiovascularEngine } from '@/engine/CardiovascularEngine';
import { scenarioParameters } from '@/data/scenarios';
import type { StructureId } from '@/data/anatomy';
import type { EngineConfigSnapshot } from '@/types/notebook';
import { uid } from '@/utils/format';
import { useSettingsStore } from './useSettingsStore';
import { toast } from './useToastStore';

export type HeartLayerKey =
  | 'chambers'
  | 'valves'
  | 'vessels'
  | 'labels'
  | 'flow'
  | 'conduction';

export type HeartLayers = Record<HeartLayerKey, boolean>;
export type HeartViewMode = 'exterior' | 'cutaway';
export type FlowColorMode = 'oxygenation' | 'pressure' | 'velocity' | 'segment';

export interface CompareTrayItem {
  id: string;
  label: string;
  source: 'current' | 'notebook' | 'experiment';
  config: EngineConfigSnapshot;
}

interface ConfigSnapshot {
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  scenarioId: string;
}

const LIVE_WARMUP = 10;
const initialSettings = useSettingsStore.getState();

function makeEngine(
  params: CardiovascularParameters,
  fidelity: ModelFidelity,
  integrationStep: number,
): CardiovascularEngine {
  return new CardiovascularEngine(params, {
    fidelity,
    integrationStep,
    warmupSeconds: LIVE_WARMUP,
  });
}

let engine = makeEngine(DEFAULT_PARAMETERS, 'coupled', initialSettings.integrationStep);
let baselineSnapshot = evaluateSteady(DEFAULT_PARAMETERS, 'coupled', LIVE_WARMUP);
let lastUiAt = 0;
let lastHistoryAt = 0;
let historyRevision = 0;
let engineRevision = 0;
let coalesceKey = '';
let coalesceAt = 0;
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

export function getEngine(): CardiovascularEngine {
  return engine;
}

export function getBaselineSnapshot(): SimulationSnapshot {
  return baselineSnapshot;
}

export function getSimulationHistory(seconds: number) {
  return engine.getHistoryWindow(seconds);
}

export function getFullSimulationHistory() {
  return engine.getHistory();
}

function configOf(state: {
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  scenarioId: string;
}): ConfigSnapshot {
  return {
    params: { ...state.params },
    fidelity: state.fidelity,
    scenarioId: state.scenarioId,
  };
}

interface SimulationState {
  params: CardiovascularParameters;
  fidelity: ModelFidelity;
  scenarioId: string;
  activeExperimentId: string | null;
  snapshot: SimulationSnapshot;
  running: boolean;
  speed: number;
  frame: number;
  historyVersion: number;
  engineVersion: number;
  selectedStructure: StructureId | null;
  layers: HeartLayers;
  viewMode: HeartViewMode;
  flowColorMode: FlowColorMode;
  particleDensity: number;
  highlightedVariables: string[];
  compareTray: CompareTrayItem[];
  undoStack: ConfigSnapshot[];
  redoStack: ConfigSnapshot[];

  tick: (realDt: number) => void;
  toggleRunning: () => void;
  setRunning: (running: boolean) => void;
  setSpeed: (speed: number) => void;
  resetSimulation: () => void;
  applyScenario: (scenarioId: string) => void;
  setFidelity: (fidelity: ModelFidelity) => void;
  updateParameters: (
    patch: Partial<CardiovascularParameters>,
    options?: { historyKey?: string; markCustom?: boolean },
  ) => void;
  resetParameter: (key: keyof CardiovascularParameters) => void;
  setActiveExperiment: (id: string | null) => void;
  jumpToPhase: (phase: CardiacPhase) => void;
  stepSimulation: (seconds?: number) => void;
  selectStructure: (id: StructureId | null) => void;
  setLayer: (key: HeartLayerKey, visible: boolean) => void;
  setLayers: (patch: Partial<HeartLayers>) => void;
  setViewMode: (mode: HeartViewMode) => void;
  setFlowColorMode: (mode: FlowColorMode) => void;
  setParticleDensity: (density: number) => void;
  setHighlightedVariables: (keys: string[], durationMs?: number) => void;
  undo: () => void;
  redo: () => void;
  loadConfiguration: (
    config: EngineConfigSnapshot,
    options?: { label?: string; silent?: boolean },
  ) => void;
  rebuildEngine: () => void;
  addToCompare: (item: Omit<CompareTrayItem, 'id'> & { id?: string }) => boolean;
  addCurrentToCompare: (label?: string) => boolean;
  removeFromCompare: (id: string) => void;
  clearCompare: () => void;
}

const initialSnapshot = engine.getSnapshot();

export const useSimulationStore = create<SimulationState>((set, get) => {
  function restoreConfig(
    config: ConfigSnapshot,
    extra?: Partial<SimulationState>,
    rebuild = true,
  ): void {
    const params = normalizeParameters(config.params);
    if (rebuild) {
      engine = makeEngine(
        params,
        config.fidelity,
        useSettingsStore.getState().integrationStep,
      );
      engineRevision++;
      historyRevision++;
      lastUiAt = 0;
      lastHistoryAt = 0;
    }
    const snap = rebuild ? engine.getSnapshot() : get().snapshot;
    set({
      params,
      fidelity: config.fidelity,
      scenarioId: config.scenarioId,
      snapshot: snap,
      engineVersion: engineRevision,
      historyVersion: historyRevision,
      ...extra,
    });
  }

  function recordUndo(historyKey?: string): void {
    const state = get();
    const now = performance.now();
    if (
      historyKey &&
      historyKey === coalesceKey &&
      now - coalesceAt < 700
    ) {
      coalesceAt = now;
      return;
    }
    coalesceKey = historyKey ?? '';
    coalesceAt = now;
    set({
      undoStack: [...state.undoStack.slice(-39), configOf(state)],
      redoStack: [],
    });
  }

  return {
    params: { ...DEFAULT_PARAMETERS },
    fidelity: 'coupled',
    scenarioId: 'baseline',
    activeExperimentId: null,
    snapshot: initialSnapshot,
    running: true,
    speed: initialSettings.defaultSpeed,
    frame: 0,
    historyVersion: 0,
    engineVersion: 0,
    selectedStructure: null,
    layers: {
      chambers: true,
      valves: true,
      vessels: true,
      labels: initialSettings.defaultShowLabels,
      flow: initialSettings.defaultShowParticles,
      conduction: false,
    },
    viewMode: 'exterior',
    flowColorMode: 'oxygenation',
    particleDensity: 0.55,
    highlightedVariables: [],
    compareTray: [],
    undoStack: [],
    redoStack: [],

    tick: (realDt) => {
      const state = get();
      if (!state.running) return;
      const dt = Math.min(Math.max(realDt, 0), 0.1) * state.speed;
      if (dt <= 0) return;
      const produced = engine.advance(dt);
      if (produced <= 0) return;
      historyRevision++;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - lastUiAt >= 42) {
        lastUiAt = now;
        lastHistoryAt = now;
        set({
          snapshot: engine.getSnapshot(),
          historyVersion: historyRevision,
          frame: state.frame + 1,
        });
      } else if (now - lastHistoryAt >= 95) {
        lastHistoryAt = now;
        set({ historyVersion: historyRevision });
      }
    },

    toggleRunning: () => {
      const running = !get().running;
      lastUiAt = 0;
      set({ running });
    },

    setRunning: (running) => {
      lastUiAt = 0;
      set({ running });
    },

    setSpeed: (speed) => set({ speed }),

    resetSimulation: () => {
      recordUndo();
      const params = { ...DEFAULT_PARAMETERS };
      engine = makeEngine(
        params,
        'coupled',
        useSettingsStore.getState().integrationStep,
      );
      engineRevision++;
      historyRevision++;
      lastUiAt = 0;
      lastHistoryAt = 0;
      set({
        params,
        fidelity: 'coupled',
        scenarioId: 'baseline',
        activeExperimentId: null,
        snapshot: engine.getSnapshot(),
        running: false,
        speed: useSettingsStore.getState().defaultSpeed,
        engineVersion: engineRevision,
        historyVersion: historyRevision,
        highlightedVariables: [],
        frame: get().frame + 1,
      });
      toast.info('Simulation reset to the resting baseline.');
    },

    applyScenario: (scenarioId) => {
      const state = get();
      if (state.scenarioId === scenarioId && state.fidelity === state.fidelity) {
        // Re-applying the same scenario still rebuilds a clean steady state.
      }
      recordUndo();
      const params = scenarioParameters(scenarioId);
      engine = makeEngine(
        params,
        state.fidelity,
        useSettingsStore.getState().integrationStep,
      );
      engineRevision++;
      historyRevision++;
      lastUiAt = 0;
      lastHistoryAt = 0;
      const snap = engine.getSnapshot();
      set({
        params,
        scenarioId,
        activeExperimentId: null,
        snapshot: snap,
        engineVersion: engineRevision,
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
    },

    setFidelity: (fidelity) => {
      const state = get();
      if (state.fidelity === fidelity) return;
      recordUndo();
      engine = makeEngine(
        state.params,
        fidelity,
        useSettingsStore.getState().integrationStep,
      );
      engineRevision++;
      historyRevision++;
      lastUiAt = 0;
      lastHistoryAt = 0;
      set({
        fidelity,
        snapshot: engine.getSnapshot(),
        engineVersion: engineRevision,
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
      toast.info(
        fidelity === 'coupled'
          ? 'Level 2 coupled model active: four-chamber elastance, dynamic valves, and baroreflex.'
          : 'Level 1 lumped model active: passive atria, ideal valves, and no baroreflex or autonomic modulation.',
      );
    },

    updateParameters: (patch, options) => {
      const state = get();
      const next = normalizeParameters({ ...state.params, ...patch });
      const changed = (Object.keys(patch) as (keyof CardiovascularParameters)[]).some(
        (key) => next[key] !== state.params[key],
      );
      if (!changed) return;
      recordUndo(options?.historyKey);
      engine.setParameters(patch);
      const currentParams = { ...engine.params };
      const snap = engine.getSnapshot();
      historyRevision++;
      set({
        params: currentParams,
        scenarioId: options?.markCustom === false ? state.scenarioId : 'custom',
        snapshot: snap,
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
    },

    resetParameter: (key) => {
      const defaultValue = DEFAULT_PARAMETERS[key];
      get().updateParameters(
        { [key]: defaultValue } as Partial<CardiovascularParameters>,
        { historyKey: `reset-${key}` },
      );
    },

    setActiveExperiment: (id) => set({ activeExperimentId: id }),

    jumpToPhase: (phase) => {
      const state = get();
      set({ running: false });
      const start = engine.getSnapshot().phase;
      let previous = start;
      let reached = false;
      for (let i = 0; i < 1500; i++) {
        engine.advanceSamples(1);
        const p = engine.getSnapshot().phase;
        if (p !== previous && p === phase) {
          reached = true;
          break;
        }
        previous = p;
      }
      historyRevision++;
      set({
        snapshot: engine.getSnapshot(),
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
      if (reached) {
        // Paused on the requested phase for inspection.
      }
    },

    stepSimulation: (seconds = 0.04) => {
      const state = get();
      set({ running: false });
      engine.advance(seconds);
      historyRevision++;
      set({
        snapshot: engine.getSnapshot(),
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
    },

    selectStructure: (id) => set({ selectedStructure: id }),

    setLayer: (key, visible) =>
      set({ layers: { ...get().layers, [key]: visible } }),

    setLayers: (patch) => set({ layers: { ...get().layers, ...patch } }),

    setViewMode: (mode) => set({ viewMode: mode }),

    setFlowColorMode: (mode) => set({ flowColorMode: mode }),

    setParticleDensity: (density) =>
      set({ particleDensity: Math.min(1, Math.max(0.1, density)) }),

    setHighlightedVariables: (keys, durationMs = 4200) => {
      if (highlightTimer) clearTimeout(highlightTimer);
      set({ highlightedVariables: keys });
      if (keys.length > 0) {
        highlightTimer = setTimeout(() => {
          set({ highlightedVariables: [] });
          highlightTimer = null;
        }, durationMs);
      }
    },

    undo: () => {
      const state = get();
      if (state.undoStack.length === 0) return;
      const previous = state.undoStack[state.undoStack.length - 1];
      const current = configOf(state);
      coalesceKey = '';
      restoreConfig(previous, {
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack.slice(-39), current],
        activeExperimentId: null,
        frame: state.frame + 1,
      });
      toast.info('Undid the last configuration change.');
    },

    redo: () => {
      const state = get();
      if (state.redoStack.length === 0) return;
      const next = state.redoStack[state.redoStack.length - 1];
      const current = configOf(state);
      coalesceKey = '';
      restoreConfig(next, {
        undoStack: [...state.undoStack.slice(-39), current],
        redoStack: state.redoStack.slice(0, -1),
        activeExperimentId: null,
        frame: state.frame + 1,
      });
      toast.info('Redid the configuration change.');
    },

    loadConfiguration: (config, options) => {
      const state = get();
      recordUndo();
      const nextConfig: ConfigSnapshot = {
        params: normalizeParameters(config.params),
        fidelity: config.fidelity,
        scenarioId: config.scenarioId ?? 'custom',
      };
      undoCoalesceReset();
      restoreConfig(nextConfig, {
        running: false,
        activeExperimentId: null,
        highlightedVariables: [],
        frame: state.frame + 1,
      });
      if (!options?.silent) {
        toast.success(
          options?.label
            ? `Restored configuration: ${options.label}`
            : 'Configuration restored and re-warmed to steady state.',
        );
      }
    },

    rebuildEngine: () => {
      const state = get();
      engine = makeEngine(
        state.params,
        state.fidelity,
        useSettingsStore.getState().integrationStep,
      );
      engineRevision++;
      historyRevision++;
      lastUiAt = 0;
      lastHistoryAt = 0;
      set({
        snapshot: engine.getSnapshot(),
        engineVersion: engineRevision,
        historyVersion: historyRevision,
        frame: state.frame + 1,
      });
    },

    addToCompare: (item) => {
      const tray = get().compareTray;
      const existingIndex = item.id ? tray.findIndex((t) => t.id === item.id) : -1;
      if (existingIndex >= 0) {
        const next = [...tray];
        next[existingIndex] = {
          ...next[existingIndex],
          label: item.label,
          config: { ...item.config, params: { ...item.config.params } },
        };
        set({ compareTray: next });
        return true;
      }
      if (tray.length >= 3) {
        toast.warning('The comparison tray is full. Remove one configuration first.');
        return false;
      }
      const newItem: CompareTrayItem = {
        id: item.id ?? uid('compare'),
        label: item.label,
        source: item.source,
        config: { ...item.config, params: { ...item.config.params } },
      };
      set({ compareTray: [...tray, newItem] });
      return true;
    },

    addCurrentToCompare: (label) => {
      const state = get();
      const scenario = state.scenarioId === 'custom' ? 'Custom' : state.scenarioId;
      const name =
        label?.trim() ||
        `Current state · ${scenario.replace(/-/g, ' ')}${state.fidelity === 'lumped' ? ' (L1)' : ''}`;
      const added = get().addToCompare({
        label: name,
        source: 'current',
        config: {
          params: { ...state.params },
          fidelity: state.fidelity,
          scenarioId: state.scenarioId,
        },
      });
      if (added) toast.success('Configuration added to the comparison tray.');
      return added;
    },

    removeFromCompare: (id) =>
      set({ compareTray: get().compareTray.filter((item) => item.id !== id) }),

    clearCompare: () => set({ compareTray: [] }),
  };
});

function undoCoalesceReset(): void {
  coalesceKey = '';
  coalesceAt = 0;
}

/** Re-export for components that only need baseline comparison. */
export const BASELINE_SNAPSHOT = baselineSnapshot;
