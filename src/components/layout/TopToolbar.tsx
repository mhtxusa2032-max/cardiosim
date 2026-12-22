import { useState } from 'react';
import { useLocation } from 'react-router';
import {
  Clock,
  Menu,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Share2,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useSimulationStore } from '@/store/useSimulationStore';
import { SCENARIOS } from '@/data/scenarios';
import type { ModelFidelity } from '@/engine/types';
import { ShareStateDialog } from './ShareStateDialog';
import { findNavLabel } from './nav';
import { formatSimTime } from '@/utils/format';
import { cn } from '@/utils/cn';

const SPEEDS = [0.25, 0.5, 1, 2, 4];

function TimeReadout({ className }: { className?: string }) {
  const simTime = useSimulationStore((s) => s.snapshot.time);
  const speed = useSimulationStore((s) => s.speed);
  return (
    <div
      className={cn(
        'flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-2.5',
        className,
      )}
      aria-label={`Simulation time ${simTime.toFixed(2)} seconds at ${speed} times speed`}
    >
      <Clock className="size-3.5 shrink-0 text-faint" />
      <span className="mono text-xs font-medium text-ink">{formatSimTime(simTime)}</span>
      <span className="hidden text-[10px] text-faint sm:inline">T+</span>
    </div>
  );
}

function TransportControls({ compact = false }: { compact?: boolean }) {
  const running = useSimulationStore((s) => s.running);
  const toggleRunning = useSimulationStore((s) => s.toggleRunning);
  const resetSimulation = useSimulationStore((s) => s.resetSimulation);

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant={running ? 'secondary' : 'default'}
            size={compact ? 'icon' : 'sm'}
            onClick={toggleRunning}
            aria-label={running ? 'Pause simulation' : 'Run simulation'}
            className={cn('h-9', !compact && 'px-3')}
          >
            {running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            {!compact ? <span>{running ? 'Pause' : 'Run'}</span> : null}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{running ? 'Pause the shared simulation clock' : 'Run the shared simulation clock'}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={resetSimulation}
            aria-label="Reset simulation to baseline"
            className="size-9"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Reset all parameters and state to the resting baseline</TooltipContent>
      </Tooltip>
    </>
  );
}

function SpeedSelect({ className }: { className?: string }) {
  const speed = useSimulationStore((s) => s.speed);
  const setSpeed = useSimulationStore((s) => s.setSpeed);
  return (
    <Select value={String(speed)} onValueChange={(v) => setSpeed(Number(v))}>
      <SelectTrigger className={cn('h-9 w-[76px] px-2.5', className)} aria-label="Simulation speed">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SPEEDS.map((s) => (
          <SelectItem key={s} value={String(s)}>
            {s}× speed
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FidelitySelect({ className }: { className?: string }) {
  const fidelity = useSimulationStore((s) => s.fidelity);
  const setFidelity = useSimulationStore((s) => s.setFidelity);
  return (
    <Select value={fidelity} onValueChange={(v) => setFidelity(v as ModelFidelity)}>
      <SelectTrigger className={cn('h-9 w-[162px] px-2.5', className)} aria-label="Model fidelity">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="coupled">Level 2 · Coupled</SelectItem>
        <SelectItem value="lumped">Level 1 · Lumped</SelectItem>
      </SelectContent>
    </Select>
  );
}

function ScenarioSelect({ className }: { className?: string }) {
  const scenarioId = useSimulationStore((s) => s.scenarioId);
  const applyScenario = useSimulationStore((s) => s.applyScenario);
  const isCustom = scenarioId === 'custom' || !SCENARIOS.some((s) => s.id === scenarioId);
  return (
    <Select value={isCustom ? 'custom' : scenarioId} onValueChange={applyScenario}>
      <SelectTrigger className={cn('h-9 w-[156px] px-2.5', className)} aria-label="Current scenario">
        <SelectValue placeholder="Scenario" />
      </SelectTrigger>
      <SelectContent>
        {isCustom ? (
          <SelectItem value="custom" disabled>
            Custom configuration
          </SelectItem>
        ) : null}
        {SCENARIOS.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function HistoryControls() {
  const undo = useSimulationStore((s) => s.undo);
  const redo = useSimulationStore((s) => s.redo);
  const canUndo = useSimulationStore((s) => s.undoStack.length > 0);
  const canRedo = useSimulationStore((s) => s.redoStack.length > 0);
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            className="size-9"
          >
            <Undo2 className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Undo the last configuration change</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            className="size-9"
          >
            <Redo2 className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Redo the last undone change</TooltipContent>
      </Tooltip>
    </>
  );
}

function ShareButton({ onOpenShare }: { onOpenShare: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={onOpenShare}
          aria-label="Share current state"
          className="size-9"
        >
          <Share2 className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Copy a link that restores this scenario and its inputs</TooltipContent>
    </Tooltip>
  );
}

function SaveButton({ onSaveState, iconOnly = false }: { onSaveState: () => void; iconOnly?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="default"
          size="sm"
          onClick={onSaveState}
          aria-label="Save current state"
          className="h-9 gap-1.5 px-3 text-xs"
        >
          <Save className="size-3.5" />
          {!iconOnly ? <span className="hidden xl:inline">Save state</span> : null}
        </Button>
      </TooltipTrigger>
      <TooltipContent>Save a reproducible snapshot to the Research Notebook</TooltipContent>
    </Tooltip>
  );
}

export function TopToolbar({
  onOpenMenu,
  onOpenSave,
}: {
  onOpenMenu: () => void;
  onOpenSave: () => void;
}) {
  const location = useLocation();
  const pageLabel = findNavLabel(location.pathname);
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-[#0A1019]/95 backdrop-blur-md">
        {/* Desktop toolbar */}
        <div className="hidden h-[60px] items-center gap-2 px-4 lg:flex xl:px-5">
          <div className="hidden min-w-0 items-baseline gap-2 2xl:flex">
            <span className="text-[13px] font-semibold text-ink">{pageLabel}</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.1em] text-faint">
              Shared simulation
            </span>
          </div>
          <div className={cn('flex items-center gap-1.5', '2xl:ml-3')}>
            <TransportControls />
            <SpeedSelect />
            <TimeReadout />
          </div>
          <div className="mx-0.5 h-5 w-px bg-line" />
          <div className="flex items-center gap-1.5">
            <FidelitySelect />
            <ScenarioSelect />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <HistoryControls />
            <div className="mx-1 h-5 w-px bg-line" />
            <ShareButton onOpenShare={() => setShareOpen(true)} />
            <SaveButton onSaveState={onOpenSave} />
          </div>
        </div>

        {/* Mobile / tablet toolbar */}
        <div className="lg:hidden">
          <div className="flex h-14 items-center gap-2 px-3">
            <button
              type="button"
              onClick={onOpenMenu}
              aria-label="Open navigation"
              className="inline-flex size-9 items-center justify-center rounded-lg border border-line bg-card-2 text-muted transition-colors hover:text-ink"
            >
              <Menu className="size-4" />
            </button>
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg border border-arterial/25 bg-[#1c1218] text-arterial">
                <Play className="size-3 rotate-0 fill-current" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-semibold tracking-[-0.02em]">CardioSim</div>
                <div className="text-[10px] text-faint">{pageLabel}</div>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <TransportControls compact />
              <SaveButton onSaveState={onOpenSave} iconOnly />
            </div>
          </div>
          <div className="scrollbar-none flex items-center gap-1.5 overflow-x-auto border-t border-line-soft px-3 py-2">
            <SpeedSelect className="shrink-0" />
            <TimeReadout className="shrink-0" />
            <FidelitySelect className="shrink-0" />
            <ScenarioSelect className="shrink-0" />
            <div className="ml-auto flex shrink-0 items-center gap-0.5">
              <HistoryControls />
              <ShareButton onOpenShare={() => setShareOpen(true)} />
            </div>
          </div>
        </div>
      </header>
      <ShareStateDialog open={shareOpen} onOpenChange={setShareOpen} />
    </>
  );
}
