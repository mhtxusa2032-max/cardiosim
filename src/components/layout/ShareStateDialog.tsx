import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Link2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSimulationStore } from '@/store/useSimulationStore';
import { toast } from '@/store/useToastStore';
import { DEFAULT_PARAMETERS } from '@/engine/parameters';
import { describeChanges } from '@/data/experiments';
import { buildShareUrl, shareScenarioName } from '@/utils/shareState';

export function ShareStateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);
  const scenarioId = useSimulationStore((s) => s.scenarioId);
  const inputRef = useRef<HTMLInputElement>(null);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copied, setCopied] = useState(false);

  const url = useMemo(
    () => buildShareUrl({ params, fidelity, scenarioId }),
    [params, fidelity, scenarioId],
  );
  const changedCount = useMemo(
    () => describeChanges(DEFAULT_PARAMETERS, params).length,
    [params],
  );
  const scenarioName = shareScenarioName(scenarioId);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    },
    [],
  );

  const handleCopy = async () => {
    let ok = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      toast.success('Share link copied to the clipboard.');
      if (resetTimer.current) clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), 2200);
    } else {
      toast.warning('Could not copy the link automatically. Select the link and copy it.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Share simulation state</DialogTitle>
          <DialogDescription>
            This link stores the scenario, model level, and adjusted inputs. Anyone who opens it
            gets the same steady state. It needs no account and no server.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="neutral">{scenarioName}</Badge>
            <Badge variant={fidelity === 'coupled' ? 'venous' : 'warning'}>
              {fidelity === 'coupled' ? 'Level 2 · Coupled' : 'Level 1 · Lumped'}
            </Badge>
            <Badge variant="neutral">
              {changedCount === 0
                ? 'Resting inputs'
                : `${changedCount} input${changedCount === 1 ? '' : 's'} changed from resting`}
            </Badge>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="share-state-url" className="text-xs font-medium text-ink">
              Shareable link
            </label>
            <Input
              ref={inputRef}
              id="share-state-url"
              readOnly
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className="font-mono text-[11px]"
              aria-label="Shareable state link"
            />
            <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
              <Link2 className="mt-0.5 size-3 shrink-0" />
              The link carries model inputs only. It does not include notebook records or stored
              waveforms. Opening the link applies the state once and removes the token from the
              address bar.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => void handleCopy()}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
