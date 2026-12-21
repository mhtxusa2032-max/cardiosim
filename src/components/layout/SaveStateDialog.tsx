import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Textarea,
} from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useNotebookStore } from '@/store/useNotebookStore';
import { buildStateEntry } from '@/store/notebookBuilders';
import { toast } from '@/store/useToastStore';
import { getScenario } from '@/data/scenarios';
import { formatDate } from '@/utils/format';

export function SaveStateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const scenarioId = useSimulationStore((s) => s.scenarioId);
  const snapshot = useSimulationStore((s) => s.snapshot);
  const addEntry = useNotebookStore((s) => s.add);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const scenario = scenarioId === 'custom' ? 'Custom configuration' : getScenario(scenarioId).name;
    setTitle(`${scenario} · ${formatDate(new Date().toISOString())}`);
    setNotes('');
    setSaving(false);
  }, [open, scenarioId]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    // Yield a frame so the busy state can paint before the steady-state run.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const entry = buildStateEntry({
        title,
        params,
        fidelity,
        scenarioId,
        notes,
        tags: [
          'saved-state',
          ...(scenarioId !== 'baseline' && scenarioId !== 'custom' ? [scenarioId] : []),
        ],
      });
      await addEntry(entry);
      toast.success('State saved to the Research Notebook with a reproducible waveform.');
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save this state.');
    } finally {
      setSaving(false);
    }
  };

  const scenarioName = scenarioId === 'custom' ? 'Custom configuration' : getScenario(scenarioId).name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Save simulation state</DialogTitle>
          <DialogDescription>
            CardioSim re-runs this exact configuration to steady state and stores the inputs,
            outputs, and one full waveform cycle in your notebook.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral">{scenarioName}</Badge>
            <Badge variant={fidelity === 'coupled' ? 'venous' : 'warning'}>
              {fidelity === 'coupled' ? 'Level 2 · Coupled' : 'Level 1 · Lumped'}
            </Badge>
            <Badge variant="success">Reproducible</Badge>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Heart rate', value: `${snapshot.cardiac.heartRate.toFixed(0)} bpm` },
              { label: 'Cardiac output', value: `${snapshot.cardiac.cardiacOutput.toFixed(2)} L/min` },
              {
                label: 'Arterial pressure',
                value: `${snapshot.cardiac.sbp.toFixed(0)}/${snapshot.cardiac.dbp.toFixed(0)}`,
                unit: 'mmHg',
              },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-surface px-3 py-2.5">
                <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-faint">
                  {item.label}
                </p>
                <p className="mono mt-1 text-sm font-medium text-ink">
                  {item.value}
                  {item.unit ? <span className="ml-1 font-sans text-[10px] text-faint">{item.unit}</span> : null}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="save-title" className="text-xs font-medium text-ink">
              Entry title
            </label>
            <Input
              id="save-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="State title"
              maxLength={100}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="save-notes" className="text-xs font-medium text-ink">
              Notes <span className="font-normal text-faint">(optional)</span>
            </label>
            <Textarea
              id="save-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Why are you saving this state? What do you want to compare later?"
              maxLength={1000}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || title.trim().length === 0}>
            {saving ? 'Running steady state…' : 'Save to notebook'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
