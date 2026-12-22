import { useState } from 'react';
import { Link } from 'react-router';
import {
  Accessibility,
  Database,
  Download,
  Info,
  MonitorCog,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Switch,
} from '@/components/ui/primitives';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  GRAPH_TEXT_SCALE_OPTIONS,
  useSettingsStore,
  type EcgSweepSpeed,
  type RenderQuality,
} from '@/store/useSettingsStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useNotebookStore } from '@/store/useNotebookStore';
import { toast } from '@/store/useToastStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { ImportNotebookButton } from '@/components/notebook/ImportNotebookButton';
import { downloadJson } from '@/utils/download';
import { formatDate } from '@/utils/format';

function SettingRow({
  title,
  description,
  control,
  htmlFor,
}: {
  title: string;
  description: string;
  control: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-line-soft py-3.5 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="block text-xs font-medium text-ink">
          {title}
        </label>
        <p className="mt-0.5 max-w-lg text-[11px] leading-relaxed text-faint">{description}</p>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted">
        <Icon className="size-4" />
      </div>
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">{title}</h2>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

export function SettingsPage() {
  useDocumentTitle('Settings');
  const settings = useSettingsStore();
  const update = useSettingsStore((s) => s.update);
  const resetSettings = useSettingsStore((s) => s.reset);
  const rebuildEngine = useSimulationStore((s) => s.rebuildEngine);
  const setSpeed = useSimulationStore((s) => s.setSpeed);
  const entries = useNotebookStore((s) => s.entries);
  const clearNotebook = useNotebookStore((s) => s.clearAll);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleIntegrationStep = (raw: string) => {
    const step = Number(raw);
    update({ integrationStep: step });
    rebuildEngine();
    toast.info(
      `Integration step set to ${Math.round(step * 1000)} ms. The engine re-warmed to steady state.`,
    );
  };

  const handleResetDefaults = () => {
    resetSettings();
    rebuildEngine();
    setSpeed(1);
    toast.success('Settings restored to defaults.');
  };

  const handleExportNotebook = () => {
    if (entries.length === 0) {
      toast.warning('The notebook is empty. Nothing to export.');
      return;
    }
    downloadJson(
      {
        schemaVersion: 1,
        app: 'CardioSim',
        exportedAt: new Date().toISOString(),
        disclaimer: 'Educational 0D model. Simulated outputs are not clinical measurements.',
        entries,
      },
      `cardiosim-notebook-${formatDate(new Date().toISOString()).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`,
    );
    toast.success(`Exported ${entries.length} notebook record${entries.length === 1 ? '' : 's'} as JSON.`);
  };

  const handleClearNotebook = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      await clearNotebook();
      setConfirmClear(false);
      toast.info('All notebook records were removed from this browser.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not clear the notebook.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Settings"
        badge={<Badge variant="neutral">Saved in this browser</Badge>}
        description="Defaults for the shared simulation clock, graph legibility, and 3D rendering. Changes apply immediately and are stored locally."
        actions={
          <Button variant="secondary" size="sm" className="h-9" onClick={handleResetDefaults}>
            <RotateCcw className="size-3.5" />
            Reset defaults
          </Button>
        }
      />

      <div className="space-y-4">
        {/* Simulation defaults */}
        <Card className="p-4 sm:p-5">
          <SectionTitle
            icon={SlidersHorizontal}
            title="Simulation defaults"
            description="Starting values for speed, numerical integration, and rolling graph windows. They apply to the shared engine."
          />
          <div className="mt-4">
            <SettingRow
              title="Default playback speed"
              description="Used when the simulation is reset. You can still change speed from the toolbar at any time."
              htmlFor="setting-default-speed"
              control={
                <Select value={String(settings.defaultSpeed)} onValueChange={(v) => update({ defaultSpeed: Number(v) })}>
                  <SelectTrigger id="setting-default-speed" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[0.25, 0.5, 1, 2, 4].map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        {s}× real time
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
            <SettingRow
              title="Integration step"
              description="Fixed RK4 step size for the volume and baroreflex states. A smaller step is more accurate but slower. Changing it rebuilds and re-warms the engine (10 s simulated)."
              htmlFor="setting-integration-step"
              control={
                <Select value={String(settings.integrationStep)} onValueChange={handleIntegrationStep}>
                  <SelectTrigger id="setting-integration-step" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0.001">1 ms (fine)</SelectItem>
                    <SelectItem value="0.002">2 ms (default)</SelectItem>
                    <SelectItem value="0.004">4 ms (fast)</SelectItem>
                  </SelectContent>
                </Select>
              }
            />
            <SettingRow
              title="Metric sparkline window"
              description="History window used by overview metric cards. Longer windows show slower trends."
              htmlFor="setting-graph-window"
              control={
                <Select value={String(settings.graphWindowSeconds)} onValueChange={(v) => update({ graphWindowSeconds: Number(v) })}>
                  <SelectTrigger id="setting-graph-window" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[4, 6, 8].map((s) => (
                      <SelectItem key={s} value={String(s)}>
                        {s} seconds
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
            <SettingRow
              title="ECG paper sweep speed"
              description="Standard 25 mm/s or 50 mm/s sweep on the Electrical Activity ECG viewer. The stored simulation time is the same."
              htmlFor="setting-ecg-speed"
              control={
                <Select
                  value={String(settings.ecgSweepSpeed)}
                  onValueChange={(v) => update({ ecgSweepSpeed: Number(v) as EcgSweepSpeed })}
                >
                  <SelectTrigger id="setting-ecg-speed" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25">25 mm/s</SelectItem>
                    <SelectItem value="50">50 mm/s</SelectItem>
                  </SelectContent>
                </Select>
              }
            />
          </div>
        </Card>

        {/* Appearance & accessibility */}
        <Card className="p-4 sm:p-5">
          <SectionTitle
            icon={Accessibility}
            title="Appearance & accessibility"
            description="Reading comfort controls for graphs, motion, and contrast."
          />
          <div className="mt-4">
            <SettingRow
              title="Reduced motion"
              description="Turn off page transitions, 3D auto-rotation, and non-essential animation. Values update without motion."
              htmlFor="setting-reduced-motion"
              control={
                <Switch
                  id="setting-reduced-motion"
                  checked={settings.reducedMotion}
                  onCheckedChange={(v) => update({ reducedMotion: v })}
                  aria-label="Reduced motion"
                />
              }
            />
            <SettingRow
              title="High contrast"
              description="Strengthen borders, text contrast, and focus outlines across the workstation."
              htmlFor="setting-high-contrast"
              control={
                <Switch
                  id="setting-high-contrast"
                  checked={settings.highContrast}
                  onCheckedChange={(v) => update({ highContrast: v })}
                  aria-label="High contrast"
                />
              }
            />
            <SettingRow
              title="Graph text scale"
              description="Scales axis labels, tick marks, and legends in every graph without changing the plotted data."
              htmlFor="setting-graph-text"
              control={
                <Select value={String(settings.graphTextScale)} onValueChange={(v) => update({ graphTextScale: Number(v) })}>
                  <SelectTrigger id="setting-graph-text" className="w-[170px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GRAPH_TEXT_SCALE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
          </div>
        </Card>

        {/* 3D rendering */}
        <Card className="p-4 sm:p-5">
          <SectionTitle
            icon={MonitorCog}
            title="3D heart rendering"
            description="Quality controls the render resolution of the interactive heart. It has no effect on the mathematical model."
          />
          <div className="mt-4">
            <SettingRow
              title="Render quality"
              description="High uses up to 2× device pixel ratio, medium 1.5×, and low 1× with fewer effects. Lower settings help on slow graphics hardware."
              htmlFor="setting-render-quality"
              control={
                <Select
                  value={settings.renderQuality}
                  onValueChange={(v) => update({ renderQuality: v as RenderQuality })}
                >
                  <SelectTrigger id="setting-render-quality" className="w-[150px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              }
            />
            <SettingRow
              title="Show 3D labels by default"
              description="Applied on page load to the interactive heart. You can toggle labels from the viewer toolbar at any time."
              htmlFor="setting-default-labels"
              control={
                <Switch
                  id="setting-default-labels"
                  checked={settings.defaultShowLabels}
                  onCheckedChange={(v) => update({ defaultShowLabels: v })}
                  aria-label="Show 3D labels by default"
                />
              }
            />
            <SettingRow
              title="Show flow particles by default"
              description="Applied on page load to the interactive heart. Flow particles are a visualization only."
              htmlFor="setting-default-particles"
              control={
                <Switch
                  id="setting-default-particles"
                  checked={settings.defaultShowParticles}
                  onCheckedChange={(v) => update({ defaultShowParticles: v })}
                  aria-label="Show flow particles by default"
                />
              }
            />
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
            Label and particle defaults apply to the next page load. The viewer toolbar toggles the
            current session directly.
          </p>
        </Card>

        {/* Notebook data */}
        <Card className="p-4 sm:p-5">
          <SectionTitle
            icon={Database}
            title="Notebook data"
            description="Research records are stored only in this browser (IndexedDB, with a localStorage fallback). They are never uploaded."
          />
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line-soft bg-surface/50 px-3.5 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-ink">
                {entries.length} stored record{entries.length === 1 ? '' : 's'}
              </p>
              <p className="mt-0.5 text-[10.5px] text-faint">
                {entries.length > 0
                  ? `Most recent update: ${formatDate([...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0].updatedAt)}`
                  : 'Save an experiment or state to create your first record.'}
              </p>
            </div>
            <Link to="/notebook">
              <Button variant="secondary" size="sm" className="h-8 text-[11.5px]">
                Open notebook
              </Button>
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={handleExportNotebook}>
              <Download className="size-3.5" />
              Export all records as JSON
            </Button>
            <ImportNotebookButton
              variant="secondary"
              size="sm"
              className="h-8 text-[11.5px]"
              label="Import records from JSON"
            />
            <Button
              variant="destructive"
              size="sm"
              className="h-8 text-[11.5px]"
              onClick={() => setConfirmClear(true)}
              disabled={entries.length === 0}
            >
              <Trash2 className="size-3.5" />
              Clear notebook
            </Button>
          </div>
        </Card>

        {/* About */}
        <Card className="p-4 sm:p-5">
          <SectionTitle
            icon={Info}
            title="About CardioSim"
            description="An interactive cardiovascular engineering laboratory built on one closed-loop 0D model."
          />
          <div className="mt-4 grid gap-3 text-[11.5px] leading-relaxed text-muted sm:grid-cols-2">
            <div className="rounded-xl border border-line-soft bg-surface/50 px-3.5 py-3">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink">
                <Settings2 className="size-3.5 text-venous" /> Fidelity levels
              </p>
              <p>
                <span className="font-medium text-ink">Level 1 · Lumped</span> uses passive atria, ideal
                valves, and no baroreflex or autonomic modulation.{' '}
                <span className="font-medium text-ink">Level 2 · Coupled</span> adds four-chamber
                elastance, dynamic valves, and baroreflex feedback. Level 3 (spatial / CFD) is future
                work and is not simulated here.
              </p>
            </div>
            <div className="rounded-xl border border-line-soft bg-surface/50 px-3.5 py-3">
              <p className="mb-1 text-xs font-medium text-ink">Educational use only</p>
              <p>
                CardioSim is a teaching and exploration tool. Every value is produced by a simplified
                mathematical model, not a patient. It is not a medical device and must not be used for
                diagnosis, monitoring, or treatment decisions.
              </p>
            </div>
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
            Model assumptions and limitations for each equation are listed on the{' '}
            <Link to="/equations" className="font-medium text-venous hover:text-[#9cc9f7]">
              Equations &amp; Models
            </Link>{' '}
            page. Recorded outputs never leave this computer unless you export them.
          </p>
        </Card>
      </div>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Clear all notebook records?</DialogTitle>
            <DialogDescription>
              This removes all {entries.length} stored record{entries.length === 1 ? '' : 's'}, including
              saved states, experiments, notes, and waveforms, from this browser. This cannot be undone.
              Export your records first if you want to keep them.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmClear(false)} disabled={clearing}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleClearNotebook} disabled={clearing}>
              <Trash2 className="size-3.5" />
              {clearing ? 'Clearing…' : 'Clear notebook'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
