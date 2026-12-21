import { useMemo } from 'react';
import { Download, FileJson, Table2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { historyCsvRows } from '@/components/charts/chartBuilders';
import { useThrottledHistory } from '@/hooks/useSimulationHistory';
import { useSimulationStore } from '@/store/useSimulationStore';
import { PHASE_BY_ID } from '@/data/phases';
import { downloadCsv, downloadJson } from '@/utils/download';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

const WINDOW_SECONDS = 6;
const DISPLAY_ROWS = 60;

const COLUMNS: {
  key: string;
  label: string;
  unit?: string;
  digits: number;
  get: (row: ReturnType<typeof historyCsvRows>[number]) => number;
}[] = [
  { key: 'time', label: 'Time', unit: 's', digits: 2, get: (r) => r.time_s as number },
  { key: 'hr', label: 'HR', unit: 'bpm', digits: 1, get: (r) => r.heart_rate_bpm as number },
  { key: 'co', label: 'CO', unit: 'L/min', digits: 2, get: (r) => r.cardiac_output_l_min as number },
  { key: 'sv', label: 'SV', unit: 'mL', digits: 1, get: (r) => r.stroke_volume_ml as number },
  { key: 'map', label: 'MAP', unit: 'mmHg', digits: 1, get: (r) => r.map_mmhg as number },
  { key: 'ao', label: 'Aorta P', unit: 'mmHg', digits: 1, get: (r) => r.aortic_pressure_mmhg as number },
  { key: 'lvp', label: 'LV P', unit: 'mmHg', digits: 1, get: (r) => r.lv_pressure_mmhg as number },
  { key: 'lvv', label: 'LV V', unit: 'mL', digits: 1, get: (r) => r.lv_volume_ml as number },
  { key: 'qa', label: 'Aortic Q', unit: 'mL/s', digits: 0, get: (r) => r.aortic_flow_ml_s as number },
  { key: 'ecg', label: 'ECG', unit: 'mV', digits: 3, get: (r) => r.ecg_mv as number },
  { key: 'sao2', label: 'SaO₂', unit: '%', digits: 1, get: (r) => (r.sao2_fraction as number) * 100 },
  { key: 'do2', label: 'DO₂', unit: 'mL/min', digits: 0, get: (r) => r.do2_ml_min as number },
];

export function LiveDataTab() {
  const samples = useThrottledHistory(WINDOW_SECONDS, 240);
  const snapshot = useSimulationStore((s) => s.snapshot);
  const params = useSimulationStore((s) => s.params);
  const fidelity = useSimulationStore((s) => s.fidelity);

  const fullRows = useMemo(() => historyCsvRows(samples), [samples]);
  const displayRows = useMemo(
    () => fullRows.slice(-DISPLAY_ROWS).reverse(),
    [fullRows],
  );

  const exportFullCsv = () => {
    if (fullRows.length === 0) {
      toast.warning('No samples are available yet.');
      return;
    }
    downloadCsv(fullRows, 'cardiosim-live-data.csv');
    toast.success(`Exported ${fullRows.length} samples (${WINDOW_SECONDS} s window) as CSV.`);
  };

  const exportSnapshot = () => {
    downloadJson(
      {
        generatedAt: new Date().toISOString(),
        model: 'CardioSim educational 0D model',
        fidelity,
        scenarioId: useSimulationStore.getState().scenarioId,
        parameters: params,
        snapshot: {
          time: snapshot.time,
          beatIndex: snapshot.beatIndex,
          phase: snapshot.phase,
          cardiac: snapshot.cardiac,
          pressures: snapshot.pressures,
          volumes: snapshot.volumes,
          flows: snapshot.flows,
          derived: snapshot.derived,
          oxygen: snapshot.oxygen,
          autonomic: snapshot.autonomic,
          effective: snapshot.effective,
          health: snapshot.health,
          warnings: snapshot.warnings,
        },
      },
      'cardiosim-state-snapshot.json',
    );
    toast.success('Current engine snapshot exported as JSON.');
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Table2 className="size-4 text-muted" />
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Live data table</h2>
              <Badge variant="neutral">250 Hz engine history</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              The engine records a structured sample every 4 ms. The table refreshes at about 4 Hz and
              shows the {DISPLAY_ROWS} newest samples; CSV export includes every stored sample in the
              visible {WINDOW_SECONDS}-second window.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" className="h-8 text-[11.5px]" onClick={exportFullCsv}>
              <Download className="size-3.5" />
              Export {WINDOW_SECONDS} s CSV
            </Button>
            <Button variant="ghost" size="sm" className="h-8 text-[11.5px]" onClick={exportSnapshot}>
              <FileJson className="size-3.5" />
              Snapshot JSON
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line-soft bg-surface/40 px-4 py-2 text-[10.5px] text-faint sm:px-5">
          <span>
            Rows in window: <span className="mono text-muted">{fullRows.length}</span>
          </span>
          <span>
            Showing <span className="mono text-muted">{displayRows.length}</span> newest first
          </span>
          <span>
            Simulation time <span className="mono text-muted">{snapshot.time.toFixed(2)} s</span>
          </span>
          <span>
            Fidelity <span className="text-muted">{fidelity === 'coupled' ? 'Level 2 coupled' : 'Level 1 lumped'}</span>
          </span>
        </div>

        {displayRows.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-muted">
            Waiting for the first samples. Run the simulation from the toolbar.
          </div>
        ) : (
          <div className="max-h-[540px] overflow-auto">
            <table className="w-full min-w-[980px] border-collapse text-right">
              <thead className="sticky top-0 z-10 bg-[#111a26] text-[10px] uppercase tracking-[0.05em] text-faint">
                <tr>
                  <th className="border-b border-line px-3 py-2.5 text-left font-medium">Phase</th>
                  {COLUMNS.map((col) => (
                    <th key={col.key} className="border-b border-line px-2.5 py-2.5 font-medium">
                      {col.label}
                      {col.unit ? <span className="ml-1 normal-case tracking-normal text-faint/80">{col.unit}</span> : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayRows.map((row, index) => {
                  const phase = row.phase as keyof typeof PHASE_BY_ID;
                  const info = PHASE_BY_ID[phase];
                  return (
                    <tr
                      key={`${row.time_s}-${index}`}
                      className={cn(
                        'border-b border-line-soft/70 transition-colors hover:bg-card-2/50',
                        index === 0 && 'bg-venous/[0.05]',
                      )}
                    >
                      <td className="whitespace-nowrap px-3 py-1.5 text-left">
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] text-muted">
                          <span className="size-1.5 rounded-full" style={{ backgroundColor: info?.color ?? '#5E6B7E' }} />
                          {info?.shortLabel ?? phase}
                        </span>
                      </td>
                      {COLUMNS.map((col) => (
                        <td key={col.key} className="mono whitespace-nowrap px-2.5 py-1.5 text-[11px] text-[#d3dce8]">
                          {col.get(row).toLocaleString('en-US', {
                            minimumFractionDigits: col.digits,
                            maximumFractionDigits: col.digits,
                          })}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="text-[13px] font-semibold text-ink">What is recorded</h3>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            Each sample stores beat metrics (HR, CO, SV, SBP, DBP, MAP), chamber and vascular
            pressures, chamber volumes and flows, valve flows, the synthetic ECG value, oxygen
            outputs, and the current cardiac phase. All columns come directly from the engine ring
            buffer.
          </p>
        </Card>
        <Card className="p-4">
          <h3 className="text-[13px] font-semibold text-ink">Using the export</h3>
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            CSV files open in spreadsheet software, Python, or R for independent analysis. The
            snapshot JSON stores the exact parameters and fidelity so the state can be reproduced.
            Values are simulated, not measured from a patient.
          </p>
        </Card>
      </div>
    </div>
  );
}
