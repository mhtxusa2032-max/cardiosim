import * as React from 'react';
import { Suspense, useCallback, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  Check,
  Circle,
  GitBranch,
  Heart,
  Rotate3d,
  RotateCcw,
  ScanHeart,
  SlidersHorizontal,
  Tag,
  Waves,
  Zap,
  ZoomIn,
  ZoomOut,
  ChevronDown,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { HeartScene } from './HeartScene';
import {
  ANATOMY_STRUCTURES,
  CATEGORY_LABELS,
  STRUCTURE_BY_ID,
  type StructureCategory,
  type StructureId,
} from '@/data/anatomy';
import { PHASE_BY_ID } from '@/data/phases';
import { useSimulationStore, type FlowColorMode, type HeartLayerKey } from '@/store/useSimulationStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { cn } from '@/utils/cn';

const COMPACT_LABEL_IDS: StructureId[] = [
  'lv',
  'rv',
  'la',
  'ra',
  'aorta',
  'pulmonary-arteries',
];

/* ─────────────────────────── Error boundary ─────────────────────────── */

class CanvasBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('3D heart failed to render:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center"
        >
          <p className="text-sm font-medium text-ink">3D rendering is not available on this device.</p>
          <p className="max-w-sm text-xs leading-relaxed text-muted">
            WebGL could not start. Use the Anatomy list below to select any chamber, valve, or great
            vessel and view its live simulated readings.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ─────────────────────────── Phase badge ─────────────────────────── */

function PhaseBadge() {
  const phase = useSimulationStore((s) => s.snapshot.phase);
  const info = PHASE_BY_ID[phase];
  return (
    <div className="pointer-events-none flex items-center gap-2 rounded-full border border-line/70 bg-[#0a111a]/80 px-2.5 py-1 text-[11px] font-medium text-ink shadow-sm">
      <span
        className="size-1.5 rounded-full animate-pulse-soft"
        style={{ backgroundColor: info.color }}
      />
      {info.label}
    </div>
  );
}

/* ─────────────────────────── Label overlay ─────────────────────────── */

function labelValue(id: StructureId): string {
  const s = useSimulationStore.getState().snapshot;
  switch (id) {
    case 'ra':
    case 'rv':
    case 'la':
    case 'lv':
      return `${s.volumes[id].toFixed(0)} mL`;
    case 'tricuspid':
    case 'pulmonary':
    case 'mitral':
    case 'aortic': {
      const state = s.valves[id].state;
      return state === 'regurgitant' ? 'leak' : state;
    }
    case 'aorta':
      return `${s.pressures.sa.toFixed(0)} mmHg`;
    case 'pulmonary-arteries':
      return `${s.pressures.pa.toFixed(0)} mmHg`;
    case 'pulmonary-veins':
      return `${s.pressures.pv.toFixed(0)} mmHg`;
    case 'svc':
    case 'ivc':
      return `${((s.pressures.sv + s.pressures.ra) / 2).toFixed(0)} mmHg`;
  }
}

function HeartLabelOverlay({
  labelEls,
  compact,
}: {
  labelEls: React.RefObject<Map<StructureId, HTMLElement>>;
  compact: boolean;
}) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const labelsVisible = useSimulationStore((s) => s.layers.labels);
  const selected = useSimulationStore((s) => s.selectedStructure);
  const selectStructure = useSimulationStore((s) => s.selectStructure);

  if (!labelsVisible) return null;
  const ids: StructureId[] = compact
    ? [...COMPACT_LABEL_IDS]
    : ANATOMY_STRUCTURES.map((s) => s.id);
  if (selected && !ids.includes(selected)) ids.push(selected);

  // Snapshot subscription is used only to refresh displayed readings; the 3D
  // canvas itself reads live state inside its frame loop.
  void snapshot;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {ids.map((id) => {
        const structure = STRUCTURE_BY_ID[id];
        const isSelected = selected === id;
        return (
          <button
            key={id}
            type="button"
            ref={(el) => {
              if (el) labelEls.current.set(id, el);
              else labelEls.current.delete(id);
            }}
            onClick={() => selectStructure(id)}
            aria-pressed={isSelected}
            aria-label={`Select ${structure.name}: ${labelValue(id)}`}
            title={`${structure.name} — ${structure.tagline}`}
            style={{ opacity: 0 }}
            className={cn(
              'absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-medium leading-4 shadow-[0_2px_8px_rgba(0,0,0,0.35)] backdrop-blur-[2px] transition-colors duration-150',
              isSelected
                ? 'border-arterial/70 bg-[#1b1218]/95 text-white'
                : 'border-line/80 bg-[#09101a]/85 text-ink hover:border-[#475a74] hover:bg-[#0f1926]/95',
            )}
          >
            <span
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: structure.color }}
            />
            <span>{isSelected ? structure.name : structure.shortName}</span>
            <span className="font-normal text-muted">{labelValue(id)}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────────────────── Flow settings popover ─────────────────────────── */

const FLOW_COLOR_OPTIONS: { value: FlowColorMode; label: string }[] = [
  { value: 'oxygenation', label: 'Oxygenation' },
  { value: 'pressure', label: 'Pressure' },
  { value: 'velocity', label: 'Velocity' },
  { value: 'segment', label: 'Segment' },
];

function FlowSettings() {
  const mode = useSimulationStore((s) => s.flowColorMode);
  const setMode = useSimulationStore((s) => s.setFlowColorMode);
  const density = useSimulationStore((s) => s.particleDensity);
  const setDensity = useSimulationStore((s) => s.setParticleDensity);
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="secondary"
              size="iconSm"
              aria-label="Flow visualization settings"
              className="h-8 w-8 border-line bg-card-2"
            >
              <SlidersHorizontal />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Flow color and particle density</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" className="w-72">
        <p className="label-caps mb-2.5">Flow particle color</p>
        <div className="grid grid-cols-2 gap-1.5">
          {FLOW_COLOR_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMode(opt.value)}
              className={cn(
                'flex h-8 items-center justify-between gap-2 rounded-lg border px-2.5 text-left text-[11px] font-medium transition-colors',
                mode === opt.value
                  ? 'border-venous/50 bg-venous/10 text-ink'
                  : 'border-line bg-surface text-muted hover:border-[#3a4b63] hover:text-ink',
              )}
            >
              {opt.label}
              {mode === opt.value ? <Check className="size-3 text-venous" /> : null}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink">Particle density</span>
            <span className="mono text-[11px] text-muted">{Math.round(density * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.15}
            max={1}
            step={0.05}
            value={density}
            onChange={(e) => setDensity(Number(e.target.value))}
            aria-label="Flow particle density"
            className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#223044] accent-venous"
          />
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            Particle density affects the visualization only. It never changes the flow calculation.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ─────────────────────────── Layer toggles ─────────────────────────── */

const LAYER_BUTTONS: {
  key: HeartLayerKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'chambers', label: 'Chambers', icon: Heart },
  { key: 'valves', label: 'Valves', icon: Circle },
  { key: 'vessels', label: 'Great vessels', icon: GitBranch },
  { key: 'flow', label: 'Blood flow particles', icon: Waves },
  { key: 'labels', label: 'Labels', icon: Tag },
  { key: 'conduction', label: 'Conduction system', icon: Zap },
];

/* ─────────────────────────── Anatomy list ─────────────────────────── */

const CATEGORY_ORDER: StructureCategory[] = ['chamber', 'valve', 'vessel'];

function AnatomyList({ onPick }: { onPick: (id: StructureId) => void }) {
  const selected = useSimulationStore((s) => s.selectedStructure);
  return (
    <div className="grid gap-3 border-t border-line-soft px-4 py-4 sm:grid-cols-3">
      {CATEGORY_ORDER.map((category) => (
        <div key={category}>
          <p className="label-caps mb-2">{CATEGORY_LABELS[category]}</p>
          <div className="flex flex-col gap-1">
            {ANATOMY_STRUCTURES.filter((s) => s.category === category).map((s) => {
              const active = selected === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onPick(s.id)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                    active
                      ? 'bg-card-2 text-ink ring-1 ring-inset ring-line'
                      : 'text-muted hover:bg-card-2/60 hover:text-ink',
                  )}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate">{s.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────── Main viewer ─────────────────────────── */

export interface HeartViewerProps {
  compact?: boolean;
  forceConduction?: boolean;
  className?: string;
  heightClass?: string;
}

export function HeartViewer({
  compact = false,
  forceConduction = false,
  className,
  heightClass,
}: HeartViewerProps) {
  const layers = useSimulationStore((s) => s.layers);
  const viewMode = useSimulationStore((s) => s.viewMode);
  const setViewMode = useSimulationStore((s) => s.setViewMode);
  const setLayer = useSimulationStore((s) => s.setLayer);
  const selectStructure = useSimulationStore((s) => s.selectStructure);
  const selected = useSimulationStore((s) => s.selectedStructure);
  const quality = useSettingsStore((s) => s.renderQuality);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  const [autoRotate, setAutoRotate] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [showAnatomyList, setShowAnatomyList] = useState(false);
  const controlsRef = useRef<OrbitControls | null>(null);
  const labelEls = useRef<Map<StructureId, HTMLElement>>(new Map());

  const maxDpr = quality === 'high' ? 2 : quality === 'medium' ? 1.5 : 1;

  const zoomBy = useCallback((factor: number) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const camera = controls.object as THREE.PerspectiveCamera;
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
    const distance = offset.length();
    if (distance < controls.minDistance || distance > controls.maxDistance) return;
    camera.position.copy(controls.target).add(offset);
    controls.update();
  }, []);

  const resetView = useCallback(() => {
    setResetSignal((n) => n + 1);
    setAutoRotate(false);
  }, []);

  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <div
        className={cn(
          'relative w-full overflow-hidden',
          heightClass ?? (compact ? 'h-[330px] sm:h-[370px] xl:h-[410px]' : 'h-[410px] sm:h-[470px] lg:h-[540px]'),
        )}
        style={{
          background:
            'radial-gradient(ellipse 66% 58% at 50% 46%, rgba(87,153,232,0.10), transparent 66%), radial-gradient(ellipse 42% 42% at 43% 42%, rgba(240,100,105,0.075), transparent 72%)',
        }}
        role="region"
        aria-label="Interactive 3D heart model"
      >
        <CanvasBoundary>
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center text-xs text-faint">
                Preparing 3D heart…
              </div>
            }
          >
            <Canvas
              camera={{ position: [0.5, 0.12, 7.4], fov: 36, near: 0.1, far: 60 }}
              dpr={[1, maxDpr]}
              gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = 1.08;
              }}
              style={{ position: 'absolute', inset: 0, background: 'transparent' }}
            >
              <HeartScene
                labelEls={labelEls}
                compact={compact}
                autoRotate={autoRotate}
                resetSignal={resetSignal}
                controlsRef={controlsRef}
                forceConduction={forceConduction}
              />
            </Canvas>
          </Suspense>
        </CanvasBoundary>

        {/* Top-left title + live cardiac phase */}
        <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col items-start gap-1.5">
          <span className="label-caps rounded-full bg-[#0a111a]/60 px-1.5 py-0.5">Interactive 3D heart</span>
          <PhaseBadge />
        </div>

        {/* Camera controls */}
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-line/70 bg-[#0a111a]/78 p-1 shadow-sm">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => zoomBy(0.86)}
                aria-label="Zoom in"
                className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-2 hover:text-ink"
              >
                <ZoomIn className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Zoom in</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => zoomBy(1.16)}
                aria-label="Zoom out"
                className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-2 hover:text-ink"
              >
                <ZoomOut className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Zoom out</TooltipContent>
          </Tooltip>
          <div className="mx-0.5 h-4 w-px bg-line" />
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                aria-label={autoRotate ? 'Stop automatic rotation' : 'Start automatic rotation'}
                aria-pressed={autoRotate}
                disabled={reducedMotion}
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-lg transition-colors hover:bg-card-2 disabled:opacity-35',
                  autoRotate ? 'bg-venous/15 text-venous' : 'text-muted hover:text-ink',
                )}
              >
                <Rotate3d className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {reducedMotion ? 'Auto-rotation is off in reduced-motion mode' : 'Auto-rotate'}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={resetView}
                aria-label="Reset camera view"
                className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-2 hover:text-ink"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Reset camera view</TooltipContent>
          </Tooltip>
        </div>

        {/* Live label buttons projected onto the 3D scene */}
        <HeartLabelOverlay labelEls={labelEls} compact={compact} />

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-3 rounded-full border border-line/60 bg-[#0a111a]/78 px-2.5 py-1 text-[10px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-arterial" /> Oxygenated
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-venous" /> Deoxygenated
          </span>
        </div>

        {!compact ? (
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 hidden rounded-full border border-line/50 bg-[#0a111a]/65 px-2.5 py-1 text-[10px] text-faint sm:block">
            Drag to rotate · scroll to zoom
          </div>
        ) : null}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line-soft px-3 py-2.5">
        <div className="flex h-8 items-center rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="View mode">
          {(['exterior', 'cutaway'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              aria-pressed={viewMode === mode}
              className={cn(
                'h-7 rounded-md px-2.5 text-[11px] font-medium capitalize transition-colors',
                viewMode === mode ? 'bg-card-2 text-ink shadow-sm' : 'text-faint hover:text-ink',
              )}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="mx-0.5 hidden h-4 w-px bg-line sm:block" />

        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Anatomical layers">
          {LAYER_BUTTONS.map(({ key, label, icon: Icon }) => {
            const active = layers[key];
            const cutawayOnly = key === 'valves' && viewMode === 'exterior';
            return (
              <Tooltip key={key}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (cutawayOnly) {
                        setLayer('valves', true);
                        setViewMode('cutaway');
                        return;
                      }
                      setLayer(key, !active);
                    }}
                    aria-label={
                      cutawayOnly
                        ? 'Valves — shown in cutaway view; click to switch'
                        : `${active ? 'Hide' : 'Show'} ${label}`
                    }
                    aria-pressed={cutawayOnly ? undefined : active}
                    className={cn(
                      'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition-colors',
                      cutawayOnly
                        ? 'border-dashed border-line bg-transparent text-faint hover:border-venous/40 hover:text-muted'
                        : active
                          ? 'border-venous/35 bg-venous/10 text-[#9dcbf8]'
                          : 'border-line bg-card-2 text-faint hover:border-[#34445a] hover:text-muted',
                    )}
                  >
                    <Icon className="size-3.5" />
                    {!compact ? <span>{label.replace(' particles', '').replace(' system', '')}</span> : null}
                    {!compact && cutawayOnly ? (
                      <span className="rounded-sm bg-card-2 px-1 py-px text-[9px] font-normal uppercase tracking-[0.06em] text-faint">
                        cutaway
                      </span>
                    ) : null}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {cutawayOnly
                    ? 'Valves sit inside the heart. They show in Cutaway view — click to switch.'
                    : `${active ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                </TooltipContent>
              </Tooltip>
            );
          })}
          <FlowSettings />
        </div>

        <button
          type="button"
          onClick={() => setShowAnatomyList((v) => !v)}
          aria-expanded={showAnatomyList}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-muted transition-colors hover:bg-card-2 hover:text-ink"
        >
          <ScanHeart className="size-3.5" />
          <span className="hidden sm:inline">Anatomy list</span>
          <ChevronDown
            className={cn('size-3 transition-transform', showAnatomyList && 'rotate-180')}
          />
        </button>
      </div>

      {showAnatomyList ? (
        <AnatomyList
          onPick={(id) => {
            selectStructure(id);
          }}
        />
      ) : null}

      {selected && compact ? (
        <div className="border-t border-line-soft px-4 py-2 text-[11px] text-faint">
          Selected in inspector: <span className="font-medium text-ink">{STRUCTURE_BY_ID[selected].name}</span>
        </div>
      ) : null}
    </Card>
  );
}

export { COMPACT_LABEL_IDS };
